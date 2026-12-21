/** 会话映射与生命周期：chat ↔ agent、创建/恢复/切换/退休、持久化、空闲淘汰；per-chat 写锁，停插件只摘渠道不 dispose agent。 */
import type { Agent, AgentHandle, CreateAgentOptions, ModelSelection, ResumeAgentOptions } from '@deepseek-ai/dsh-agent';
import type { Session, SessionId } from '@deepseek-ai/dsh-session';
import type { AgentEventSource, AgentPresetsLike, ChatId, ChatSession, ChatSettings, ChatToolAccess, InstallChannelScope, RegistryConfig, SessionLog, SessionPersistenceLike, SessionSwitchOutcome, SwitchableSession, UserRole, WorkspaceRegistryLike } from '../types.js';
import type { ChatPolicy } from './chat.js';
export { MAPPING_FILE, RETIRED_FILE, SWITCHABLE_FILE, SWITCHABLE_CAP } from './mapping-store.js';
export declare const OCCUPIED_NOTICE_INTERVAL_MS: number;
export declare const DEFAULT_ACQUIRE_TIMEOUT_MS = 10000;
export declare const DEFAULT_ACQUIRE_INTERVAL_MS = 500;
export declare const DEFAULT_MAPPING_SAVE_DEBOUNCE_MS = 2000;
/** 占用超时提示；bridge 的 onOccupied 回调把它交给出站。 */
export declare const SESSION_OCCUPIED_NOTICE = "\u5F53\u524D\u4F1A\u8BDD\u6B63\u88AB\u53E6\u4E00\u4E2A\u5B9E\u4F8B\u5360\u7528\uFF0C\u4E3A\u907F\u514D\u4E22\u5931\u4E0A\u4E0B\u6587\u672A\u65B0\u5EFA\u4F1A\u8BDD\uFF1B\u7A0D\u540E\u4F1A\u81EA\u52A8\u91CD\u8BD5\uFF0C\u82E5\u6301\u7EED\u5360\u7528\u8BF7\u91CD\u542F DSH \u5BBF\u4E3B\u540E\u518D\u8BD5\u3002";
/** 宿主永久删除会话后的清理结果：currentChats 是清掉绑定的 chat（供调用方清尾巴等派生状态）。 */
export interface ForgetRemovedSessionResult {
    currentChats: ChatId[];
    changed: boolean;
}
/** 会话自己记录的预设：最新一条 agent-preset/selected，其次创建 header。 */
export declare function resolveRecordedPreset(inspection: {
    meta: {
        agentPreset?: string;
    };
    events: readonly {
        type?: string;
        data?: {
            agentPreset?: string;
        };
    }[];
}): string | undefined;
/** registry 碰到的宿主面（窄接口，测试可 mock；真实 AgentRegistry 结构兼容）。 */
export interface AgentHost {
    create(options: CreateAgentOptions): Promise<AgentHandle>;
    resume(options: ResumeAgentOptions): Promise<AgentHandle>;
    get?(id: SessionId): Agent | undefined;
    list?(): Agent[];
}
export interface RegistryTiming {
    acquireTimeoutMs?: number;
    acquireIntervalMs?: number;
    occupiedNoticeIntervalMs?: number;
    mappingSaveDebounceMs?: number;
}
export interface RegistryDeps {
    agents: AgentHost;
    events?: AgentEventSource;
    sessions?: {
        flush(session: Session): Promise<unknown>;
    };
    sessionPersistence?: SessionPersistenceLike;
    agentPresets?: AgentPresetsLike;
    workspaceRegistry?: WorkspaceRegistryLike;
    defaultModel?: () => ModelSelection | undefined;
    policy: ChatPolicy;
    config: RegistryConfig;
    log?: SessionLog;
    now?: () => number;
    isStopping?: () => boolean;
    timing?: RegistryTiming;
    installChannelScope: InstallChannelScope;
    onChatRemoved?: (chat: ChatSession) => void;
    /** 占用超时且过了限频窗口时调用；bridge 发 SESSION_OCCUPIED_NOTICE。 */
    onOccupied?: (chatId: ChatId, sessionId: string) => void | Promise<void>;
    isTurnBusy?: (chatId: ChatId) => boolean | undefined;
}
export declare class ChatRegistry {
    readonly chats: Map<import("../index.js").ChatTarget, ChatSession>;
    readonly bySession: Map<string, import("../index.js").ChatTarget>;
    readonly policy: ChatPolicy;
    /** 永久退休/损坏 + 软退休（可切回）的会话 id；副本在 retired-sessions.json。 */
    get retiredSessionIds(): Set<string>;
    private readonly deps;
    private readonly now;
    private readonly timing;
    private readonly mappingStore;
    private readonly chatSettings;
    /** 持久映射：活绑定、等待恢复、占用保留、空闲淘汰；设置另放 chatSettings。 */
    private get mapping();
    private get switchableByChat();
    private readonly handles;
    private readonly scopes;
    private readonly externalAccess;
    private readonly resuming;
    private readonly scopeRefreshNeeded;
    private readonly brokenSessions;
    private readonly pending;
    private readonly lease;
    private readonly queue;
    private readonly warnedCwds;
    private eventsOff;
    private stopping;
    private started;
    private subscribed;
    private pruning;
    constructor(deps: RegistryDeps);
    private log;
    private isStopping;
    /** 启动对账：读 retired/switchable/mapping → 主动用 agents.get/list 对一遍活 agent，缺的 resume 一次。幂等。 */
    start(): Promise<void>;
    private doStart;
    /** 清掉已不在磁盘（被宿主删除/归档）的退休与可切回记录；stat 失败或无持久层时保守不动。 */
    pruneMissingSessions(): Promise<void>;
    private doPruneMissingSessions;
    /** 停插件：保存映射 → 摘渠道 → 清内存绑定；不 dispose agent（新实例靠 get/list 对账接管）。 */
    stop(): Promise<void>;
    private subscribe;
    private onAgentCreated;
    private onAgentDisposed;
    private onAgentStatus;
    getSession(chatId: ChatId): ChatSession | undefined;
    chatForSession(sessionId: string): ChatId | undefined;
    /** 回合忙闲：agent 在跑，或回合层报忙；与映射写锁无关。 */
    isBusy(chatId: ChatId): boolean;
    noteActivity(chatId: ChatId): void;
    sessionAccess(sessionId: string | undefined): {
        chatId: ChatId;
        role: UserRole;
    } | undefined;
    toolAccessForSession(sessionId: string | undefined): ChatToolAccess;
    getSettings(chatId: ChatId): ChatSettings;
    silenceWindows(): Array<{
        chatId: ChatId;
        until: number;
    }>;
    /** /workspace 在 chat 未 live 时切换：映射里的旧会话按「退休 + 可切回」处理，避免下条消息 resume 回旧工作区。 */
    noteWorkspaceOverride(chatId: ChatId): void;
    sessionIdFromMapping(chatId: ChatId): Promise<string | undefined>;
    mappedChatIds(): ChatId[];
    currentSessionId(chatId: ChatId): string | undefined;
    allSwitchableSessions(): Array<{
        chatId: ChatId;
        sessionId: string;
        retiredAt: number;
    }>;
    isSessionArchived(sessionId: string): boolean;
    resumeExternalSession(chatId: ChatId, sessionId: string): Promise<Agent>;
    private attachExternal;
    private releaseExternalSession;
    private configuredPreset;
    resolvePresetId(chatId: ChatId): Promise<string | undefined>;
    private usableCwd;
    effectiveCwd(chatId?: ChatId): string;
    /** 宿主没配默认工作区时用宿主工作区里默认的那个（标题 default-workspace）或第一个；拿不到就 undefined。 */
    private hostDefaultCwd;
    private enqueueMapping;
    private pruneSwitchable;
    /** 拿一个 chat 的会话绑定（活 agent → resume 短重试 → 新建）；同 chat 并发合并，等待 per-chat 不堵其它 chat。 */
    ensureSession(chatId: ChatId, nickname?: string): Promise<ChatSession>;
    private touch;
    private acquireSession;
    private acquireMapped;
    /** 拿已有会话：活 agent 优先，查不到 resume；撞写锁等 agent/created 或短退避到预算耗尽。forSwitch 时 busy、不提示。 */
    private obtainForSession;
    private createSessionForChat;
    private createHandle;
    private obtainByResume;
    /** 收尾：等 idle（失败清孤儿）、停止时只摘渠道；fresh 决定是否恢复工作区覆盖。 */
    private finalizeObtained;
    private discardObtained;
    /** 活 agent 接管：空闲先装 scope；运行中只绑定（本回合不接管），等 agent/status=idle 再补装。 */
    private obtainLive;
    /** 设置热应用：按当前配置重装通道 scope（工具/监听/提示词）；运行中的会话等 idle 再装。 */
    refreshScopes(): void;
    private reinstallScope;
    private ensureScope;
    private commitObtained;
    private liveAgent;
    private listLiveAgents;
    private liveAgentForChat;
    private bindingIsLive;
    /** 摘掉绑定（不 dispose）：通知回合层 → 摘渠道 → 清索引。 */
    private dropBinding;
    private removeBinding;
    /** 退休当前会话（绑定优先，其次映射）：reset/switch 进可切回列表，heal 进损坏名单。 */
    private retireChat;
    private notifyRemoved;
    private detachScope;
    private disposeHandle;
    switchSession(chatId: ChatId, targetSessionId: string): Promise<SessionSwitchOutcome>;
    private switchLocked;
    /** /new：当前/映射会话退休进可切回列表，下条消息新建；持久设置保留（映射退化为设置载体）。 */
    resetChat(chatId: ChatId): Promise<void>;
    /** 会话 id 冲突（同 id 两本）：当前会话进损坏名单、绑定清掉，下次消息换新 id。 */
    healSessionCollision(chatId: ChatId): Promise<void>;
    /** 宿主永久删除会话后清理映射/绑定/可切回/退休名单（stat 确认日志已不在；保留 chat settings 与其它状态文件）。 */
    forgetRemovedSession(sessionId: string): Promise<ForgetRemovedSessionResult>;
    /** 空闲淘汰：flush → 摘渠道/释放本实例持有的 agent；映射保留，下条消息 resume 回原会话。 */
    sweepIdleChats(): Promise<void>;
    /** 热重载后对账：活 agent 直接接管，映射里查不到的 resume 一次不等锁，另认领宿主里活着但映射没对上的派生 id agent。 */
    private reconcileLiveAgents;
    private loadMapping;
    saveMapping(): Promise<void>;
    saveMappingDebounced(): void;
    private modelWiring;
    private buildSetup;
    private sessionLogState;
    private hasPersistedLog;
    private recordedPresetFor;
    private attachToWorkspace;
    private restoreWorkspaceOverride;
    private freshSessionId;
    private isBlocked;
    private retireSession;
    private unRetireSession;
    switchableSessions(chatId: ChatId): SwitchableSession[];
    brokenSessionCount(): number;
    /** 预览读取失败时摘除 stale 可切回条目（不碰绑定/映射，保留 retired 封禁）；返回是否删了。 */
    dropSwitchable(chatId: ChatId, sessionId: string): boolean;
    private recordSwitchable;
    private removeSwitchable;
}
