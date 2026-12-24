/** 语音转文字引擎与串行调度。 */
import { randomUUID } from 'node:crypto';
import { access, mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { decodeToWav, findCommand, runProcess } from '../media/index.js';
const DEFAULT_TIMEOUT_MS = 60_000;
/** 模型名按 whisper.cpp 默认安装位置找 ggml-<name>.bin；带路径或 .bin 后缀的按路径校验。 */
async function findWhisperCppModel(model) {
    if (isAbsolute(model) || model.includes('/') || model.includes('\\') || model.endsWith('.bin')) {
        try {
            await access(model);
            return model;
        }
        catch {
            return undefined;
        }
    }
    const name = 'ggml-' + model + '.bin';
    const home = process.env.HOME || process.env.USERPROFILE || homedir();
    const candidates = [
        '/opt/homebrew/share/whisper.cpp/models/' + name,
        '/usr/local/share/whisper.cpp/models/' + name,
        join(home, '.cache/whisper.cpp/' + name),
        join(home, 'whisper.cpp/models/' + name),
    ];
    for (const candidate of candidates) {
        try {
            await access(candidate);
            return candidate;
        }
        catch {
            // 看下一个候选位置
        }
    }
    return undefined;
}
/** 识别服务：一个实例一条串行队列（并发语音不并行拉起 whisper）；单次失败只影响自己。 */
export class Transcriber {
    options;
    queue = Promise.resolve();
    constructor(options) {
        this.options = options;
    }
    applyConfig(options) {
        this.options = options;
    }
    /** 是否开启转写；只是给调用方的开关信号，transcribe 本身不检查。 */
    get enabled() {
        return this.options.enabled;
    }
    /** 串行执行；成功返回去空白后的文字（可能为空串），失败抛错。 */
    transcribe(filePath) {
        const run = this.queue.then(() => this.transcribeNow(filePath));
        this.queue = run.catch(() => undefined);
        return run;
    }
    async transcribeNow(filePath) {
        // 工作目录放在输入文件旁边并沿用 stt_* 前缀：media 的 TTL 清理按该前缀兜底清残留。
        const workDir = join(dirname(filePath), 'stt_' + randomUUID().slice(0, 8));
        await mkdir(workDir, { recursive: true });
        try {
            const wavPath = join(workDir, 'audio.wav');
            const timeout = this.options.timeoutMs > 0 ? this.options.timeoutMs : DEFAULT_TIMEOUT_MS;
            await decodeToWav(filePath, wavPath, { timeoutMs: timeout });
            return (await this.runEngine(await this.resolveEngine(), wavPath, workDir, timeout)).trim();
        }
        finally {
            // 清理失败不能盖掉转写结果 / 原始错误；残留交给 media 的 TTL 清理。
            try {
                await rm(workDir, { recursive: true, force: true });
            }
            catch {
                // best effort
            }
        }
    }
    async resolveEngine() {
        const { engine, command } = this.options;
        if (engine === 'custom' || engine === 'dsh')
            return engine;
        if (engine !== 'auto')
            return engine;
        if ((await findCommand('whisper-cli')) !== undefined)
            return 'whisper-cpp';
        if ((await findCommand('whisper')) !== undefined)
            return 'openai';
        if ((await findCommand('mlx_whisper')) !== undefined)
            return 'openai';
        // auto 末位回退到已配置的 custom；dsh 只能显式选择，不参与自动探测。
        if (command !== '')
            return 'custom';
        throw new Error('STT: no whisper engine found (tried whisper-cli, whisper, mlx_whisper); install one or set stt.command');
    }
    async runEngine(engine, wavPath, workDir, timeoutMs) {
        if (engine === 'dsh')
            return this.runDsh(wavPath, timeoutMs);
        if (engine === 'custom') {
            const program = this.options.command !== '' ? this.options.command : 'whisper';
            const args = this.options.args.map(arg => arg.replaceAll('{file}', wavPath).replaceAll('{out}', join(workDir, 'out')));
            await runProcess(program, args, timeoutMs);
            return readFirstTxt(workDir);
        }
        if (engine === 'openai') {
            const program = (await findCommand('whisper')) ?? (await findCommand('mlx_whisper'));
            if (program === undefined)
                throw new Error('STT: whisper CLI not found');
            // mlx_whisper 用连字符参数，openai-whisper 用下划线；按可执行文件名区分（Windows 上带 .exe）。
            const isMlx = basename(program).startsWith('mlx_whisper');
            const args = isMlx
                ? [wavPath, '--model', this.options.model, '--output-format', 'txt', '--output-dir', workDir, '--verbose', 'False']
                : [wavPath, '--model', this.options.model, '--output_format', 'txt', '--output_dir', workDir, '--verbose', 'False'];
            await runProcess(program, args, timeoutMs);
            return readFirstTxt(workDir);
        }
        const program = await findCommand('whisper-cli');
        if (program === undefined)
            throw new Error('STT: whisper-cli not found');
        const model = await findWhisperCppModel(this.options.modelCpp ?? this.options.model);
        if (model === undefined) {
            throw new Error('STT: whisper.cpp model not found for "' + (this.options.modelCpp ?? this.options.model) + '" (set sttModelCpp to an absolute .bin path)');
        }
        await runProcess(program, ['-m', model, '-f', wavPath, '-otxt', '-of', join(workDir, 'out')], timeoutMs);
        return readFirstTxt(workDir);
    }
    async runDsh(wavPath, timeoutMs) {
        // 管线产物是 16 kHz 单声道 PCM16 WAV：宿主 SenseVoice 按这个格式校验。
        const audio = await readFile(wavPath);
        let service;
        try {
            service = this.options.getSpeechToText?.();
        }
        catch {
            service = undefined;
        }
        if (service === undefined)
            throw new Error('STT: DSH 语音转写服务不可用（需启用宿主实验性语音输入）');
        if (service.listProviders().length === 0)
            throw new Error('STT: DSH 语音转写服务没有可用 provider（需启用宿主实验性语音输入）');
        // provider 未就绪时 transcribe() 直接抛错且不会自动下载：查 snapshot 后 best-effort 触发 prepare()，
        // 本次仍按失败降级，宿主后台准备完成后下一条语音即可转写。
        const snap = service.snapshot();
        const selected = snap.providers.find(provider => provider.id === snap.selection.providerId);
        const preparation = selected?.preparation;
        const phase = preparation?.phase;
        if (phase !== undefined && phase !== 'ready' && phase !== 'standby') {
            if (phase === 'unprepared' || phase === 'failed' || phase === 'cancelled') {
                try {
                    // prepare 可能返回 Promise：后台准备失败不能变成未处理拒绝击穿进程。
                    void Promise.resolve(service.prepare(snap.selection.providerId)).catch(() => undefined);
                }
                catch {
                    // 准备失败由宿主上报
                }
            }
            const why = typeof preparation?.message === 'string' && preparation.message !== '' ? '：' + preparation.message.slice(0, 240) : '';
            if (phase === 'failed')
                throw new Error('STT: DSH 语音 provider 准备失败（phase=' + phase + why + '）');
            if (phase === 'unprepared' || phase === 'cancelled') {
                throw new Error('STT: DSH 语音 provider 尚未准备就绪（phase=' + phase + '，首次需下载模型）；宿主已在后台准备，后续消息可正常转写');
            }
            throw new Error('STT: DSH 语音 provider 尚未准备就绪（phase=' + phase + why + '）；宿主正在准备，稍后再试');
        }
        // providerId / language 省略：沿用宿主默认 provider 与语言配置。
        const spec = service.resolve({ audio });
        return (await service.transcribe(spec, AbortSignal.timeout(timeoutMs))).text;
    }
}
/** whisper CLI 的输出只落 .txt，文件名随引擎不同，取工作目录里第一个即可。 */
async function readFirstTxt(dir) {
    const entries = await readdir(dir);
    const txt = entries.find(name => name.endsWith('.txt'));
    if (txt === undefined)
        return '';
    return (await readFile(join(dir, txt), 'utf8')).trim();
}
/** 入站模型文本里的转写标注；空文本返回 ''，调用方保留 [语音] 占位。 */
export function transcriptLabel(text) {
    return text !== '' ? '\n[语音转写] ' + text : '';
}
