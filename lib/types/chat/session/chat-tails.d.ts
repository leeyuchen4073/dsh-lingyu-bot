import type { ChatId, SessionLog } from '../types.js';
export declare const TAIL_MAX_MESSAGES = 8;
export declare const TAIL_MAX_MESSAGES_LIMIT = 50;
export declare const TAIL_TEXT_MAX = 300;
export declare const TAILS_FILE = "chat-tails.json";
export declare const TAIL_SAVE_DEBOUNCE_MS = 800;
export declare const NEW_SESSION_GREETING_PROMPT = "\uFF08\u53EF\u81EA\u7136\u63A5\u8BDD\uFF1B\u4E0D\u60F3\u8BF4\u5C31\u5199 [[\u4E0D\u56DE]]\u3002\uFF09";
export declare const NEW_SESSION_GREETING_BARE = "\uFF08\u65B0\u4F1A\u8BDD\u3002\u53EF\u81EA\u7136\u63A5\u8BDD\uFF1B\u4E0D\u60F3\u8BF4\u5C31\u5199 [[\u4E0D\u56DE]]\u3002\uFF09";
export type TailRole = 'user' | 'assistant';
export interface TailEntry {
    role: TailRole;
    text: string;
    turn: number;
    from?: string;
}
/** 只留人读的原话：剥 tag（<msg>/<user_message>）与 plain（抬头+缩进）信封及可信元数据前缀，两种格式都认。 */
export declare function normalizeTailText(text: string): string;
export declare function buildGreetingPrompt(tail: readonly TailEntry[]): string;
export interface ChatTailsOptions {
    stateDir: string;
    log?: SessionLog;
    /** config.chatTailsMaxMessages：1–50，默认 8 */
    maxMessages?: number;
    saveDebounceMs?: number;
    now?: () => number;
}
export declare class ChatTails {
    private readonly stateDir;
    private readonly log;
    private maxMessages;
    private readonly now;
    private readonly queue;
    private readonly saver;
    private cache;
    private loading;
    private readonly pending;
    private readonly turnAt;
    private readonly turnSeq;
    constructor(options: ChatTailsOptions);
    get path(): string;
    applyConfig(maxMessages: number | undefined): void;
    /** 启动预热：提前读盘；加载完成前的 push 会先进队列，由 load 补进。 */
    preload(): void;
    read(chatId: ChatId): Promise<TailEntry[]>;
    private load;
    /** 同一回合连着来的 assistant 输出并成一条（留最长的）；超上限淘汰最旧。 */
    push(chatId: ChatId, role: TailRole, text: string, from?: string): void;
    drop(chatId: ChatId): void;
    save(): Promise<void>;
    stop(): Promise<void>;
}
