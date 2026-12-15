export declare const VOICE_SAMPLE_RATE = 16000;
export interface DecodeAudioOptions {
    /** 单次转码超时（毫秒）；缺省/<=0 用 60s。 */
    timeoutMs?: number;
}
/** QQ 语音落地常见 SILK v3 魔数；部分协议端会多写一个帧类型字节（0x02/0x03）。 */
export declare function isSilkData(head: Uint8Array): boolean;
/** 16-bit 单声道 PCM 包成最小 44 字节头 WAV。 */
export declare function pcm16ToWav(pcm: Uint8Array, sampleRate: number): Buffer;
/** 解码失败或空音轨返回 false，调用方回落 ffmpeg（宁可多试一次，也别丢整条语音）。 */
export declare function writeSilkWav(bytes: Uint8Array, outPath: string): Promise<boolean>;
/**
 * 把任意语音输入转成 16 kHz 单声道 WAV。先看魔数走 SILK；否则用 ffmpeg。
 * @returns 'silk' / 'ffmpeg' 表示实际走的路径；两者都失败时抛错（缺 ffmpeg、进程非零退出、超时等）。
 */
export declare function decodeToWav(inputPath: string, outPath: string, options?: DecodeAudioOptions): Promise<'silk' | 'ffmpeg'>;
/** 扫 PATH 找可执行文件；不经过 shell（配置里的名字不会被 shell 解释）。 */
export declare function findCommand(name: string): Promise<string | undefined>;
/** 跑一个子进程：stdout 丢弃（输出文件走磁盘约定），只收 stderr 用于报错；超时强杀并拒绝。 */
export declare function runProcess(program: string, args: string[], timeoutMs?: number): Promise<void>;
