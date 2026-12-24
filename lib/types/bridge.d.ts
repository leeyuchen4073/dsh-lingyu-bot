/** bridge：模块构造与跨模块事件路由（连接→inbound/turn、命令/问答/卡片→actions、trace/注入/参考号→host）；唯一装配点。 */
import type { Context } from '@deepseek-ai/cordis';
import type { ModelSelection } from '@deepseek-ai/dsh-agent';
import type { Session } from '@deepseek-ai/dsh-session';
import type { Config } from './config.js';
import { ChatHistory, ChatRegistry, ChatTails, InboundPipeline, OutboundPipeline, ReplyMidLedger, TurnRunner } from './chat/index.js';
import type { AgentEventSource, AgentHost, AgentPresetsLike, ChannelScopeCleanup, ChatId, ChatPolicy, CommandCatalogLike, InboundCommand, InboundTranscriber, OutboundTransport, RegistryTiming, SessionLog, SessionPersistenceLike, ImageAttachmentStoreLike, ModelInfoResolverLike, TurnSessionEvents, UserRole, WorkspaceRegistryLike, WriteGateStats } from './chat/index.js';
import type { ConnectionFailureStage, ConnectionStats } from './onebot/connection.js';
import type { ChatTarget, ForwardNode, InboundEvent, MessageSegment, StatusEvent } from './onebot/types.js';
import { MediaStore } from './media/index.js';
import { TraceSink } from './host/trace.js';
import { InboundRecorder } from './host/record.js';
import { InjectChannel } from './host/inject.js';
/** trace 回调事件（stage/ok/reason/data 交给 host 落盘；trace 关时只用于内部路由）。 */
export interface BridgeTraceEvent {
    stage: string;
    ok?: boolean;
    reason?: string;
    data?: Record<string, unknown>;
}
export interface SessionTitlePort {
    get(session: Session): {
        source?: {
            kind?: string;
        };
    } | undefined;
    refresh(session: Session): Promise<unknown>;
}
/** 连接窄接口（OneBotConnection 结构兼容；测试可 mock）。 */
export interface BridgeConnection {
    connected: boolean;
    selfId: string;
    onEvent: (event: InboundEvent) => void;
    onStatus: (status: StatusEvent) => void;
    onFailure?: ((stage: ConnectionFailureStage, detail: string) => string | undefined) | undefined;
    callApi(action: string, params?: Record<string, unknown>): Promise<unknown>;
    sendMessage(target: ChatTarget, segments: MessageSegment[]): Promise<string | undefined>;
    sendForward(target: ChatTarget, nodes: readonly ForwardNode[]): Promise<string | undefined>;
    stats?(): ConnectionStats;
}
/** actions 侧装配口（`createActions` 的返回结构）：index 用 bridge.services() + host 端口构造后 attach。 */
export interface BridgeActions {
    commandCatalog: CommandCatalogLike;
    onCommand(command: InboundCommand): Promise<boolean>;
    /** agent scope 贡献（qq_* 工具、ask 工具、提问/审批 waterfall）；返回摘除函数。 */
    installAgentScope(agentCtx: Context, chatId: ChatId, minimal?: boolean): ChannelScopeCleanup;
    interceptQuestionAnswer(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
    interceptApprovalAnswer(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
    relayCards(chatId: ChatId, content: readonly unknown[]): void;
    forgetChat(chatId: ChatId): void;
    /** 设置热应用：让 actions 侧刷新中继开关/回执文案（可选）；返回值告知 scope 是否需要重装。 */
    applyConfig?(config: Config): {
        scopeChanged: boolean;
    };
}
/** 诊断快照（host 的 /doctor、健康报告取数用）。 */
export interface BridgeDiagnostics {
    connection: {
        connected: boolean;
        selfId: string;
        mode: string;
        host: string;
        port: number;
        reverseRetryAttempts?: number;
        reconnectAttempts?: number;
        selfHealing?: boolean;
    };
    writeGate: WriteGateStats;
    pendingSends: number;
    chats: number;
}
/** /doctor 端口（actions 的 HostHealthPort 结构兼容）。 */
export interface BridgeHealthPort {
    report(): Promise<string>;
    exportDiagnostics(triggerRef?: string): Promise<string>;
    isFailureRef(value: string): boolean;
}
/** 交给 actions 的只读/调用服务面。 */
export interface BridgeServices {
    config: Config;
    log: SessionLog;
    policy: ChatPolicy;
    connection: BridgeConnection;
    media: MediaStore;
    transcriber: InboundTranscriber;
    registry: ChatRegistry;
    outbound: OutboundPipeline;
    turn: TurnRunner;
    inbound: InboundPipeline;
    tails: ChatTails;
    history: ChatHistory;
    call(action: string, params: Record<string, unknown>, chatId?: ChatId): Promise<unknown>;
    transport: OutboundTransport;
    replyMids: ReplyMidLedger;
    diagnostics(): BridgeDiagnostics;
    sessionPersistence?: SessionPersistenceLike;
    workspaceRegistry?: WorkspaceRegistryLike;
    agentPresets?: AgentPresetsLike;
    defaultModel?: () => ModelSelection | undefined;
}
import type { InitiativeCommand } from './shared/initiative-command.js';
export interface BridgeDeps {
    config: Config;
    log: SessionLog;
    policy: ChatPolicy;
    connection: BridgeConnection;
    media: MediaStore;
    transcriber: InboundTranscriber;
    attachments?: ImageAttachmentStoreLike;
    llm?: ModelInfoResolverLike;
    agents: AgentHost;
    agentEvents: AgentEventSource;
    sessionEvents: TurnSessionEvents;
    sessions?: {
        flush(session: Session): Promise<unknown>;
    } | undefined;
    sessionPersistence?: SessionPersistenceLike | undefined;
    agentPresets?: AgentPresetsLike | undefined;
    workspaceRegistry?: WorkspaceRegistryLike | undefined;
    defaultModel?: (() => ModelSelection | undefined) | undefined;
    sessionTitle?: SessionTitlePort | undefined;
    hostReady?: (() => Promise<void>) | undefined;
    ledger?: ReplyMidLedger | undefined;
    traceSink?: TraceSink | undefined;
    recorder?: InboundRecorder | undefined;
    /** 聊天记录落盘目录；缺省空串 = 不落盘。 */
    historyDir?: string | undefined;
    /** 映射写锁等待/重试节奏；缺省 10s/500ms。 */
    registryTiming?: RegistryTiming | undefined;
    onTurnSettled?: ((chatId: ChatId) => void) | undefined;
    onInitiativeCommand?: ((chatId: ChatId, command: InitiativeCommand) => void) | undefined;
}
export declare class ChatBridge {
    private readonly deps;
    private readonly log;
    private readonly prompts;
    private readonly tails;
    private readonly nicknames;
    private readonly history;
    private botNickname;
    private readonly registry;
    private readonly replyMids;
    private readonly transport;
    private readonly outbound;
    private readonly turn;
    private readonly inbound;
    private traceSink;
    private recorder;
    private readonly failureRefs;
    private readonly traceByChat;
    private readonly injectRoundByChat;
    private readonly scopeCleanups;
    private readonly typing;
    private readonly lastOutboundAt;
    private readonly lastOutboundText;
    private actions;
    private inject;
    private sessionOff;
    private stopping;
    private started;
    constructor(deps: BridgeDeps);
    private syncSessionTitle;
    /** 设置热应用：刷新回合/入站/尾巴/标题快照（policy 由 index 刷新；config 对象已原地更新）。 */
    applyConfig(config: Config): void;
    /** 设置热应用：替换 trace 落盘（开关/等级/目录变了就换一个实例）。 */
    setTraceSink(sink: TraceSink | undefined): void;
    /** 设置热应用：替换入站录制器。 */
    setRecorder(recorder: InboundRecorder | undefined): void;
    /** index 构造完 actions 后回填（命令、scope 贡献、问答/卡片）。 */
    attachActions(actions: BridgeActions): void;
    /** index 构造完注入通道后回填（dry-run 守卫与轮次跟踪）。 */
    attachInject(inject: InjectChannel | undefined): void;
    /** 交给 actions 构造用的服务面（只暴露公开接口与桥内调用口）。 */
    services(): BridgeServices;
    /** 经注入守卫的 OneBot 调用：写动作在注入干跑轮次被拦截；其余直连。 */
    call(action: string, params: Record<string, unknown>, chatId?: ChatId): Promise<unknown>;
    /** 命令层失败取参考号（stage=command；回合错误走 turn refForError 的 stage=agent）。 */
    refForError(chatId: ChatId, detail: string): string | undefined;
    private connectionSummary;
    /** /doctor、健康报告与诊断包取数（连接统计、写闸门、录制/注入/追踪、故障参考号）。 */
    private healthDeps;
    /** 给 actions 的 /doctor 端口：健康报告、诊断包、参考号校验。 */
    healthPort(): BridgeHealthPort;
    /** 当前有活跃回合的 QQ 会话（只看 TurnRunner 运行态；空闲会话/仅 agent 状态不算），供设置保存/重启前检查。 */
    activeTurns(): string[];
    /** 主动搭话用：有会话映射的 chat 列表（含空闲淘汰、等消息 resume 的）。 */
    chatIds(): ChatId[];
    /** 主动搭话用：该 chat 是否忙（运行中回合或 agent running，含网页发起的轮）。 */
    chatBusy(chatId: ChatId): boolean;
    /** 主动开口用：该 chat 最后一条真实 QQ 消息的时间（毫秒，持久化在 chat-sessions.json）；还没收到过返回 undefined。 */
    lastMessageAtOf(chatId: ChatId): number | undefined;
    lastOutboundAtOf(chatId: ChatId): number | undefined;
    lastOutboundTextOf(chatId: ChatId): string | undefined;
    /** 设置页「不想说话」只读项：每个有会话映射的 chat 一项（私聊在前、群聊在后），自带截止时间。 */
    silentChatList(): Array<{
        chatId: string;
        until: number;
    }>;
    /** 设置页策略标题下的 session id 徽标：私聊取管理员当前会话，群聊取最近活跃的群会话。 */
    sessionBadges(): {
        private?: {
            chatId: string;
            sessionId: string;
        };
        group?: {
            chatId: string;
            sessionId: string;
        };
    };
    injectSession(requesterChatId: ChatId, targetSessionId: string, text: string, nickname: string, userId: string, trusted?: boolean, sourceSessionId?: string): Promise<void>;
    injectInitiative(chatId: ChatId, text: string): Promise<boolean>;
    diagnostics(): BridgeDiagnostics;
    /** 启动：挂连接事件与输入状态监听 → 回复账本/标题 → 回合块（对账活 agent、订阅 session/event、恢复 deferred、预热尾巴）。 */
    start(): Promise<void>;
    private doStart;
    /** 停止：不 dispose agent（只摘渠道、存映射）；注入由 index 先停；尾部 flush trace/录制。 */
    stop(): Promise<void>;
    /** 连接事件入口（index / 注入通道共用；注入帧不录制；trace 包裹入站事件）。 */
    handleInbound(event: InboundEvent, opts?: {
        injected?: boolean;
        trusted?: boolean;
        agent?: boolean;
    }): Promise<void>;
    /** 重连/启动回补（水位与防重都在 inbound）。 */
    replayMissed(): Promise<number>;
    /** 宿主删除会话后的清理：日志已不在才清映射/绑定，并清对应 chat-tails（覆盖活绑定与 mapping-only）。 */
    handleSessionRemoved(sessionId: string): Promise<{
        cleaned: boolean;
        currentChats: ChatId[];
    }>;
    /** 模块 trace 汇聚：录制决策、转发 host、维护 dispatch→注入轮次绑定。 */
    private routeTrace;
    private handleStatus;
    private fetchBotNickname;
    /** 宿主 session/event：私聊回合开始/结束驱动输入状态（不随 trace 开关变化）。 */
    private onSessionEvent;
    private handleCommand;
    private onChatRemoved;
    private onOccupied;
    private onReaction;
    private emitTrace;
    /** 连接失败：发参考号、记最近故障、落 trace 与日志；返回裸参考号（连接层自己拼日志后缀）。 */
    private registerConnectionFailure;
    /** 回合/命令失败：带 chat 的 traceId 落 trace，记入最近故障；返回参考号。 */
    private mintMessageFailure;
    private startTyping;
    private stopTyping;
    /** agent scope：平台提示词 section + actions 贡献（工具/提问/审批/卡片）；重装前先摘旧贡献。 */
    private installChannelScope;
}
