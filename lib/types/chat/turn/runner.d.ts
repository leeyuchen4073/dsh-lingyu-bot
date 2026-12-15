import type { Session } from '@deepseek-ai/dsh-session';
import type { Config } from '../../config.js';
import type { ChatPolicy } from '../session/chat.js';
import type { ChatTails } from '../session/chat-tails.js';
import type { ChatRegistry } from '../session/registry.js';
import type { ChatTitles } from '../session/title.js';
import type { ChatId, OutboundBlock, SessionLog, TurnBlock, TurnDispatchResult, TurnInput, UserRole } from '../types.js';
import type { TurnSessionEvents, TurnTraceEvent } from './events.js';
import { InteractionStore } from './interaction.js';
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        'plugin:bot': {
            kind: 'plugin:bot';
        };
    }
}
type TurnConfigKeys = 'newMessagePolicy' | 'autoSteerPolicy' | 'restrictedMemberPrefix' | 'hostTurnSilent' | 'chatTailsEnabled' | 'sendErrorNotice' | 'interimMessages' | 'interimRecallMs' | 'interimRecall' | 'deferredTimeoutMs' | 'notices' | 'stateDir' | 'promptStyle';
/** 回合层读取的配置子集（完整 Config 可直接传入）；阈值/开关全来自 config。 */
export type TurnConfig = Pick<Partial<Config>, TurnConfigKeys>;
export interface TurnDeps {
    config: TurnConfig;
    registry: ChatRegistry;
    outbound: OutboundBlock;
    policy: ChatPolicy;
    sessionEvents: TurnSessionEvents;
    log: SessionLog;
    titles?: ChatTitles;
    tails?: ChatTails;
    trace?(chatId: ChatId, event: TurnTraceEvent): void;
    flushSession?(session: Session): Promise<unknown>;
    /** interim 撤回（接 guarded delete_msg；不传 = 只发不撤）。 */
    deleteMessage?(chatId: ChatId, messageId: string): Promise<unknown>;
    /** 助手消息里的宿主卡片中转（计划书/提问卡；解析在 actions/bridge，本块只留挂接点）。 */
    relayCards?(chatId: ChatId, content: readonly unknown[]): void;
    /** 回合出错取参考号（host/health 接线；不传 = 无）。 */
    refForError?(chatId: ChatId, message: string): string | undefined;
    onReaction?(chatId: ChatId, messageId: string): void;
    isStopping?(): boolean;
    now?(): number;
    schedule?(fn: () => void, ms: number): unknown;
    cancel?(handle: unknown): void;
    sleep?(ms: number): Promise<void>;
    /** 测试注入：interim 400ms 兜底与撤回节奏。 */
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
    /** 设置热应用：换新配置快照（不动运行中的回合状态）。 */
    applyConfig(config: TurnConfig): void;
    /** 启动：registry.start 幂等对账 → 订阅 session/event → tails 预热 → 恢复 deferred 注册表。 */
    start(): Promise<void>;
    /** 插件停止：退订、清定时器/等待/运行态；不 cancel 运行中的 agent（热重载不打断，新实例接管）。 */
    stopAll(): Promise<void>;
    /** 忙闲：运行中回合（turn/start→turn/end）或活 agent running（含网页发起、事件窗口内）。 */
    isBusy(chatId: ChatId): boolean;
    /** 当前回合档位（回合外 undefined，fail-closed）；turn/start 同时写入绑定上的 activeTurnRole。 */
    activeTurnRole(chatId: ChatId): UserRole | undefined;
    dispatch(chatId: ChatId, input: TurnInput): Promise<TurnDispatchResult>;
    /** /stop：取消生成并清排队/中间消息/超时补发/等待；不 dispose agent。 */
    stop(chatId: ChatId): Promise<void>;
    /** /retry：重跑上一条非旁观/非插话消息（admin 档位、保留昵称、不重复写尾巴）；忙时拒绝。 */
    retry(chatId: ChatId): Promise<TurnDispatchResult | undefined>;
    /** 会话被 /new、/session、退休或外部 dispose：清该 chat 运行态/中间消息/等待（deferred 条目按 sessionId 保留给会话本身）。 */
    onChatRemoved(chatId: ChatId): void;
    private chat;
    /** 自动插话资格：steer 模式 + 纯文字用户消息 + 非受限 + autoSteerPolicy；/steer 命令由 actions 直接调 agent.steer。 */
    private canSteer;
    private followUp;
    private userMessage;
    private prefixGoal;
    private hostTurnRole;
    private effectiveInterim;
    private onSessionEvent;
    private onTurnStart;
    private onAssistantMessage;
    private onTurnEnd;
    /** 语音轮或 hostTurnSilent 下的非 QQ 发起轮：回合回复（interim/终稿/小结）不推 QQ，返回空让 interim 走“未发送”。 */
    private sendTurnReply;
    private suppressTurnReply;
    /** 提示/回执（不走 turnReply 门禁；queuable=true 时断线可进了出站离线队列）。 */
    private notify;
    private trace;
    private log;
}
export {};
