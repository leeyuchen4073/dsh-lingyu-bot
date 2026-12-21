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
    mergeMaxWaitMs?: number;
    maxPending?: number;
    timers?: InboundTimers;
    now?: () => number;
}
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
    push(event: MessageEvent): Promise<void>;
    stop(): void;
    private releaseSlot;
    private flush;
    private full;
    private enqueue;
}
