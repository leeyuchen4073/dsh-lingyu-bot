import type { ChatId, SessionLog } from '../types.js';
import type { TurnTraceEvent } from './events.js';
import type { NoticeTexts } from './notices.js';
export declare const DEFERRED_REGISTRY_FILE = "deferred-delivery.jsonl";
export declare const DEFAULT_DEFERRED_TIMEOUT_MS = 600000;
export declare const DEFERRED_MAX_SEND_ATTEMPTS = 3;
export declare const DEFERRED_RETRY_BACKOFF_MS: readonly number[];
export declare const DEFERRED_MAX_ENTRIES = 200;
export declare const DEFERRED_PENDING_MAX_AGE_MS: number;
export declare const DEFERRED_PREFIX = "\uFF08\u8D85\u65F6\u8865\u53D1\uFF09\n";
export type DeferredEntryState = 'pending' | 'delivered' | 'failed' | 'uncertain' | 'cancelled';
export interface DeferredEntry {
    chatId: string;
    sessionId: string;
    traceId?: string;
    registeredAt: number;
    updatedAt: number;
    attempts: number;
    state: DeferredEntryState;
    reason?: string;
    ref?: string;
    resultText?: string;
}
export interface DeferredAssistantMessage {
    id?: string;
    content?: ReadonlyArray<{
        type?: string;
        text?: string;
    }>;
}
export interface DeferredTurnReason {
    kind?: string;
    error?: {
        message?: string;
    };
}
export interface DeferredContext {
    /** 补发/超时提示都经 runner 的 sendReply（内部走 OutboundBlock）；补发用 queuable:false，不进出站离线队列。 */
    sendReply(chatId: ChatId, text: string, options?: {
        bubbles?: boolean;
        queuable?: boolean;
    }): Promise<string[]>;
    isTurnRunning(chatId: ChatId): boolean;
    takePendingText(chatId: ChatId): string | null;
    log: SessionLog;
    trace?(chatId: ChatId, event: TurnTraceEvent): void;
    stateDir: string;
    timeoutMs: number;
    notices?: NoticeTexts;
    isStopping?(): boolean;
}
export interface DeferredOptions {
    now?(): number;
    schedule?(fn: () => void, ms: number): unknown;
    cancel?(handle: unknown): void;
    /** 测试注入：退避等待（默认 setTimeout unref）；生产不传。 */
    sleep?(ms: number): Promise<void>;
}
/** 明确失败（断连 / 网关拒绝 / 普通异常）可重试；动作超时等「可能已送达」的算不确定（不自动重试）。 */
export declare function classifySendError(error: unknown): 'retryable' | 'uncertain';
export declare function buildDeferredText(entry: DeferredEntry, reason: DeferredTurnReason | undefined): string;
export declare class DeferredDelivery {
    private readonly ctx;
    private readonly now;
    private readonly scheduleFn;
    private readonly cancelFn;
    private readonly sleepFn;
    private readonly entries;
    private readonly timers;
    private readonly delivering;
    private saveChain;
    constructor(ctx: DeferredContext, options?: DeferredOptions);
    private log;
    private trace;
    /** turn/start：按超时阈值起静默计时（已登记 pending 的会话不重置）。 */
    onTurnStart(chatId: ChatId, sessionId: string): void;
    /** 收到模型输出：pending 期间只捕获最终文字（返回 true 让 runner 不再走 interim）；否则重置静默窗口。 */
    onAssistantMessage(chatId: ChatId, sessionId: string, message: DeferredAssistantMessage): boolean;
    /** turn/end：pending 条目开始补发（返回 true = 已接管，runner 不再发错误/拦截提示）；终态/无条目返回 false。 */
    onTurnEnd(chatId: ChatId, sessionId: string, reason: DeferredTurnReason | undefined, ref?: string): boolean;
    /** /stop：只终止该聊天 pending 条目的跟踪与计时（其他 chat 不受影响）。 */
    cancelChat(chatId: ChatId): void;
    stopAll(): void;
    snapshot(): DeferredEntry[];
    private armTimer;
    private clearTimer;
    private onTimeout;
    private deliverWithRetry;
    private prune;
    private registryPath;
    /** 原子写注册表（JSONL；空表写空文件）；写失败只 warn。 */
    save(): Promise<void>;
    /** 启动恢复：坏行跳过、超龄 pending 自动终止；文件缺失 = 全新启动；恢复后落盘一次。 */
    loadPersisted(): Promise<void>;
}
