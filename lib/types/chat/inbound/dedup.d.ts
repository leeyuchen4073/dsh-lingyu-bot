import type { SessionLog } from '../types.js';
export declare const DEDUP_FILE = "chat-dedup.json";
export declare const DEDUP_SAVE_DEBOUNCE_MS = 1000;
export interface DedupEntry {
    userId: string;
    time: number;
    at: number;
}
export interface DedupStoreOptions {
    stateDir: string;
    /** dedupWindowSeconds × 1000；<=0 关闭去重（不读写文件）。 */
    windowMs: number;
    maxEntries: number;
    now?: () => number;
    log?: SessionLog;
    saveDebounceMs?: number;
}
export declare class DedupStore {
    private readonly entries;
    private readonly stateDir;
    private windowMs;
    private readonly maxEntries;
    private readonly now;
    private readonly log;
    private readonly queue;
    private readonly saver;
    private loaded;
    private loading;
    private dirty;
    constructor(options: DedupStoreOptions);
    applyConfig(windowMs: number): void;
    get file(): string;
    get enabled(): boolean;
    size(): number;
    snapshot(): Record<string, DedupEntry>;
    /** 首次使用前加载：剪掉窗口过期项、按上限保留 at 最新的若干条；剪掉/跳过时把清洗结果排一次落盘。 */
    load(): Promise<void>;
    /** 命中窗口内且 userId 一致、time 一致（0 容忍）→ true；否则覆盖记录并返回 false。 */
    hit(chatId: string, messageId: string, userId: string, time: number): boolean;
    /** 原子写整表（写前剪掉已过期项）；没改动不写。 */
    save(): Promise<void>;
    /** 停止：等在途加载 → 取消失抖计时 → flush 一次 → 等在途写盘排空。 */
    stop(): Promise<void>;
}
