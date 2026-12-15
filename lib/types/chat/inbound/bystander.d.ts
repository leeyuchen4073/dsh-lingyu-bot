/**
 * 群聊旁观：未通过 @ 门的群消息进每群环形缓冲；命中唤醒词/话题词/问句/持续活跃时产出一段旁听回顾，
 * 由入站投成 bystander 回合（[[不回]] 可沉默）。触发判定是“回顾信号”，唤醒词用子串匹配（与 @ 门的开头匹配不同）。
 */
import type { ChatId } from '../types.js';
export interface BystanderEntry {
    seq: string;
    time: number;
    userId: string;
    nickname: string;
    text: string;
}
export interface BystanderSettings {
    enabled: boolean;
    capacity: number;
    topics: readonly string[];
    cooldownMinutes: number;
    dailyLimit: number;
}
export declare const BYSTANDER_DEFAULTS: Omit<BystanderSettings, 'topics'> & {
    topics: string[];
};
export declare const OPPORTUNISTIC_MIN_ENTRIES = 10;
export declare const OPPORTUNISTIC_ACTIVE_WINDOW_SECONDS = 300;
export type BystanderTrigger = 'wakeName' | 'question' | 'topic' | 'opportunistic';
export declare function looksLikeQuestion(text: string): boolean;
export declare class BystanderTracker {
    private readonly buffers;
    private readonly lastDispatchAt;
    private readonly dailyCounts;
    /** 入缓冲并判触发；冷却/日上限期间只入缓冲不触发（冷却优先于触发）。 */
    feed(chatId: ChatId, entry: BystanderEntry, settings: BystanderSettings, opts: {
        wakeNames: readonly string[];
        nowMs: number;
    }): BystanderTrigger | null;
    /** 旁听回顾文本：tag 把群友原话整段包在 <msg> 内；plain 用缩进块，伪造的抬头/封套无法越界。 */
    buildReviewText(chatId: ChatId, style?: 'tag' | 'plain'): string | null;
    markDispatched(chatId: ChatId, settings: BystanderSettings, nowMs: number): void;
    bufferLength(chatId: ChatId): number;
}
