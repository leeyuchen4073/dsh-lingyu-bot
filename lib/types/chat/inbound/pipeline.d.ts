/** 入站主流程。 */
import type { Config } from '../../config.js';
import type { MediaStore } from '../../media/index.js';
import type { InboundEvent } from '../../onebot/types.js';
import { type ReplyMidLedger } from '../reply-mid.js';
import { SeenChatStore } from '../session/startup-replay.js';
import { type ChatPolicy } from '../session/chat.js';
import type { ChatHistory } from '../session/chat-history.js';
import type { ChatId, ChatSettings, InboundBlock, SessionLog, TurnBlock, UserRole } from '../types.js';
import type { InboundTraceEvent, InboundTranscriber } from './expand.js';
import type { InboundTimers } from './queue.js';
export type InboundConfig = Pick<Config, 'stateDir' | 'promptStyle' | 'botQQ' | 'ignoreSelf' | 'requireMention' | 'replyCountsAsMention' | 'atAllCountsAsMention' | 'unknownCommand' | 'gifFramesEnabled' | 'inboxQueueEnabled' | 'inboundMergeEnabled' | 'inboxQueueDelayMs' | 'inboxQueueMaxWaitMs' | 'rateLimitPerMinute' | 'dedupWindowSeconds' | 'bystanderEnabled' | 'bystanderCapacity' | 'bystanderTopics' | 'bystanderCooldownMinutes' | 'bystanderDailyLimit' | 'inboundFileMaxBytes' | 'notices'>;
export interface InboundCommand {
    name: string;
    rawName: string;
    arg: string;
    known: boolean;
    adminOnly: boolean;
    allowed: boolean;
    role: UserRole;
    chatId: ChatId;
    userId: string;
    nickname: string;
}
export interface CommandCatalogLike {
    resolve(name: string): {
        name: string;
        adminOnly: boolean;
    } | undefined;
}
export declare const DEFAULT_INBOUND_COMMANDS: readonly ["new", "stop", "steer", "model", "workspace", "preset", "session", "status", "doctor", "retry", "id", "ver", "ocr", "silent", "initiative", "mode", "plan", "permission", "goal", "help"];
export declare const DEFAULT_COMMAND_CATALOG: CommandCatalogLike;
export interface InboundRegistryLike {
    getSettings(chatId: ChatId): ChatSettings;
    sweepIdleChats?(): Promise<void>;
}
export interface InboundDeps {
    config: InboundConfig;
    policy: ChatPolicy;
    turn: Pick<TurnBlock, 'dispatch'>;
    media: MediaStore;
    transcriber: InboundTranscriber;
    call(action: string, params: Record<string, unknown>): Promise<unknown>;
    selfId(): string;
    registry?: InboundRegistryLike;
    seen?: SeenChatStore;
    ledger?: Pick<ReplyMidLedger, 'record'>;
    history?: ChatHistory;
    sendText?(chatId: ChatId, text: string, options?: {
        bubbles?: boolean;
        queuable?: boolean;
    }): Promise<string[]>;
    onCommand?(command: InboundCommand): Promise<boolean> | boolean;
    commandCatalog?: CommandCatalogLike;
    interceptQuestionAnswer?(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
    interceptApprovalAnswer?(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
    knownNickname?(chatId: ChatId, userId: string): string;
    rememberNickname?(chatId: ChatId, userId: string, nickname: string): void;
    resolveNickname?(chatId: ChatId, kind: 'private' | 'group', groupId: string, userId: string): Promise<string>;
    log: SessionLog;
    trace?(chatId: ChatId, event: InboundTraceEvent): void;
    now?(): number;
    timers?: InboundTimers;
}
export declare const DEDUP_MAX_ENTRIES = 4096;
export declare const RATE_LIMIT_NOTICE_TEXT: "⏳ 消息太频繁，请稍后再试。";
export declare class InboundPipeline implements InboundBlock {
    private cfg;
    private readonly deps;
    private readonly now;
    private readonly queue;
    private readonly silentBacklog;
    private readonly ambient;
    private readonly bystander;
    private readonly pokes;
    private readonly seen;
    private readonly seenOwned;
    private seenLoad;
    private readonly nicknames;
    private readonly timers;
    private readonly dedup;
    private readonly rate;
    private replaying;
    constructor(deps: InboundDeps);
    applyConfig(raw: Config): void;
    handleEvent(event: InboundEvent, opts?: {
        injected?: boolean;
        trusted?: boolean;
        agent?: boolean;
    }): Promise<void>;
    replayMissed(): Promise<number>;
    stop(): Promise<void>;
    private enqueue;
    private noteSeenEvent;
    private ensureSeen;
    private selfIdOf;
    private handleNotice;
    private handlePoke;
    private recordHistory;
    private recordInboundMessage;
    private resolveMention;
    private composeContent;
    private tryAnswerHooks;
    private processMessage;
    private holdSilentMessage;
    private scheduleSilentBacklog;
    refreshSilentBacklog(chatId: ChatId): void;
    private flushSilentBacklog;
    private commandParts;
    private consumeCommand;
    private invokeCommand;
    private duplicated;
    private rateLimited;
    private resolveSenderNickname;
    private lookupNickname;
    private rememberNickname;
    private feedBystander;
    private dispatchTurn;
    private expandContext;
    private trace;
    private log;
}
