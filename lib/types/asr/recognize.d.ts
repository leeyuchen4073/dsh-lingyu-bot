export type AsrEngine = 'auto' | 'openai' | 'whisper-cpp' | 'custom' | 'dsh';
export interface TranscriberOptions {
    enabled: boolean;
    engine: AsrEngine;
    /** custom 引擎的程序名或路径；留空回退 whisper。 */
    command: string;
    /** custom 引擎参数模板：{file} → 16 kHz WAV，{out} → 工作目录内输出前缀。 */
    args: string[];
    /** openai（whisper.py）: --model 值（small/base/medium… 或 .pt）。 */
    model: string;
    /** whisper.cpp 的模型名或 .bin 路径；缺省退回 model。 */
    modelCpp?: string;
    /** 单次转写超时（毫秒）；<=0 用 60s 默认。 */
    timeoutMs: number;
    /** 实时读取宿主可选 speechToText（未装/未启用/读取抛错都 undefined）；不能写成 Cordis inject，否则变硬依赖。 */
    getSpeechToText?: () => SpeechToTextLike | undefined;
}
/** 宿主 speechToText 服务的最小结构类型：只声明用到的成员，不 import 宿主包。 */
export interface SpeechToTextLike {
    resolve(request: {
        readonly audio: Uint8Array;
        readonly providerId?: string;
        readonly language?: string;
    }): unknown;
    transcribe(spec: unknown, signal: AbortSignal): Promise<{
        readonly text: string;
    }>;
    listProviders(): readonly unknown[];
    snapshot(): {
        readonly providers: readonly {
            readonly id: string;
            readonly preparation?: {
                readonly phase: string;
                readonly message?: string;
                readonly download?: {
                    readonly resource?: string;
                    readonly source?: string;
                    readonly reason?: string;
                    readonly code?: string;
                    readonly status?: number;
                };
            };
        }[];
        readonly selection: {
            readonly providerId: string;
            readonly language: string;
        };
    };
    prepare(providerId?: string): unknown;
}
/** 识别服务：一个实例一条串行队列（并发语音不并行拉起 whisper）；单次失败只影响自己。 */
export declare class Transcriber {
    private options;
    private queue;
    constructor(options: TranscriberOptions);
    applyConfig(options: TranscriberOptions): void;
    /** 是否开启转写；只是给调用方的开关信号，transcribe 本身不检查。 */
    get enabled(): boolean;
    /** 串行执行；成功返回去空白后的文字（可能为空串），失败抛错。 */
    transcribe(filePath: string): Promise<string>;
    private transcribeNow;
    private resolveEngine;
    private runEngine;
    private runDsh;
}
/** 入站模型文本里的转写标注；空文本返回 ''，调用方保留 [语音] 占位。 */
export declare function transcriptLabel(text: string): string;
