/** 同目录唯一临时文件写完再 rename：崩溃不会留下半截 JSON；失败清临时文件。 */
export declare function atomicWriteText(file: string, text: string, mode?: number): Promise<void>;
export declare function atomicWriteJson(file: string, value: unknown): Promise<void>;
/** 区分缺文件（正常的首次启动）/ 内容损坏（隔离或降级）/ 其它 I/O 错误（只告警）。 */
export type JsonReadResult = {
    ok: true;
    value: unknown;
} | {
    ok: false;
    reason: 'missing' | 'invalid' | 'io';
    error?: unknown;
};
export declare function readJsonFile(file: string): Promise<JsonReadResult>;
/** 去抖任务：schedule 重置计时；flush 立即执行并等待（含已在跑的一次）；stop 前用它保证最后状态落盘。 */
export declare class DebouncedTask {
    private timer;
    private running;
    private readonly delayMs;
    private readonly run;
    private readonly unref;
    constructor(delayMs: number, run: () => void | Promise<void>, options?: {
        unref?: boolean;
    });
    get pending(): boolean;
    private clearTimer;
    schedule(): void;
    flush(): Promise<void>;
    cancel(): void;
    private fire;
}
/** 按调用顺序串行执行异步任务：同一文件的多路写不会乱序覆盖。 */
export declare class SerialQueue {
    private tail;
    run<T>(task: () => Promise<T>): Promise<T>;
    idle(): Promise<void>;
}
