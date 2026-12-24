import type { Session } from '@deepseek-ai/dsh-session';
import type { Config } from '../../config.js';
import type { InitiativeCommand } from '../../shared/initiative-command.js';
import type { ChatPolicy } from '../session/chat.js';
import type { ChatTails } from '../session/chat-tails.js';
import type { ChatRegistry } from '../session/registry.js';
import type { ChatId, ImageAttachmentStoreLike, ModelInfoResolverLike, OutboundBlock, SessionLog, TurnBlock, TurnDispatchResult, TurnInput, UserRole } from '../types.js';
import type { TurnSessionEvents, TurnTraceEvent } from './events.js';
import { InteractionStore } from './interaction.js';
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        'plugin:bot': {
            kind: 'plugin:bot';
        };
    }
}
type TurnConfigKeys = 'newMessagePolicy' | 'autoSteerPolicy' | 'hostTurnSilent' | 'chatTailsEnabled' | 'firstMessageAsUser' | 'titleSyncEnabled' | 'sendErrorNotice' | 'interimMessages' | 'interimRecallMs' | 'interimRecall' | 'deferredTimeoutMs' | 'notices' | 'stateDir' | 'promptStyle';
export type TurnConfig = Pick<Config, TurnConfigKeys>;
export interface TurnDeps {
    config: TurnConfig;
    registry: ChatRegistry;
    outbound: OutboundBlock;
    policy: ChatPolicy;
    sessionEvents: TurnSessionEvents;
    attachments?: ImageAttachmentStoreLike;
    llm?: ModelInfoResolverLike;
    log: SessionLog;
    tails?: ChatTails;
    trace?(chatId: ChatId, event: TurnTraceEvent): void;
    flushSession?(session: Session): Promise<unknown>;
    deleteMessage?(chatId: ChatId, messageId: string): Promise<unknown>;
    relayCards?(chatId: ChatId, content: readonly unknown[]): void;
    refForError?(chatId: ChatId, message: string): string | undefined;
    onReaction?(chatId: ChatId, messageId: string): void;
    onUserTurn?(chatId: ChatId): void;
    onTurnSettled?(chatId: ChatId): void;
    onInitiativeCommand?(chatId: ChatId, command: InitiativeCommand): void;
    isStopping?(): boolean;
    now?(): number;
    schedule?(fn: () => void, ms: number): unknown;
    cancel?(handle: unknown): void;
    sleep?(ms: number): Promise<void>;
    interimTiming?: {
        pendingFlushMs?: number;
        recallSpacingMs?: number;
    };
}
export declare class TurnRunner implements TurnBlock {
    private readonly deps;
    private cfg;
    private readonly interimConfig;
    private readonly deferredCtx;
    private readonly interim;
    private readonly deferred;
    readonly interactions: InteractionStore;
    private readonly runtimes;
    private readonly now;
    private off;
    private stopping;
    constructor(deps: TurnDeps);
    applyConfig(config: TurnConfig): void;
    start(): Promise<void>;
    stopAll(): Promise<void>;
    isBusy(chatId: ChatId): boolean;
    activeTurnRole(chatId: ChatId): UserRole | undefined;
    dispatch(chatId: ChatId, input: TurnInput): Promise<TurnDispatchResult>;
    stop(chatId: ChatId): Promise<void>;
    retry(chatId: ChatId): Promise<TurnDispatchResult | undefined>;
    onChatRemoved(chatId: ChatId): void;
    private resetTurn;
    private clearRuntime;
    private chat;
    private sessionLogState;
    private inboxHasUserMessage;
    private canSteer;
    private followUp;
    private userMessage;
    private attachImages;
    private effectiveInterim;
    private onSessionEvent;
    private onCompactionSummary;
    private onTurnStart;
    private onAssistantMessage;
    private onTurnEnd;
    private sendDeferredReply;
    private sendTurnReply;
    private suppressTurnReply;
    private notify;
    private trace;
    private log;
}
export {};
