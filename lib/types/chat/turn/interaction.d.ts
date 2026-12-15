/**
 * 问答 / 审批等待状态（turn 块唯一状态机；卡片解析、ask 工具、宿主 user-questions/approval 挂接由 actions/bridge 做）：
 * create（pending 待答）→ wait（waiting 等待答复）→ resolve（resolved 结算）/ timeout / cancel（cancelled）；/stop、会话移除、停止时 cancelChat/stop。
 */
import type { ChatId, InteractionCreateInput, InteractionKind, InteractionOutcome, InteractionRecord, InteractionStoreLike, InteractionWaitOptions, SessionLog } from '../types.js';
export declare const DEFAULT_INTERACTION_TIMEOUT_MS: number;
export declare const INTERACTION_MAX_ENTRIES = 500;
/** 测试注入定时器/时钟；默认 setTimeout(unref) / clearTimeout / Date.now。 */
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
    /** 登记一条待答/待审批（pending）；到时限自动转 timeout（不会无限挂着）。 */
    create(input: InteractionCreateInput): InteractionRecord;
    /** 等待答复：pending → waiting；已有终态直接回报；中止/超时/取消都会兑现（不悬挂）。 */
    wait(id: string, options?: InteractionWaitOptions): Promise<InteractionOutcome>;
    /** 结算（resolved）：只在 pending/waiting 时生效；已终态返回 false（不覆盖 timeout/cancelled）。 */
    resolve(id: string, result: unknown): boolean;
    cancel(id: string, reason?: string): boolean;
    cancelChat(chatId: ChatId, reason?: string): number;
    get(id: string): InteractionRecord | undefined;
    forChat(chatId: ChatId, kind?: InteractionKind): InteractionRecord[];
    snapshot(): InteractionRecord[];
    /** 插件停止：撤销全部未决等待并清定时器（保留记录供诊断快照）。 */
    stop(): void;
    private mark;
    private onTimeout;
    private settle;
    private outcomeOf;
    private settled;
    private clearTimer;
    private prune;
}
