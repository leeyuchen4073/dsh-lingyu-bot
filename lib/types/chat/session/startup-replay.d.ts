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
/** 每 chat 最近一次见到的消息时间（event.time），回看窗口 30s、最多 50 个 chat；防抖落盘。 */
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
    /** 读盘（过期/非法条目丢掉）；可重复调用（共享同一次读盘），与 load 前的 note 按较大值合并。 */
    load(now?: number): Promise<void>;
    /** 推进水位；只前进不后退（乱序/重放不会把水位拉回去）。 */
    note(chatId: ChatId, at?: number): void;
    entries(): ReadonlyArray<readonly [ChatId, number]>;
    flush(): Promise<void>;
    stop(): Promise<void>;
    private prune;
}
/** 正常入站与回补共用：按 event.time 推进水位；时间缺失/非法才退回当前时间。 */
export declare function noteSeen(store: SeenChatStore, event: Pick<MessageEvent, 'target' | 'time'>, now?: number): void;
export interface ReplayOptions {
    seen: SeenChatStore;
    selfId: string;
    /** onebot 原始动作调用（get_group_msg_history / get_friend_msg_history）；权限与连接由调用方管。 */
    call: (action: string, params: Record<string, unknown>) => Promise<unknown>;
    /** 回补出的归一化消息；调用方负责投进入站（fire-and-forget 时自行 catch）。 */
    dispatch: (event: MessageEvent) => void;
    now?: number;
    log?: SessionLog;
    maxMessages?: number;
}
/** 连接恢复后对最近 30s 活跃过的会话补拉历史：只补水位之后、非自己发的消息，每会话最多 20 条。 */
export declare function replayMissedMessages(options: ReplayOptions): Promise<number>;
