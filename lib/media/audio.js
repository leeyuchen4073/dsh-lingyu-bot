/**
 * 语音解码：QQ 语音常是 SILK v3 却挂着 .mp3 后缀（协议端 get_record 兜底产物），按魔数识别后用 silk-wasm
 * 解成 16 kHz 单声道 WAV；其他格式（以及 SILK 解不动时）回落 ffmpeg。识别引擎、超时与串行在 asr 模块，
 * 这里只做「输入音频 → WAV」和 asr 共用的子进程工具。
 */
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
export const VOICE_SAMPLE_RATE = 16_000;
const SILK_HEADER = '#!SILK_V3';
const DEFAULT_TIMEOUT_MS = 60_000;
/** QQ 语音落地常见 SILK v3 魔数；部分协议端会多写一个帧类型字节（0x02/0x03）。 */
export function isSilkData(head) {
    const offset = head[0] === 0x02 || head[0] === 0x03 ? 1 : 0;
    if (head.length < offset + SILK_HEADER.length)
        return false;
    return Buffer.from(head.subarray(offset, offset + SILK_HEADER.length)).toString('latin1') === SILK_HEADER;
}
/** 16-bit 单声道 PCM 包成最小 44 字节头 WAV。 */
export function pcm16ToWav(pcm, sampleRate) {
    const header = Buffer.alloc(44);
    header.write('RIFF', 0, 'latin1');
    header.writeUInt32LE(36 + pcm.length, 4);
    header.write('WAVE', 8, 'latin1');
    header.write('fmt ', 12, 'latin1');
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * 2, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write('data', 36, 'latin1');
    header.writeUInt32LE(pcm.length, 40);
    return Buffer.concat([header, Buffer.from(pcm)]);
}
/** 解码失败或空音轨返回 false，调用方回落 ffmpeg（宁可多试一次，也别丢整条语音）。 */
export async function writeSilkWav(bytes, outPath) {
    try {
        const { decode } = await import('silk-wasm');
        const pcm = await decode(bytes, VOICE_SAMPLE_RATE);
        if (pcm.data.length === 0)
            return false;
        await writeFile(outPath, pcm16ToWav(pcm.data, VOICE_SAMPLE_RATE));
        return true;
    }
    catch {
        return false;
    }
}
/**
 * 把任意语音输入转成 16 kHz 单声道 WAV。先看魔数走 SILK；否则用 ffmpeg。
 * @returns 'silk' / 'ffmpeg' 表示实际走的路径；两者都失败时抛错（缺 ffmpeg、进程非零退出、超时等）。
 */
export async function decodeToWav(inputPath, outPath, options = {}) {
    const raw = await readFile(inputPath);
    if (isSilkData(raw.subarray(0, 16)) && await writeSilkWav(raw, outPath))
        return 'silk';
    const ffmpeg = await findCommand('ffmpeg');
    if (ffmpeg === undefined)
        throw new Error('ffmpeg not found on PATH (needed to convert voice to WAV)');
    await runProcess(ffmpeg, ['-y', '-i', inputPath, '-ar', String(VOICE_SAMPLE_RATE), '-ac', '1', '-f', 'wav', outPath], options.timeoutMs);
    return 'ffmpeg';
}
/** 扫 PATH 找可执行文件；不经过 shell（配置里的名字不会被 shell 解释）。 */
export async function findCommand(name) {
    const win = process.platform === 'win32';
    // Windows 的 shell-less spawn 只能直接起 .exe/.com：.bat/.cmd 需要 shell（CVE-2024-27980 起 spawn 抛 EINVAL），
    // npm 放在旁边的无扩展名 shim 是 sh 脚本；也不按 PATHEXT 找，避免拿到跑不起来的文件。
    const exts = win ? [...(extname(name) !== '' ? [''] : []), '.com', '.exe'] : [''];
    for (const dir of (process.env.PATH ?? '').split(win ? ';' : ':').filter(entry => entry !== '')) {
        for (const ext of exts) {
            const candidate = join(dir, name + ext);
            try {
                await access(candidate, constants.X_OK);
                return candidate;
            }
            catch {
                // 不存在或不可执行：看下一个候选
            }
        }
    }
    return undefined;
}
/** 跑一个子进程：stdout 丢弃（输出文件走磁盘约定），只收 stderr 用于报错；超时强杀并拒绝。 */
export async function runProcess(program, args, timeoutMs = DEFAULT_TIMEOUT_MS) {
    const limit = timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;
    await new Promise((resolvePromise, rejectPromise) => {
        const child = spawn(program, args, { stdio: ['ignore', 'ignore', 'pipe'] });
        let stderr = '';
        let settled = false;
        const finish = (error) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            if (error === undefined)
                resolvePromise();
            else
                rejectPromise(error);
        };
        const timer = setTimeout(() => {
            if (settled)
                return;
            child.kill('SIGKILL');
            finish(new Error('command timed out after ' + limit + 'ms: ' + program));
        }, limit);
        child.stderr.on('data', chunk => {
            stderr = (stderr + String(chunk)).slice(-4000);
        });
        child.on('error', error => finish(error));
        child.on('close', code => {
            if (code === 0)
                finish();
            else
                finish(new Error('command exited with code ' + code + ': ' + program + '\n' + stderr.slice(-2000)));
        });
    });
}
