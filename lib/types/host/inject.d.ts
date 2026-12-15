import type { InboundEvent } from '../onebot/types.js';
import type { TraceSink } from './trace.js';
export declare const INJECT_FILE = "qq-inject.jsonl";
export declare const INTERCEPTED_MESSAGE_ID = -1;
export declare const MIN_INJECT_INTERVAL_MS = 500;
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
    intervalMs: number;
    handleEvent(event: InboundEvent): Promise<void>;
    trace?: TraceSink | undefined;
    log(level: 'info' | 'warn', message: string): void;
}
export declare class InjectChannel {
    readonly intervalMs: number;
    private readonly dryRun;
    private readonly opts;
    private readonly activeRounds;
    private timer;
    private consumedBytes;
    private lastWarnAt;
    private stopped;
    private readonly stats;
    constructor(options: InjectChannelOptions);
    get intercepting(): boolean;
    start(): Promise<void>;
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
