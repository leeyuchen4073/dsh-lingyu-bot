import type { ChatId, SessionLog } from './chat/index.js';
import type { Config } from './config.js';
export interface InitiativeDeps {
    config: () => Config;
    chats: () => ChatId[];
    isBusy: (chatId: ChatId) => boolean;
    inject: (chatId: ChatId, text: string) => Promise<boolean>;
    /** 该 chat 最后一条真实 QQ 消息的时间（毫秒）；没有就 undefined。 */
    lastMessageAt?: (chatId: ChatId) => number | undefined;
    log: SessionLog;
    now?: () => number;
    random?: () => number;
}
export declare const INITIATIVE_TAG = "\u5FF5\u5934";
export declare const INITIATIVE_AUTO_WAKE = "\u8FD9\u662F\u63D2\u4EF6\u7684\u81EA\u52A8\u5524\u9192\uFF0C\u6CA1\u6709\u5177\u4F53\u7684\u4E8B\uFF1B\u4F60\u60F3\u8BF4\u4EC0\u4E48\u3001\u505A\u4EC0\u4E48\uFF0C\u81EA\u5DF1\u5B9A\u3002";
export declare const INITIATIVE_LOG_FILE = "initiative-log.jsonl";
export interface InitiativeLogEntry {
    ts: number;
    chatId: string;
    text: string;
    nextAt: number;
}
/** 读最近 limit 条主动开口记录（文件不存在/坏行就跳过）。 */
export declare function readInitiativeLog(stateDir: string, limit?: number): InitiativeLogEntry[];
export declare function formatInitiativeText(text: string, ts?: number): string;
/** 手动目标：逗号、顿号、分号、换行或空白分隔；只认 private:<QQ> / group:<群号>。 */
export declare function parseInitiativeChatIds(raw: string): ChatId[];
/** 安静时段（小时，含起不含止）；起止相同 = 不启用；跨零点单独处理。 */
export declare function inQuietHours(hour: number, start: number, end: number): boolean;
export declare class InitiativeScheduler {
    private readonly deps;
    private timer;
    private running;
    private started;
    private lastEnabled;
    private lastIntervalMinutes;
    private lastCooldownKey;
    /** 下次允许主动开口的时刻（毫秒）；每次成功搭话后在 [min,max] 里重新随机。 */
    private nextAt;
    private readonly now;
    private readonly random;
    constructor(deps: InitiativeDeps);
    start(): void;
    stop(): void;
    /** 配置热更新：开关/间隔/冷却范围变了就重排定时器；刚打开或冷却范围改了时重新抽一次。 */
    applyConfig(): void;
    private intervalMinutes;
    private cooldownBounds;
    private cooldownKey;
    private cooldownMs;
    private scheduleAfter;
    private resetTimer;
    private scheduleRetry;
    /** 候选 chat：跟随管理员私聊（只挑已有会话的）+ 手动 id（群聊只能从这来）。 */
    private candidates;
    private appendLog;
    private tick;
}
