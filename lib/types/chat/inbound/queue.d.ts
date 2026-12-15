/**
 * 入站排队：每会话一条串行链（先到先答）+ 可选的连发合并（inboundMergeEnabled；按发送者分槽，命令不合并）。
 * 只等合并窗口与自身处理；deliver 交回合即返回，不等回合空闲。
 */
import type { MessageEvent } from '../../onebot/types.js';
export declare const INBOUND_MAX_PENDING = 50;
export declare const INBOUND_MERGE_WINDOW_MS = 600;
export declare const INBOUND_MERGE_MAX_WAIT_MS = 3000;
export interface MergedMessage extends MessageEvent {
    messageIds: string[];
}
export interface InboundTimers {
    schedule(fn: () => void, ms: number): unknown;
    cancel(handle: unknown): void;
}
export interface InboundQueueOptions {
    log(level: 'debug' | 'info' | 'warn' | 'error', message: string): void;
    deliver(event: MergedMessage): Promise<void>;
    mergeEnabled?: boolean;
    mergeBySender?: boolean;
    mergeWindowMs?: number;
    /** 0 = 不封顶（只等合并窗口）；默认 3000 */
    mergeMaxWaitMs?: number;
    maxPending?: number;
    timers?: InboundTimers;
    now?: () => number;
}
/** 斜杠命令不参与合并（文本段拼起来以 / 开头；@ 段不算文本）。 */
export declare function isCommandText(event: MessageEvent): boolean;
export declare function mergeInboundMessages(events: readonly MessageEvent[]): MergedMessage;
export declare class InboundQueue {
    private readonly log;
    private readonly deliver;
    private mergeEnabled;
    private readonly mergeBySender;
    private mergeWindowMs;
    private mergeMaxWaitMs;
    private readonly maxPending;
    private readonly timers;
    private readonly now;
    private readonly chains;
    private readonly slots;
    private pending;
    private stopped;
    constructor(options: InboundQueueOptions);
    applyConfig(options: {
        mergeEnabled?: boolean;
        mergeWindowMs?: number;
        mergeMaxWaitMs?: number;
    }): void;
    /** 推入一条消息：命令/关闭合并时直接串行；否则进合并槽等窗口（封顶 mergeMaxWaitMs，0 不封顶）。 */
    push(event: MessageEvent): Promise<void>;
    stop(): void;
    private flush;
    private enqueue;
}
