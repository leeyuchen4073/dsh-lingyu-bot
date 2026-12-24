import type { ChatId, SessionLog } from '../types.js';
export declare const INTERIM_PENDING_FLUSH_MS = 400;
export declare const INTERIM_RECALL_SPACING_MS = 60;
export declare const DEFAULT_INTERIM_RECALL_MS = 90000;
export interface InterimMessage {
    id?: string;
    content?: ReadonlyArray<{
        type?: string;
        text?: string;
    }>;
}
export interface InterimConfig {
    interimRecallMs?: number;
    interimRecall?: boolean;
    promptStyle?: 'tag' | 'plain';
    pendingFlushMs?: number;
    recallSpacingMs?: number;
}
export interface InterimDeps {
    sendReply(chatId: ChatId, text: string, options?: {
        bubbles?: boolean;
        queuable?: boolean;
    }): Promise<string[]>;
    chainTail(chatId: ChatId): Promise<void>;
    effectiveInterim(chatId: ChatId): boolean;
    recallMessage?(chatId: ChatId, messageId: string): Promise<unknown>;
    config: InterimConfig;
    log?: SessionLog;
    now?(): number;
    schedule?(fn: () => void, ms: number): unknown;
    cancel?(handle: unknown): void;
}
type InterimState = 'idle' | 'accumulating' | 'settling';
interface BufferEntry {
    id: string;
    text: string;
    sentAt: number;
}
export declare class InterimTracker {
    private readonly deps;
    private readonly states;
    private readonly now;
    private readonly scheduleFn;
    private readonly cancelFn;
    constructor(deps: InterimDeps);
    private chat;
    private log;
    private live;
    private beginTurn;
    onTurnStart(chatId: ChatId): void;
    onNewUserTurn(chatId: ChatId): void;
    private flushPending;
    private sendFinal;
    clearLoop(chatId: ChatId): void;
    takePendingText(chatId: ChatId): string | null;
    inspect(chatId: ChatId): {
        state: InterimState;
        loopPending: string | null;
        buffer: BufferEntry[];
        recalled: string[];
        pendingFlush: boolean;
    };
    onAssistantMessage(chatId: ChatId, message: InterimMessage): void;
    onTurnEnd(chatId: ChatId, onSettled?: () => void): void;
    reset(chatId: ChatId): void;
    drop(chatId: ChatId): void;
    stopAll(): void;
    private armFlush;
    private clearFlush;
    private sendInterim;
    private completeInterim;
    private revoke;
    private sendSummary;
    private clearRecallTimer;
    private recallLoopMessages;
    private clearTrailTimers;
    private settleLoop;
}
export {};
