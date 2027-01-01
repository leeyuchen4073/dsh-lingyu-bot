import { join } from 'node:path';
import { atomicWriteJson, DebouncedTask, readJsonFile, SerialQueue } from '../../shared/store.js';
import { normalizeEvent } from '../../onebot/normalize.js';
import { parseTarget } from '../../onebot/types.js';
import { describeError } from './chat.js';
export const CHAT_SEEN_FILE = 'chat-seen.json';
export const REPLAY_LOOKBACK_MS = 10 * 60_000;
export const REPLAY_MIN_AGE_MS = 500;
export const REPLAY_MAX_MESSAGES = 20;
export const SEEN_SAVE_DEBOUNCE_MS = 1_000;
export const SEEN_MAX_CHATS = 50;
export class SeenChatStore {
    stateDir;
    log;
    now;
    queue = new SerialQueue();
    saver;
    map = new Map();
    loading;
    loaded = false;
    dirty = false;
    constructor(options) {
        this.stateDir = options.stateDir;
        this.log = options.log ?? (() => undefined);
        this.now = options.now ?? (() => Date.now());
        this.saver = new DebouncedTask(options.saveDebounceMs ?? SEEN_SAVE_DEBOUNCE_MS, () => this.flush(), { unref: true });
    }
    get path() { return this.stateDir === '' ? '' : join(this.stateDir, CHAT_SEEN_FILE); }
    load() {
        this.loading ??= (async () => {
            const file = this.path;
            const result = file === '' ? { ok: false, reason: 'missing' } : await readJsonFile(file);
            if (result.ok && result.value !== null && typeof result.value === 'object' && !Array.isArray(result.value)) {
                for (const [chatId, at] of Object.entries(result.value)) {
                    if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0)
                        continue;
                    this.setIfNewer(chatId, at);
                }
            }
            this.prune();
            this.loaded = true;
        })();
        return this.loading;
    }
    note(chatId, at = this.now()) {
        if (!Number.isFinite(at) || at <= 0 || !this.setIfNewer(chatId, at))
            return;
        this.prune();
        this.dirty = true;
        this.saver.schedule();
    }
    entries() { return [...this.map.entries()].sort((a, b) => b[1] - a[1]).slice(0, SEEN_MAX_CHATS); }
    setIfNewer(chatId, at) { if ((this.map.get(chatId) ?? -Infinity) >= at)
        return false; this.map.set(chatId, at); return true; }
    async flush() {
        if (!this.loaded || !this.dirty || this.path === '')
            return;
        this.dirty = false;
        try {
            await this.queue.run(() => atomicWriteJson(this.path, Object.fromEntries(this.map)));
        }
        catch (error) {
            this.dirty = true;
            this.log('warn', 'chat-seen 落盘失败: ' + describeError(error));
        }
    }
    async stop() {
        this.saver.cancel();
        await this.flush();
        await this.queue.idle();
    }
    prune() {
        if (this.map.size <= SEEN_MAX_CHATS)
            return;
        const keep = new Set(this.entries().map(([chatId]) => chatId));
        for (const chatId of [...this.map.keys()])
            if (!keep.has(chatId))
                this.map.delete(chatId);
    }
}
export function noteSeen(store, event, now = Date.now()) {
    const seconds = Number(event.time);
    store.note(event.target, Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : now);
}
export async function replayMissedMessages(options) {
    const now = options.now ?? Date.now();
    const log = options.log ?? (() => undefined);
    const perChat = Math.max(1, Math.floor(options.maxMessages ?? REPLAY_MAX_MESSAGES));
    await options.seen.load();
    let replayed = 0;
    const windowStart = now - REPLAY_LOOKBACK_MS;
    for (const [chatId, lastSeenAt] of options.seen.entries()) {
        if (now - lastSeenAt < REPLAY_MIN_AGE_MS)
            continue;
        const cutoff = Math.max(lastSeenAt, windowStart);
        const parsed = parseTarget(chatId);
        if (parsed === undefined)
            continue;
        const numericId = Number(parsed.id);
        if (!Number.isFinite(numericId) || numericId <= 0)
            continue;
        const isGroup = parsed.kind === 'group';
        const action = isGroup ? 'get_group_msg_history' : 'get_friend_msg_history';
        const params = isGroup ? { group_id: numericId, count: perChat } : { user_id: numericId, count: perChat };
        let messages;
        try {
            const data = await options.call(action, params);
            messages = Array.isArray(data?.messages) ? data.messages : [];
        }
        catch (error) {
            log('debug', '回补历史失败（' + action + ' ' + chatId + '）：' + describeError(error));
            continue;
        }
        const picked = [];
        for (const item of messages) {
            if (item === null || typeof item !== 'object')
                continue;
            const record = item;
            const raw = { ...record, post_type: 'message', message_type: parsed.kind, self_id: options.selfId, ...(isGroup ? { group_id: numericId } : {}) };
            if ((raw.user_id === undefined || raw.user_id === null) && record.sender !== null && typeof record.sender === 'object') {
                const senderId = record.sender.user_id;
                if (senderId !== undefined && senderId !== null)
                    raw.user_id = senderId;
            }
            const event = normalizeEvent(raw, options.selfId);
            if (event === undefined || event.type !== 'message' || event.target !== chatId)
                continue;
            if (event.userId === options.selfId || event.time <= 0 || event.time * 1000 <= cutoff)
                continue;
            picked.push(event);
        }
        picked.sort((a, b) => a.time - b.time);
        for (const event of picked.slice(-perChat)) {
            noteSeen(options.seen, event, now);
            try {
                options.dispatch(event);
                replayed += 1;
            }
            catch (error) {
                log('debug', '回补派发失败（' + chatId + '）：' + describeError(error));
            }
        }
    }
    if (replayed > 0)
        log('info', '启动期丢消息补救：补进 ' + replayed + ' 条');
    return replayed;
}
