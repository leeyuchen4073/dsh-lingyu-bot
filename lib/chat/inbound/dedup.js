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
    load() {
        if (this.loaded)
            return Promise.resolve();
        this.loading ??= (async () => {
            try {
                if (!this.enabled || this.file === '')
                    return;
                const read = await readJsonFile(this.file);
                if (!read.ok) {
                    if (read.reason === 'invalid' || read.reason === 'io')
                        this.log('warn', 'chat-dedup ' + (read.reason === 'invalid' ? '文件损坏' : '读取失败') + '，按空表继续: ' + describeError(read.error));
                    return;
                }
                const value = read.value;
                if (!isRecord(value) || value.version !== 1 || !isRecord(value.entries)) {
                    this.log('warn', 'chat-dedup 格式不符，按空表继续');
                    return;
                }
                const now = this.now();
                const rows = Object.entries(value.entries).flatMap(([key, raw]) => {
                    if (key === '' || !isRecord(raw))
                        return [];
                    const { userId, time, at } = raw;
                    const valid = typeof userId === 'string' && typeof time === 'number' && Number.isFinite(time)
                        && typeof at === 'number' && Number.isFinite(at) && at > 0 && now - at < this.windowMs;
                    return valid ? [[key, { userId, time, at }]] : [];
                });
                rows.sort((a, b) => a[1].at - b[1].at);
                const kept = rows.slice(-this.maxEntries);
                for (const [key, entry] of kept)
                    this.entries.set(key, entry);
                if (kept.length !== Object.keys(value.entries).length) {
                    this.dirty = true;
                    this.saver.schedule();
                }
                if (kept.length > 0 || rows.length > kept.length)
                    this.log('debug', 'chat-dedup 已加载 ' + kept.length + ' 条' + (rows.length > kept.length ? '（超限剪掉 ' + (rows.length - kept.length) + ' 条）' : ''));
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
