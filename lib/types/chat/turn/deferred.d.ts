import type { ChatId, SessionLog } from '../types.js';
import type { TurnTraceEvent } from './events.js';
import type { NoticeTexts } from './notices.js';
export declare const DEFERRED_REGISTRY_FILE = "deferred-delivery.jsonl";
export declare const DEFERRED_MAX_SEND_ATTEMPTS = 3;
export declare const DEFERRED_RETRY_BACKOFF_MS: readonly number[];
export declare const DEFERRED_MAX_ENTRIES = 200;
export declare const DEFERRED_PENDING_MAX_AGE_MS: number;
export declare const DEFERRED_PREFIX = "\uFF08\u8D85\u65F6\u8865\u53D1\uFF09\n";
export type DeferredEntryState = 'pending' | 'delivered' | 'failed' | 'uncertain' | 'cancelled';
export interface DeferredEntry {
    chatId: string;
    sessionId: string;
    traceId?: string;
    registeredAt: number;
    updatedAt: number;
    attempts: number;
    state: DeferredEntryState;
    reason?: string;
    ref?: string;
    resultText?: string;
    voice?: boolean;
}
export interface DeferredAssistantMessage {
    id?: string;
    content?: ReadonlyArray<{
        type?: string;
        text?: string;
    }>;
}
export interface DeferredTurnReason {
    kind?: string;
    error?: {
        message?: string;
    };
}
export interface DeferredContext {
    sendReply(chatId: ChatId, text: string, options?: {
        bubbles?: boolean;
        queuable?: boolean;
    }, voice?: boolean): Promise<string[]>;
    isTurnRunning(chatId: ChatId): boolean;
    takePendingText(chatId: ChatId): string | null;
    log: SessionLog;
    trace?(chatId: ChatId, event: TurnTraceEvent): void;
    stateDir: string;
    timeoutMs: number;
    notices?: NoticeTexts;
    isStopping?(): boolean;
}
export interface DeferredOptions {
    now?(): number;
    schedule?(fn: () => void, ms: number): unknown;
    cancel?(handle: unknown): void;
    sleep?(ms: number): Promise<void>;
}
export declare function classifySendError(error: unknown): 'retryable' | 'uncertain';
export declare function buildDeferredText(entry: DeferredEntry, reason: DeferredTurnReason | undefined): string;
export declare class DeferredDelivery {
    private readonly ctx;
    private readonly now;
    private readonly scheduleFn;
    private readonly cancelFn;
    private readonly sleepFn;
    private readonly entries;
    private readonly turnVoice;
    private readonly timers;
    private readonly delivering;
    private saveChain;
    constructor(ctx: DeferredContext, options?: DeferredOptions);
    private log;
    private finish;
    private trace;
    markTurnVoice(sessionId: string): void;
    onTurnStart(chatId: ChatId, sessionId: string): void;
    onAssistantMessage(chatId: ChatId, sessionId: string, message: DeferredAssistantMessage): boolean;
    onTurnEnd(sessionId: string, reason: DeferredTurnReason | undefined, ref?: string): boolean;
    cancelChat(chatId: ChatId): void;
    stopAll(): void;
    snapshot(): DeferredEntry[];
    private armTimer;
    private clearTimer;
    private onTimeout;
    private deliverWithRetry;
    private prune;
    private registryPath;
    save(): Promise<void>;
    loadPersisted(): Promise<void>;
}
