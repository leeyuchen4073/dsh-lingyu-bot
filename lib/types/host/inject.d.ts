import type { InboundEvent } from '../onebot/types.js';
import type { TraceSink } from './trace.js';
export declare const INJECT_FILE = "qq-inject.jsonl";
export declare const INTERCEPTED_MESSAGE_ID = -1;
export declare const INJECT_WARN_WINDOW_MS: number;
export interface InjectRound {
    traceId: string;
    intercepted: number;
}
export declare function runInjectRound<T>(round: InjectRound, fn: () => T): T;
export declare function currentInjectRound(): InjectRound | undefined;
export declare function isWriteAction(action: string): boolean;
export declare function outboundTextOf(params: Record<string, unknown>): string;
export interface InjectChannelOptions {
    dir: string;
    dryRun: boolean;
    handleEvent(event: InboundEvent): Promise<void>;
    trace?: TraceSink | undefined;
    log(level: 'info' | 'warn', message: string): void;
}
export declare class InjectChannel {
    private readonly dryRun;
    private readonly opts;
    private trace;
    private readonly activeRounds;
    private watcher;
    private consumedBytes;
    private lastWarnAt;
    private stopped;
    private ticking;
    private readonly stats;
    private pendingTick;
    constructor(options: InjectChannelOptions);
    get intercepting(): boolean;
    start(): Promise<void>;
    setTrace(trace: TraceSink | undefined): void;
    stop(): Promise<void>;
    private skipHistory;
    private tick;
    consume(event: InboundEvent): Promise<void>;
    /** bridge 在 dispatch trace 回调里登记：注入回合的异步出站（终稿/工具）凭 chatId 找到当前 round。 */
    noteDispatch(chatId: string, round: InjectRound | undefined): void;
    activeRoundFor(chatId: string): InjectRound | undefined;
    clearChat(chatId: string): void;
    intercept(round: InjectRound | undefined, action: string, params: Record<string, unknown>): Promise<unknown>;
    getStats(): {
        consumed: number;
        skippedHistory: number;
        intercepted: number;
        parseErrors: number;
        readFailures: number;
    };
    private emitInjectEvent;
    private warnOnce;
}
