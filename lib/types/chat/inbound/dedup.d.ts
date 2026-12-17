import type { SessionLog } from '../types.js';
export declare const DEDUP_FILE = "chat-dedup.json";
export declare const DEDUP_SAVE_DEBOUNCE_MS = 1000;
export interface DedupEntry {
    userId: string;
    time: number;
    at: number;
}
export interface DedupStoreOptions {
    stateDir: string;
    windowMs: number;
    maxEntries: number;
    now?: () => number;
    log?: SessionLog;
    saveDebounceMs?: number;
}
export declare class DedupStore {
    private readonly entries;
    private readonly stateDir;
    private windowMs;
    private readonly maxEntries;
    private readonly now;
    private readonly log;
    private readonly queue;
    private readonly saver;
    private loaded;
    private loading;
    private dirty;
    constructor(options: DedupStoreOptions);
    applyConfig(windowMs: number): void;
    get file(): string;
    get enabled(): boolean;
    size(): number;
    snapshot(): Record<string, DedupEntry>;
    load(): Promise<void>;
    hit(chatId: string, messageId: string, userId: string, time: number): boolean;
    save(): Promise<void>;
    stop(): Promise<void>;
}
