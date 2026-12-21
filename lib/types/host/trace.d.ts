export declare const TRACE_FILE = "qq-trace.jsonl";
export declare function traceRotatedFile(generation: number): string;
export declare const REASON_MAX_LENGTH = 300;
export { TRACE_STAGES, TRACE_REASONS } from '../shared/trace-texts.js';
export declare function newTraceId(now?: number): string;
export interface TraceEvent {
    v: 1;
    ts: number;
    traceId: string;
    stage: string;
    ok: boolean;
    reason?: string;
    chatId?: string;
    messageId?: string;
    ms?: number;
    data?: Record<string, unknown>;
}
export interface TraceScope {
    readonly traceId: string;
    readonly chatId: string;
    readonly messageId: string | undefined;
}
export declare function runWithTrace<T>(scope: TraceScope | undefined, fn: () => T): T;
export declare function currentTrace(): TraceScope | undefined;
export type TraceEmitInput = Omit<TraceEvent, 'v' | 'ts' | 'ok'> & {
    ok?: boolean;
};
export interface TraceSinkOptions {
    dir?: string;
    enabled?: boolean;
    level?: 'debug' | 'warn';
    maxBytes?: number;
    maxQueue?: number;
    keepRotated?: number;
    now?: () => number;
    log?: (level: 'warn', message: string) => void;
}
export declare class TraceSink {
    readonly enabled: boolean;
    private readonly level;
    private readonly dir;
    private readonly maxBytes;
    private readonly maxQueue;
    private readonly keepRotated;
    private readonly nowFn;
    private readonly log;
    private readonly queue;
    private readonly causes;
    private writeChain;
    private lastWriteWarnAt;
    private readonly stats;
    private readonly writer;
    constructor(options?: TraceSinkOptions);
    now(): number;
    scope(traceId: string, chatId: string, messageId?: string): TraceScope;
    emit(input: TraceEmitInput): TraceEvent | null;
    flush(): Promise<void>;
    private drain;
    getStats(): {
        written: number;
        dropped: number;
        suppressed: number;
        writeFailures: number;
        rotated: number;
    };
}
