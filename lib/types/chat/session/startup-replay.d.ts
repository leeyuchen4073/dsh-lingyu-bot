import type { MessageEvent } from '../../onebot/types.js';
import type { ChatId, SessionLog } from '../types.js';
export declare const CHAT_SEEN_FILE = "chat-seen.json";
export declare const REPLAY_LOOKBACK_MS = 30000;
export declare const REPLAY_MIN_AGE_MS = 500;
export declare const REPLAY_MAX_MESSAGES = 20;
export declare const SEEN_SAVE_DEBOUNCE_MS = 1000;
export declare const SEEN_MAX_CHATS = 50;
export interface SeenChatStoreOptions {
    stateDir: string;
    log?: SessionLog;
    now?: () => number;
    saveDebounceMs?: number;
}
export declare class SeenChatStore {
    private readonly stateDir;
    private readonly log;
    private readonly now;
    private readonly queue;
    private readonly saver;
    private readonly map;
    private loading;
    private loaded;
    private dirty;
    constructor(options: SeenChatStoreOptions);
    get path(): string;
    load(): Promise<void>;
    note(chatId: ChatId, at?: number): void;
    entries(): ReadonlyArray<readonly [ChatId, number]>;
    private setIfNewer;
    flush(): Promise<void>;
    stop(): Promise<void>;
    private prune;
}
export declare function noteSeen(store: SeenChatStore, event: Pick<MessageEvent, 'target' | 'time'>, now?: number): void;
export interface ReplayOptions {
    seen: SeenChatStore;
    selfId: string;
    call: (action: string, params: Record<string, unknown>) => Promise<unknown>;
    dispatch: (event: MessageEvent) => void;
    now?: number;
    log?: SessionLog;
    maxMessages?: number;
}
export declare function replayMissedMessages(options: ReplayOptions): Promise<number>;
