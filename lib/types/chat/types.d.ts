/**
 * chat 块公共类型与契约（session / inbound / turn / outbound 四块；公共出口见 index.ts）。
 * 使用方：bridge 装配各件并接四块；inbound 用 ChatPolicy.admit、TurnBlock.dispatch、OutboundBlock；turn 用 ChatRegistry、
 * ChatTitles、ChatTails、OutboundBlock；actions 用 ChatPolicy.isAdmin、ChatRegistry.toolAccessForSession 与 OutboundBlock。
 */
import type { Agent, AgentStatus, SessionStartSource } from '@deepseek-ai/dsh-agent';
import type { Session, SessionId } from '@deepseek-ai/dsh-session';
import type { Context } from '@deepseek-ai/cordis';
import type { Config } from '../config.js';
import type { ChatTarget, InboundEvent } from '../onebot/types.js';
/** 会话地址别名：`private:<qq>` / `group:<群号>`（与 onebot ChatTarget 同编码）。 */
export type ChatId = ChatTarget;
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type SessionLog = (level: LogLevel, message: string) => void;
export type UserRole = 'admin' | 'member';
export type DmPolicy = 'open' | 'allowlist';
export type GroupPolicy = 'open' | 'allowlist';
export type MemberToolTier = 'none' | 'all';
/** 权限判定配置子集（Config 可直接传入）；入站与 actions 共用同一个 ChatPolicy 实例。 */
export interface ChatPolicyConfig {
    dmPolicy: DmPolicy;
    groupPolicy: GroupPolicy;
    allowFrom: readonly string[];
    groupAllowFrom: readonly string[];
    adminUsers: readonly string[];
    allowAllUsers: boolean;
    allowAllGroups: boolean;
    memberTools: MemberToolTier;
    restrictedMemberPrefix: boolean;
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
/** 当前回合工具档（actions 的 memberTools 门控）；宿主/网页会话无 QQ 绑定，按管理员档放开。 */
export interface ChatToolAccess {
    role: UserRole | undefined;
    admin: boolean;
    allTools: boolean;
    /** 受限成员档：只有基础工具；本地媒体根默认 mediaDir + 会话工作区 */
    memberTier: boolean;
}
/** 一个 chat 的会话绑定（ChatRegistry 维护；映射写锁不暴露给这里，回合忙闲只看 agent.status / TurnBlock）。 */
export interface ChatSession {
    readonly chatId: ChatId;
    readonly sessionId: SessionId;
    readonly agent: Agent;
    /** 本实例 create 出的新会话（firstMessageAsUser 只对它 claim）；resume / 接管为 false */
    readonly fresh: boolean;
    /** 渠道 scope 是否已装上；运行中活 agent 不接管、等 idle 补装 */
    scopeInstalled: boolean;
    lastActivityAt: number;
    lastNickname: string;
    /** 当前回合档位：回合层 turn/start 写入；默认 member（fail-closed） */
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
/** 每 chat 运行态设置；落盘的只有 interimOverride / goal / workspacePath / silentUntil。 */
export interface ChatSettings {
    workspacePath?: string;
    presetOverride?: string;
    interimOverride?: boolean;
    goal?: string;
    lastImagePath?: string;
    /** 最后一条真实 QQ 消息的时间（毫秒）；主动开口「刚聊过跳过」用。 */
    lastUserMessageAt?: number;
    /** 入站媒体引用（媒体模块落地前留的扩展位；不落盘） */
    pendingImageRef?: unknown;
    pendingSelection?: PendingSelection;
    silentUntil?: number;
}
/** chat-sessions.json 的对象形态；没有持久设置时仍写裸字符串。 */
export interface PersistedChatSettings {
    session: string;
    lastUserMessageAt?: number;
    interimOverride?: boolean;
    goal?: string;
    workspacePath?: string;
    silentUntil?: number;
}
export interface SwitchableSession {
    id: string;
    retiredAt: number;
}
/**
 * /session 切换结果：busy = 当前会话正在生成（可建议 /stop）；occupied = 目标被另一实例/写锁占用（稍后重试，别劝 /stop）；
 * target-running = 目标会话正在生成；not-switchable / broken = 目标不在列表 / 已损坏（仍留在列表，可 dropSwitchable 清）；
 * missing = 磁盘上已消失（已自动清出列表并退休）；resume-failed = 其它恢复失败。失败时当前会话与映射都不动。
 */
export type SessionSwitchOutcome = {
    ok: true;
    sessionId: string;
} | {
    ok: false;
    reason: 'busy' | 'occupied' | 'target-running' | 'not-switchable' | 'broken' | 'missing' | 'resume-failed';
    message: string;
};
/** 渠道 scope 摘除函数：只摘本插件装到 agent 上的 prompt / 工具 / 监听，不动 agent。 */
export type ChannelScopeCleanup = () => void;
/**
 * bridge 实现：在 agent scope 上装 QQ 渠道贡献并返回摘除函数。
 * 必须幂等（同一 agent 重装前先摘旧贡献）；运行中 agent 只会在 idle 后调用。
 */
export type InstallChannelScope = (agentCtx: Context, chatId: ChatId) => ChannelScopeCleanup;
/** bridge 把宿主 ctx.on('agent/*') 包成这个窄接口（测试可 mock）。 */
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
/** 宿主 dsh-session-title 服务最小结构面；缺失/取不到 = 跳过标题同步。 */
export interface SessionTitlePort {
    get(session: Session): {
        source?: {
            kind?: string;
        };
    } | undefined;
    refresh(session: Session): Promise<unknown>;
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
/** registry 用 stat 判日志是否还在、open 读会话记录的预设；诊断/预览也用它。 */
export interface SessionPersistenceLike {
    stat(id: SessionId): Promise<object | undefined>;
    open(id: SessionId, access: 'read'): Promise<SessionReadHandleLike>;
}
export interface WorkspaceLike {
    path: string;
    attachSession(sessionId: string): Promise<void>;
}
export interface WorkspaceRegistryLike {
    resolveByPath(path: string): Promise<WorkspaceLike | undefined>;
    create(path: string, title?: string): Promise<WorkspaceLike>;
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
/** registry 读取的配置子集（完整 Config 结构上可直接传入）。 */
export type RegistryConfig = Pick<Config, 'stateDir' | 'mediaDir' | 'workspacePath' | 'groupWorkspacePath' | 'agentPreset' | 'agentPresetGroup' | 'startupResumeEnabled' | 'forceSessionId' | 'forceSessionEnabled' | 'chatIdleEvictDays'>;
/** 回合输入：信封/前缀/引用/媒体由入站拼好，回合层不再改文本。 */
export interface TurnInput {
    text: string;
    role: UserRole;
    /** 真正的 QQ 用户消息（旁观/问候/宿主注入为 false，不参与 claim） */
    userMessage?: boolean;
    nickname?: string;
    senderId?: string;
    messageId?: string;
    voiceTurn?: boolean;
    reactionMessageId?: string;
    /** 入站判定为纯文字（媒体/引用/语音等传 false）：忙时只排队不自动插话；缺省 = userMessage!==false && !voiceTurn */
    steerable?: boolean;
    /** 旁观/回顾回合：不写 tails、不 claim、不清 interim loop（默认 false） */
    bystander?: boolean;
    /** 是否记入 tails 的用户侧（默认 true） */
    recordTail?: boolean;
    /** 是否允许 firstMessageAsUser claim（默认 true，仅真正用户消息生效） */
    claimUserSource?: boolean;
}
export interface TurnDispatchResult {
    kind: 'dispatched' | 'queued' | 'steered' | 'rejected';
    reason?: string;
}
/** 问答/审批等待状态（只有一个状态机在 turn/interaction）：pending=待答/已登记 → waiting=等待答复 → resolved=结算 / timeout / cancelled。 */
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
    /** 默认 15 分钟；到期转 timeout 并唤醒 wait */
    timeoutMs?: number;
    /** 测试/调用方指定 id；缺省自动 ix-N */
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
/** actions 用：create 登记 → wait 等答复（signal 可中止）→ resolve 结算 / cancel 撤销。 */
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
/** 回合块（TurnRunner 实现）：忙闲与当前档位只在这里判，映射锁不看它。 */
export interface TurnBlock {
    /** 启动：读 deferred 注册表、订阅 session/event（registry.start 幂等）。 */
    start(): Promise<void>;
    dispatch(chatId: ChatId, input: TurnInput): Promise<TurnDispatchResult>;
    /** 重跑上一条（/retry）：没有上一条 → undefined；忙 → rejected('busy')；空闲则按 admin 档位重派发（保留原昵称、不重复写尾巴）。 */
    retry(chatId: ChatId): Promise<TurnDispatchResult | undefined>;
    isBusy(chatId: ChatId): boolean;
    activeTurnRole(chatId: ChatId): UserRole | undefined;
    /** 会话被 /new、/session 切换、退休或外部 dispose 后清掉该 chat 的回合运行态。 */
    onChatRemoved(chatId: ChatId): void;
    /** 停止该 chat 当前生成（/stop）：agent.cancel({kind:'user'}) + 清排队/中间消息/deferred/interaction；不 dispose agent。 */
    stop(chatId: ChatId): Promise<void>;
    /** 插件停止：解除事件订阅、清定时器与运行态；不 cancel 运行中的 agent（热重载不打断，新实例接管）。 */
    stopAll(): Promise<void>;
    /** 问答/审批等待状态（actions 的 create/wait/resolve/cancel）。 */
    readonly interactions: InteractionStoreLike;
}
/** 入站块（chat/inbound 实现）：bridge 把归一化事件与重连回补交给它。 */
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
/** 合并转发节点：引用已有消息 id，或自写 `{name, content}`（截断与 uin 由传输层/onebot 负责）。 */
export type ForwardNodeInput = {
    id: string;
} | {
    name: string;
    content: string;
};
export interface SendTextOptions {
    /** 显式引用目标（真实 message_id 或 `#N`）；优先于正文开头的 [[reply:...]] 标记。 */
    replyTo?: string;
    /** false = 不分条整条发（命令回执/错误通知/短消息）；默认跟随 bubblesEnabled。 */
    bubbles?: boolean;
    /** true = 断线时进离线队列等重连补发（终稿/通知）；省略/false = 断线抛 OneBotNotConnectedError（interim 不排队）。 */
    queuable?: boolean;
}
export interface SendSegmentsOptions {
    replyTo?: string;
}
export interface SendTextsOptions {
    /** 覆盖 config.segments.intervalMs（0–3000 截断）；省略用配置；配置 0 且 bubblesEnabled 时跟气泡节奏。 */
    intervalMs?: number;
}
export interface WriteGateStats {
    minuteUsed: number;
    minuteLimit: number;
    dayUsed: number;
    dayLimit: number;
}
/** 最近成功发出的消息（撤回用）：id 是 OneBot message_id，at 为本地毫秒时间，text 是实际发出的内容摘要。 */
export interface SentMessageRef {
    id: string;
    at: number;
    text: string;
}
/** 出站块（OutboundPipeline 实现）：终稿/中间消息/通知/命令回执走 sendText，工具 raw 段/转发走 sendSegments/sendForward。 */
export interface OutboundBlock {
    sendText(chatId: ChatId, text: string, options?: SendTextOptions): Promise<string[]>;
    sendSegments(chatId: ChatId, segments: OutboundSegment[], options?: SendSegmentsOptions): Promise<string | undefined>;
    sendForward(chatId: ChatId, nodes: ForwardNodeInput[]): Promise<void>;
    /** 撤回用：该 chat 最近成功发出的消息（旧→新，最多 limit 条；可选实现）。 */
    recentSentMessages?(chatId: ChatId, limit: number): SentMessageRef[];
    /** 一条消息撤回成功后从记录里摘掉。 */
    forgetSentMessage?(chatId: ChatId, messageId: string): void;
    sendTexts(chatId: ChatId, texts: string[], options?: SendTextsOptions): Promise<Array<string | undefined>>;
    chainTail(chatId: ChatId): Promise<void>;
    drainPendingSends(): Promise<number>;
    pendingCount(): number;
    writeGateStats(): WriteGateStats;
    flushAudit(): Promise<void>;
    stop(): Promise<void>;
}
