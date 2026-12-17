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
    private readonly states;
    private stateOf;
    feed(chatId: ChatId, entry: BystanderEntry, settings: BystanderSettings, opts: {
        wakeNames: readonly string[];
        nowMs: number;
    }): BystanderTrigger | null;
    buildReviewText(chatId: ChatId, style?: 'tag' | 'plain'): string | null;
    markDispatched(chatId: ChatId, nowMs: number): void;
    bufferLength(chatId: ChatId): number;
}
