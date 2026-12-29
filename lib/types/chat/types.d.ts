/** chat 块公共类型与契约。 */
import type { Agent, AgentStatus, SessionStartSource } from '@deepseek-ai/dsh-agent';
import type { SessionId } from '@deepseek-ai/dsh-session';
import type { Context } from '@deepseek-ai/cordis';
import type { Config } from '../config.js';
import type { ChatTarget, InboundEvent } from '../onebot/types.js';
export type ChatId = ChatTarget;
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type SessionLog = (level: LogLevel, message: string) => void;
export type UserRole = 'admin' | 'member';
export interface ChatPolicyConfig {
    allowFrom: readonly string[];
    groupAllowFrom: readonly string[];
    adminUsers: readonly string[];
    allowAllUsers: boolean;
    allowAllGroups: boolean;
    memberAllowedTools: readonly string[];
    wakeNamesAdmin: readonly string[];
    wakeNamesMember: readonly string[];
    autoSteerPolicy: 'admin' | 'all';
}
export type ChatDenyReason = 'dm-blocked' | 'group-blocked' | 'invalid-target';
export type ChatAdmission = {
    allowed: true;
    role: UserRole;
} | {
    allowed: false;
    role: UserRole;
    reason: ChatDenyReason;
};
export interface ChatToolAccess {
    role: UserRole | undefined;
    admin: boolean;
    allowedTools: ReadonlySet<string>;
    memberTier: boolean;
}
export interface ChatSession {
    readonly chatId: ChatId;
    readonly sessionId: SessionId;
    readonly agent: Agent;
    scopeInstalled: boolean;
    lastActivityAt: number;
    lastNickname: string;
    activeTurnRole: UserRole;
}
export interface PendingSelection {
    kind: 'workspace' | 'model' | 'preset' | 'session';
    phase?: 'providers' | 'models';
    provider?: string;
    items: Array<{
        label: string;
        payload: string;
    }>;
    createdAt: number;
}
export interface ChatSettings {
    workspacePath?: string;
    presetOverride?: string;
    interimOverride?: boolean;
    lastImagePath?: string;
    lastUserMessageAt?: number;
    pendingImageRef?: unknown;
    pendingSelection?: PendingSelection;
    silentUntil?: number;
    lastRetryText?: string;
    lastRetryRole?: UserRole;
}
export interface PersistedChatSettings {
    session: string;
    lastUserMessageAt?: number;
    presetOverride?: string;
    interimOverride?: boolean;
    workspacePath?: string;
    silentUntil?: number;
    lastRetryText?: string;
    lastRetryRole?: UserRole;
}
export type SessionSwitchOutcome = {
    ok: true;
    sessionId: string;
} | {
    ok: false;
    reason: 'busy' | 'occupied' | 'target-running' | 'not-switchable' | 'missing' | 'resume-failed';
    message: string;
};
export type ChannelScopeCleanup = () => void;
export type InstallChannelScope = (agentCtx: Context, chatId: ChatId, minimal?: boolean) => ChannelScopeCleanup;
export interface AgentEventSource {
    on(event: 'agent/created', listener: (payload: {
        agent: Agent;
        source: SessionStartSource;
    }) => void): () => void;
    on(event: 'agent/disposed', listener: (payload: {
        agent: Agent;
    }) => void): () => void;
    on(event: 'agent/status', listener: (payload: {
        agent: Agent;
        status: AgentStatus;
    }) => void): () => void;
}
export interface SessionReadHandleLike {
    readonly header: {
        createdAt?: number;
        agentPreset?: string;
    };
    read(): Promise<{
        events: readonly {
            type?: string;
            data?: {
                agentPreset?: string;
            };
        }[];
    }>;
    close(): Promise<void>;
}
export interface SessionPersistenceLike {
    stat(id: SessionId): Promise<object | undefined>;
    open(id: SessionId, access: 'read'): Promise<SessionReadHandleLike>;
    list?(): Promise<readonly {
        header?: {
            id?: unknown;
            createdAt?: unknown;
            cwd?: unknown;
            agentPreset?: unknown;
            origin?: unknown;
        };
        sizeBytes?: unknown;
    }[]>;
}
export interface WorkspaceLike {
    id?: string;
    title?: string;
    path?: string;
    defaultEnvironmentId?: string;
    sessionIds?: readonly string[];
    attachSession(sessionId: string): Promise<void>;
}
export interface WorkspaceRegistryLike {
    resolveByPath(path: string): Promise<WorkspaceLike | undefined>;
    create(path: string, title?: string): Promise<WorkspaceLike>;
    list?(): ReadonlyArray<WorkspaceLike>;
    archivedSessionIds?: readonly string[];
    environments?: {
        mainDirectory(id: string): string;
    };
}
export interface AgentPresetsLike {
    readonly defaultId: string;
    resolve(id?: string): Promise<{
        id: string;
    }>;
    mount(agentCtx: unknown, id?: string): Promise<{
        id: string;
    }>;
}
export type RegistryConfig = Pick<Config, 'stateDir' | 'workspacePath' | 'groupWorkspacePath' | 'agentPreset' | 'agentPresetGroup' | 'chatIdleEvictDays'>;
export interface ImageAttachmentRefLike {
    readonly attachmentId: string;
    readonly mediaType: string;
    readonly bytes: number;
    readonly width: number;
    readonly height: number;
    readonly name?: string;
}
export interface SaveImageAttachmentLike {
    readonly data: Uint8Array;
    readonly mediaType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
    readonly name?: string;
}
export interface ImageAttachmentStoreLike {
    saveImages(inputs: readonly SaveImageAttachmentLike[]): Promise<readonly ImageAttachmentRefLike[]>;
}
export interface ModelInfoResolverLike {
    resolveModelInfo(provider: string, model: string): Promise<{
        inputModalities?: readonly string[];
    }>;
}
export interface TurnImage {
    /** 要附给模型的图片路径；GIF 是分帧图。 */
    path: string;
    /** 附件没附上时放回正文的兜底标注。 */
    fallback: string;
    animated?: boolean;
    source?: 'message' | 'quote' | 'forward';
}
export interface TurnInput {
    text: string;
    /** 附件失败时用的正文版本；没有图片或两份一样时不传。 */
    fallbackText?: string;
    images?: TurnImage[];
    role: UserRole;
    userMessage?: boolean;
    fromRealUser?: boolean;
    sourceUser?: boolean;
    nickname?: string;
    senderId?: string;
    messageId?: string;
    reactionMessageId?: string;
    steerable?: boolean;
    bystander?: boolean;
    recordTail?: boolean;
}
export interface TurnDispatchResult {
    kind: 'dispatched' | 'queued' | 'steered' | 'rejected';
    reason?: string;
}
export type InteractionKind = 'question' | 'approval';
export type InteractionStatus = 'pending' | 'waiting' | 'timeout' | 'resolved' | 'cancelled';
export interface InteractionRecord {
    id: string;
    kind: InteractionKind;
    chatId: ChatId;
    callId?: string;
    status: InteractionStatus;
    createdAt: number;
    updatedAt: number;
    expiresAt: number;
    payload?: Record<string, unknown>;
    result?: unknown;
    reason?: string;
}
export interface InteractionCreateInput {
    kind: InteractionKind;
    chatId: ChatId;
    callId?: string;
    payload?: Record<string, unknown>;
    timeoutMs?: number;
    id?: string;
}
export interface InteractionWaitOptions {
    signal?: AbortSignal;
}
export type InteractionOutcome = {
    status: 'resolved';
    result: unknown;
} | {
    status: 'timeout' | 'cancelled';
    reason?: string;
};
export interface InteractionStoreLike {
    create(input: InteractionCreateInput): InteractionRecord;
    wait(id: string, options?: InteractionWaitOptions): Promise<InteractionOutcome>;
    resolve(id: string, result: unknown): boolean;
    cancel(id: string, reason?: string): boolean;
    cancelChat(chatId: ChatId, reason?: string): number;
    get(id: string): InteractionRecord | undefined;
    forChat(chatId: ChatId, kind?: InteractionKind): InteractionRecord[];
    snapshot(): InteractionRecord[];
    stop(): void;
}
export interface TurnBlock {
    start(): Promise<void>;
    dispatch(chatId: ChatId, input: TurnInput): Promise<TurnDispatchResult>;
    retry(chatId: ChatId): Promise<TurnDispatchResult | undefined>;
    isBusy(chatId: ChatId): boolean;
    activeTurnRole(chatId: ChatId): UserRole | undefined;
    onChatRemoved(chatId: ChatId): void;
    stop(chatId: ChatId): Promise<void>;
    stopAll(): Promise<void>;
    readonly interactions: InteractionStoreLike;
}
export interface InboundBlock {
    handleEvent(event: InboundEvent, opts?: {
        injected?: boolean;
        trusted?: boolean;
    }): Promise<void>;
    replayMissed(): Promise<number>;
    stop(): Promise<void>;
}
export interface OutboundSegment {
    type: string;
    data: Record<string, unknown>;
}
export type ForwardNodeInput = {
    id: string;
} | {
    name: string;
    content: string;
};
export interface SendTextOptions {
    replyTo?: string;
    bubbles?: boolean;
    queuable?: boolean;
}
export interface SendSegmentsOptions {
    replyTo?: string;
}
export interface SendTextsOptions {
    intervalMs?: number;
}
export interface WriteGateStats {
    minuteUsed: number;
    minuteLimit: number;
    dayUsed: number;
    dayLimit: number;
}
export interface SentMessageRef {
    id: string;
    at: number;
    text: string;
}
export interface OutboundBlock {
    sendText(chatId: ChatId, text: string, options?: SendTextOptions): Promise<string[]>;
    sendSegments(chatId: ChatId, segments: OutboundSegment[], options?: SendSegmentsOptions): Promise<string | undefined>;
    sendForward(chatId: ChatId, nodes: ForwardNodeInput[]): Promise<void>;
    recentSentMessages?(chatId: ChatId, limit: number): SentMessageRef[];
    forgetSentMessage?(chatId: ChatId, messageId: string): void;
    sendTexts(chatId: ChatId, texts: string[], options?: SendTextsOptions): Promise<Array<string | undefined>>;
    chainTail(chatId: ChatId): Promise<void>;
    drainPendingSends(): Promise<number>;
    pendingCount(): number;
    writeGateStats(): WriteGateStats;
    flushAudit(): Promise<void>;
    stop(): Promise<void>;
}
