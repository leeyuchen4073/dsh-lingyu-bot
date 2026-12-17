import type { ChatId, InteractionCreateInput, InteractionKind, InteractionOutcome, InteractionRecord, InteractionStoreLike, InteractionWaitOptions, SessionLog } from '../types.js';
export declare const DEFAULT_INTERACTION_TIMEOUT_MS: number;
export declare const INTERACTION_MAX_ENTRIES = 500;
export interface InteractionStoreOptions {
    log?: SessionLog;
    now?(): number;
    defaultTimeoutMs?: number;
    schedule?(fn: () => void, ms: number): unknown;
    cancel?(handle: unknown): void;
}
export declare class InteractionStore implements InteractionStoreLike {
    private readonly log;
    private readonly now;
    private readonly defaultTimeoutMs;
    private readonly scheduleFn;
    private readonly cancelFn;
    private readonly entries;
    private seq;
    constructor(options?: InteractionStoreOptions);
    create(input: InteractionCreateInput): InteractionRecord;
    wait(id: string, options?: InteractionWaitOptions): Promise<InteractionOutcome>;
    resolve(id: string, result: unknown): boolean;
    cancel(id: string, reason?: string): boolean;
    cancelChat(chatId: ChatId, reason?: string): number;
    get(id: string): InteractionRecord | undefined;
    forChat(chatId: ChatId, kind?: InteractionKind): InteractionRecord[];
    snapshot(): InteractionRecord[];
    stop(): void;
    private openEntry;
    private mark;
    private onTimeout;
    private settle;
    private outcomeOf;
    private settled;
    private clearTimer;
    private prune;
}
