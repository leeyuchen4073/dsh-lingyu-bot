import type { ChatId, SessionLog } from './chat/index.js';
import type { Config } from './config.js';
export interface InitiativeDeps {
    config: () => Config;
    chats: () => ChatId[];
    isBusy: (chatId: ChatId) => boolean;
    isSilent?: (chatId: ChatId) => boolean;
    inject: (chatId: ChatId, text: string) => Promise<boolean>;
    lastOutboundAt?: (chatId: ChatId) => number | undefined;
    lastOutboundText?: (chatId: ChatId) => string | undefined;
    log: SessionLog;
    now?: () => number;
    random?: () => number;
}
export interface InitiativeLogEntry {
    ts: number;
    chatId: string;
    text: string;
    nextAt: number;
}
/** 读最近 limit 条主动开口记录（文件不存在/坏行就跳过）。 */
export declare function readInitiativeLog(stateDir: string, limit?: number): InitiativeLogEntry[];
export declare class InitiativeScheduler {
    private readonly deps;
    private timer;
    private running;
    private started;
    private lastEnabled;
    private lastCooldownKey;
    private schedules;
    private readonly now;
    private readonly random;
    constructor(deps: InitiativeDeps);
    start(): void;
    /** 补/重置候选会话计划；init 从状态文件/日志恢复，sync 只补新会话，reset 全部重抽。 */
    private ensureSchedules;
    private saveSchedules;
    stop(): void;
    noteTurnSettled(chatId: ChatId): void;
    setDirective(chatId: ChatId, kind: 'next' | 'pause', delayMs: number): void;
    /** 配置热更新：开关/开口间隔范围变了就重排定时器；刚打开或范围改了时重新抽一次。 */
    applyConfig(): void;
    private cooldownBounds;
    private cooldownKey;
    private cooldownMs;
    private scheduleAfter;
    private earliestDue;
    private resetTimer;
    /** 候选 chat：跟随管理员私聊（只挑已有会话的）+ 手动 id（群聊只能从这来）。 */
    private candidates;
    private appendLog;
    private tick;
}
