import type { ChatId, SessionLog } from '../types.js';
export type HistoryRole = 'user' | 'assistant';
export interface HistoryEntry {
    ts: number;
    role: HistoryRole;
    name: string;
    userId?: string;
    text: string;
    messageId?: string;
}
export interface HistorySearchQuery {
    keyword?: string;
    /** 毫秒，含 */
    from?: number;
    /** 毫秒，含 */
    to?: number;
    sender?: string;
    limit?: number;
    offset?: number;
}
export interface HistorySearchResult {
    items: HistoryEntry[];
    more: boolean;
}
export interface HistoryInput {
    chatId: ChatId;
    role: HistoryRole;
    name?: string;
    userId?: string;
    text: string;
    messageId?: string;
    ts?: number;
}
export interface ChatHistoryOptions {
    dir: string;
    log?: SessionLog;
    now?: () => number;
    maxBytes?: number;
    maxText?: number;
}
export declare function historyFilePath(dir: string, chatId: ChatId): string;
export declare class ChatHistory {
    private readonly dir;
    private readonly log;
    private readonly now;
    private readonly maxBytes;
    private readonly maxText;
    private readonly retentionMs;
    private readonly queue;
    private readonly sizes;
    private rotationSeq;
    private lastPruneAt;
    constructor(options: ChatHistoryOptions);
    record(input: HistoryInput): void;
    private enqueue;
    private append;
    private maybePrune;
    prune(): Promise<void>;
    private pruneNow;
    search(chatId: ChatId, query?: HistorySearchQuery): Promise<HistorySearchResult>;
    flush(): Promise<void>;
}
