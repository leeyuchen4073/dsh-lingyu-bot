/**
 * 入站去重表：`chatId#messageId` → { userId, time, at }，持久化到 stateDir/chat-dedup.json，
 * 让同一条消息在热重载/重启后再次投递时仍只派发一次。加载时按去重窗口剪过期、按上限保留最新；
 * 写入用原子写 + 去抖，stop 时 flush。窗口关闭（<=0）或 stateDir 为空时只做内存去重、不读写文件。
 */
import { join } from 'node:path';
import { atomicWriteJson, DebouncedTask, readJsonFile, SerialQueue } from '../../shared/store.js';
import { describeError } from '../session/chat.js';
export const DEDUP_FILE = 'chat-dedup.json';
export const DEDUP_SAVE_DEBOUNCE_MS = 1_000;
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
export class DedupStore {
    entries = new Map();
    stateDir;
    windowMs;
    maxEntries;
    now;
    log;
    queue = new SerialQueue();
    saver;
    loaded = false;
    loading;
    dirty = false;
    constructor(options) {
        this.stateDir = options.stateDir;
        this.windowMs = options.windowMs;
        this.maxEntries = Math.max(1, Math.floor(options.maxEntries));
        this.now = options.now ?? (() => Date.now());
        this.log = options.log ?? (() => undefined);
        this.saver = new DebouncedTask(options.saveDebounceMs ?? DEDUP_SAVE_DEBOUNCE_MS, () => this.save(), { unref: true });
    }
    applyConfig(windowMs) { this.windowMs = windowMs; }
    get file() { return this.stateDir === '' ? '' : join(this.stateDir, DEDUP_FILE); }
    get enabled() { return this.windowMs > 0; }
    size() { return this.entries.size; }
    snapshot() { return Object.fromEntries([...this.entries].map(([key, entry]) => [key, { ...entry }])); }
    /** 首次使用前加载：剪掉窗口过期项、按上限保留 at 最新的若干条；剪掉/跳过时把清洗结果排一次落盘。 */
    load() {
        if (this.loaded)
            return Promise.resolve();
        this.loading ??= (async () => {
            try {
                if (!this.enabled || this.file === '')
                    return;
                const read = await readJsonFile(this.file);
                if (!read.ok) {
                    if (read.reason === 'invalid')
                        this.log('warn', 'chat-dedup 文件损坏，按空表继续: ' + describeError(read.error));
                    else if (read.reason === 'io')
                        this.log('warn', 'chat-dedup 读取失败，按空表继续: ' + describeError(read.error));
                    return;
                }
                const value = read.value;
                if (!isRecord(value) || value.version !== 1 || !isRecord(value.entries)) {
                    this.log('warn', 'chat-dedup 格式不符，按空表继续');
                    return;
                }
                const now = this.now();
                const rows = [];
                for (const [key, raw] of Object.entries(value.entries)) {
                    if (key === '' || !isRecord(raw))
                        continue;
                    const { userId, time, at } = raw;
                    if (typeof userId !== 'string' || typeof time !== 'number' || !Number.isFinite(time))
                        continue;
                    if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0 || now - at >= this.windowMs)
                        continue;
                    rows.push([key, { userId, time, at }]);
                }
                rows.sort((a, b) => a[1].at - b[1].at);
                const kept = rows.length > this.maxEntries ? rows.slice(rows.length - this.maxEntries) : rows;
                for (const [key, entry] of kept)
                    this.entries.set(key, entry);
                if (kept.length !== Object.keys(value.entries).length) {
                    this.dirty = true;
                    this.saver.schedule();
                }
                if (kept.length > 0 || rows.length !== kept.length)
                    this.log('debug', 'chat-dedup 已加载 ' + kept.length + ' 条' + (rows.length !== kept.length ? '（超限剪掉 ' + (rows.length - kept.length) + ' 条）' : ''));
            }
            catch (error) {
                this.log('warn', 'chat-dedup 加载失败，按空表继续: ' + describeError(error));
            }
            finally {
                this.loaded = true;
            }
        })();
        return this.loading;
    }
    /** 命中窗口内且 userId 一致、time 一致（0 容忍）→ true；否则覆盖记录并返回 false。 */
    hit(chatId, messageId, userId, time) {
        if (!this.enabled)
            return false;
        const key = chatId + '#' + messageId;
        const now = this.now();
        const entry = this.entries.get(key);
        if (entry !== undefined && now - entry.at < this.windowMs && entry.userId === userId && (entry.time === time || entry.time === 0 || time === 0))
            return true;
        this.entries.delete(key);
        while (this.entries.size >= this.maxEntries) {
            const oldest = this.entries.keys().next().value;
            if (oldest === undefined)
                break;
            this.entries.delete(oldest);
        }
        this.entries.set(key, { userId, time, at: now });
        if (this.file !== '') {
            this.dirty = true;
            this.saver.schedule();
        }
        return false;
    }
    /** 原子写整表（写前剪掉已过期项）；没改动不写。 */
    async save() {
        if (!this.enabled || this.file === '')
            return;
        const now = this.now();
        for (const [key, entry] of this.entries)
            if (now - entry.at >= this.windowMs) {
                this.entries.delete(key);
                this.dirty = true;
            }
        await this.queue.run(async () => {
            if (!this.dirty)
                return;
            this.dirty = false;
            try {
                await atomicWriteJson(this.file, { version: 1, entries: Object.fromEntries(this.entries) });
            }
            catch (error) {
                this.dirty = true;
                this.log('warn', 'chat-dedup 落盘失败: ' + describeError(error));
            }
        });
    }
    /** 停止：等在途加载 → 取消失抖计时 → flush 一次 → 等在途写盘排空。 */
    async stop() {
        if (this.loading !== undefined) {
            try {
                await this.loading;
            }
            catch { /* load 已自行降级 */ }
        }
        this.saver.cancel();
        if (this.loaded)
            await this.save();
        await this.queue.idle();
    }
}
