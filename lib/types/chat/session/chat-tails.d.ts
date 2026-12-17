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
export declare function normalizeTailText(text: string): string;
export declare function buildGreetingPrompt(tail: readonly TailEntry[]): string;
export interface ChatTailsOptions {
    stateDir: string;
    log?: SessionLog;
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
    private readonly turns;
    constructor(options: ChatTailsOptions);
    get path(): string;
    applyConfig(maxMessages: number | undefined): void;
    preload(): void;
    read(chatId: ChatId): Promise<TailEntry[]>;
    private load;
    push(chatId: ChatId, role: TailRole, text: string, from?: string): void;
    private append;
    drop(chatId: ChatId): void;
    save(): Promise<void>;
    stop(): Promise<void>;
}
