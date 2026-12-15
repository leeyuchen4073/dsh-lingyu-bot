import type { ChatId, SessionLog } from '../types.js';
export declare const INTERIM_PENDING_FLUSH_MS = 400;
export declare const INTERIM_RECALL_SPACING_MS = 60;
export declare const DEFAULT_INTERIM_RECALL_MS = 90000;
export interface InterimMessage {
    id?: string;
    content?: ReadonlyArray<{
        type?: string;
        text?: string;
    }>;
}
export interface InterimConfig {
    interimRecallMs?: number;
    interimRecall?: boolean;
    promptStyle?: 'tag' | 'plain';
    /** 测试注入：400ms 兜底/撤回节奏（生产用默认值）。 */
    pendingFlushMs?: number;
    recallSpacingMs?: number;
}
export interface InterimDeps {
    /** 发送回合回复（runner 包装 outbound：hostTurnSilent/语音轮抑制在此生效；返回 message_id，空 = 未发/被抑制）。 */
    sendReply(chatId: ChatId, text: string, options?: {
        bubbles?: boolean;
        queuable?: boolean;
    }): Promise<string[]>;
    chainTail(chatId: ChatId): Promise<void>;
    effectiveInterim(chatId: ChatId): boolean;
    /** 撤回一条消息（bridge/actions 接 NapCat delete_msg 守卫）；不传 = 不做撤回（只发不撤）。 */
    recallMessage?(chatId: ChatId, messageId: string): Promise<unknown>;
    config: InterimConfig;
    log?: SessionLog;
    now?(): number;
    schedule?(fn: () => void, ms: number): unknown;
    cancel?(handle: unknown): void;
}
type InterimState = 'idle' | 'accumulating' | 'settling';
interface BufferEntry {
    id: string;
    text: string;
    sentAt: number;
}
export declare class InterimTracker {
    private readonly deps;
    private readonly states;
    constructor(deps: InterimDeps);
    private chat;
    private get now();
    private get scheduleFn();
    private get cancelFn();
    private log;
    /** turn/start：新回合重置 accumulation 状态，并清 recalled 记号（跨回合不误跳过）。 */
    onTurnStart(chatId: ChatId): void;
    /** 新用户消息到达（含排队）：旧结算作废；loop 清理由 runner 按 bystander 决定。 */
    onNewUserTurn(chatId: ChatId): void;
    /** 清掉未结算的 loop 残留（新用户消息/旁观边界；已发出的 auto-recall 定时器保留）。 */
    clearLoop(chatId: ChatId): void;
    /** 供 deferred 超时捕获：取走尚未发出的最终文本（不重复刷）。 */
    takePendingText(chatId: ChatId): string | null;
    /** 测试/诊断快照。 */
    inspect(chatId: ChatId): {
        state: InterimState;
        loopPending: string | null;
        buffer: BufferEntry[];
        recalled: string[];
        pendingFlush: boolean;
    };
    onAssistantMessage(chatId: ChatId, message: InterimMessage): void;
    onTurnEnd(chatId: ChatId): void;
    /** /stop：清该 chat 的 loop 与兜底定时器、作废旧结算（已发出的 auto-recall 定时器保留）。 */
    reset(chatId: ChatId): void;
    /** 会话移除/插件停止：清所有定时器与状态。 */
    drop(chatId: ChatId): void;
    stopAll(): void;
    private armFlush;
    private clearFlush;
    private sendInterim;
    private completeInterim;
    private revoke;
    /** 回合结束小结：文本走 outbound（bubbles:false；是否成图由出站阈值判定），成功才撤回原中间消息。 */
    private sendSummary;
    private recallLoopMessages;
    private clearTrailTimers;
    private settleLoop;
}
export {};
