/**
 * 会话映射与生命周期：chat ↔ DSH agent、创建/恢复/切换/退休、持久化、空闲淘汰。
 * 写锁：agents.get 优先（空闲接管/运行中只绑定待 idle 补装）；查不到才 resume，撞写锁等 agent/created
 * 或短退避（默认 10s）；超时不 retire/pin/建临时会话、映射保留并限频提示；停插件只摘渠道不 dispose；
 * 启动用 agents.get/list 对账；映射写锁 per-chat，只覆盖 create/switch/reset/heal/evict。
 */
import type { Agent, AgentHandle, CreateAgentOptions, ModelSelection, ResumeAgentOptions } from '@deepseek-ai/dsh-agent';
import type { Session, SessionId } from '@deepseek-ai/dsh-session';
import type { AgentEventSource, AgentPresetsLike, ChatId, ChatSession, ChatSettings, ChatToolAccess, InstallChannelScope, RegistryConfig, SessionLog, SessionPersistenceLike, SessionSwitchOutcome, SwitchableSession, WorkspaceRegistryLike } from '../types.js';
import type { ChatPolicy } from './chat.js';
export declare const MAPPING_FILE = "chat-sessions.json";
export declare const RETIRED_FILE = "retired-sessions.json";
export declare const SWITCHABLE_FILE = "switchable-sessions.json";
export declare const SWITCHABLE_CAP = 20;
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
export type ChatSessionErrorCode = 'occupied' | 'busy' | 'missing' | 'resume-failed' | 'create-failed' | 'stopped';
export declare class ChatSessionError extends Error {
    readonly code: ChatSessionErrorCode;
    readonly chatId: ChatId;
    readonly sessionId?: string | undefined;
    constructor(code: ChatSessionErrorCode, chatId: ChatId, sessionId?: string | undefined, cause?: unknown);
}
export declare function isWriteLockError(error: unknown): boolean;
/** 会话不存在/从未落盘；与「日志仍在磁盘但读取失败」分开（后者不能 retire）。 */
export declare function isSessionMissingError(error: unknown): boolean;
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
    retiredSessionIds: Set<string>;
    private readonly deps;
    private readonly now;
    private readonly timing;
    private readonly chatSettings;
    /** 持久映射：活绑定、等待恢复、占用保留、空闲淘汰；设置另放 chatSettings。 */
    private readonly mapping;
    private readonly handles;
    private readonly scopes;
    private readonly scopeRefreshNeeded;
    private readonly brokenSessions;
    private switchableByChat;
    private readonly locks;
    private readonly pending;
    private readonly waiters;
    private readonly occupiedAt;
    private readonly queue;
    private readonly saver;
    private readonly warnedCwds;
    private eventsOff;
    private fallbackWarned;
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
    private onAgentDisposed;
    private onAgentStatus;
    private wake;
    private wakeAllWaiters;
    /** 等 agent/created 或超时；只按 sessionId 唤醒（别的会话建 agent 不打断等待）。 */
    private waitForAgentEvent;
    getSession(chatId: ChatId): ChatSession | undefined;
    chatForSession(sessionId: string): ChatId | undefined;
    /** 回合忙闲：agent 在跑，或回合层报忙；与映射写锁无关。 */
    isBusy(chatId: ChatId): boolean;
    noteActivity(chatId: ChatId): void;
    /** actions 工具门控：有 QQ 绑定按当前回合档位；无绑定（宿主/网页会话）按管理员档放开。 */
    toolAccessForSession(sessionId: string | undefined): ChatToolAccess;
    getSettings(chatId: ChatId): ChatSettings;
    silenceWindows(): Array<{
        chatId: ChatId;
        until: number;
    }>;
    /** /workspace 在 chat 未 live 时切换：映射里的旧会话按「退休 + 可切回」处理，避免下条消息 resume 回旧工作区。 */
    noteWorkspaceOverride(chatId: ChatId): void;
    sessionIdFromMapping(chatId: ChatId): Promise<string | undefined>;
    /** 已有会话映射的 chat（含被空闲淘汰、下条消息会 resume 的）。 */
    mappedChatIds(): ChatId[];
    private configuredPreset;
    resolvePresetId(chatId: ChatId): Promise<string | undefined>;
    private usableCwd;
    effectiveCwd(chatId?: ChatId): string;
    /** per-chat 映射写锁：同 chat 的 create/resume/switch/reset/heal/evict 串行；其它 chat 不受影响。 */
    private enqueueMapping;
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
    /** 收尾：等 idle（失败清孤儿）、停止时只摘渠道；fresh 决定 firstMessageAsUser 资格。 */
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
    /**
     * 宿主永久删除会话后清理插件侧状态：先 stat 确认日志已不在（归档/普通离开日志仍在 → 不动；stat 抛错保守不动；
     * 未接持久层按已删除处理）。清理指向该会话的映射+绑定（摘渠道、通知 onChatRemoved、有 handle 则 dispose）、
     * 所有 chat 的可切回条目、retired/损坏名单；保留 chat settings 与其它状态文件；返回被清绑定的 chat 供清尾巴。
     */
    forgetRemovedSession(sessionId: string): Promise<ForgetRemovedSessionResult>;
    /** 空闲淘汰：flush → 摘渠道/释放本实例持有的 agent；映射保留，下条消息 resume 回原会话。 */
    sweepIdleChats(): Promise<void>;
    /**
     * 热重载停→起期间事件会丢：主动用 agents.get/list 对账。映射里的活 agent 直接接管；查不到的 resume 一次不等锁
     * （消息到来时 acquire 再等短预算）；另认领宿主里活着但映射没对上的派生 id agent。
     */
    private reconcileLiveAgents;
    private stateDir;
    private readState;
    private writeState;
    private loadMapping;
    /** 强制会话 id 只作用于 id 里那个 QQ 的私聊（onebot-private-<QQ>-<id>）；别处照常走自动映射。 */
    private forcedSessionFor;
    private quarantineCorruptMapping;
    private buildMappingPayload;
    saveMapping(): Promise<void>;
    saveMappingDebounced(): void;
    private loadRetired;
    private saveRetired;
    private loadSwitchable;
    private saveSwitchable;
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
    /**
     * 清理一条 stale 的 switchable 条目：/session 列表预览读取失败（会话日志缺失/损坏）时由命令层调用。
     * 只从可切回列表摘除并落盘；不碰当前绑定/映射，保留 retired 封禁（防该 id 被重新 resume/建出来）。返回是否删了。
     */
    dropSwitchable(chatId: ChatId, sessionId: string): boolean;
    private recordSwitchable;
    private removeSwitchable;
    private reportOccupied;
}
