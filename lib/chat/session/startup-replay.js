/**
 * 启动补消息 + chat-seen 水位。水位按入站事件的 event.time（秒→毫秒）记，不按收到时间；
 * 回补与正常入站共用 noteSeen（回补到的每条同样推进水位，防重复回补）。
 */
import { join } from 'node:path';
import { atomicWriteJson, DebouncedTask, readJsonFile, SerialQueue } from '../../shared/store.js';
import { normalizeEvent } from '../../onebot/normalize.js';
import { parseTarget } from '../../onebot/types.js';
export const CHAT_SEEN_FILE = 'chat-seen.json';
export const REPLAY_LOOKBACK_MS = 30_000;
export const REPLAY_MIN_AGE_MS = 500;
export const REPLAY_MAX_MESSAGES = 20;
export const SEEN_SAVE_DEBOUNCE_MS = 1_000;
export const SEEN_MAX_CHATS = 50;
/** 每 chat 最近一次见到的消息时间（event.time），回看窗口 30s、最多 50 个 chat；防抖落盘。 */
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
    get path() {
        return this.stateDir === '' ? '' : join(this.stateDir, CHAT_SEEN_FILE);
    }
    /** 读盘（过期/非法条目丢掉）；可重复调用（共享同一次读盘），与 load 前的 note 按较大值合并。 */
    load(now = this.now()) {
        this.loading ??= (async () => {
            const file = this.path;
            const result = file === '' ? { ok: false, reason: 'missing' } : await readJsonFile(file);
            if (result.ok && result.value !== null && typeof result.value === 'object' && !Array.isArray(result.value)) {
                for (const [chatId, at] of Object.entries(result.value)) {
                    if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0 || now - at > REPLAY_LOOKBACK_MS)
                        continue;
                    if ((this.map.get(chatId) ?? -Infinity) < at)
                        this.map.set(chatId, at);
                }
            }
            this.loaded = true;
        })();
        return this.loading;
    }
    /** 推进水位；只前进不后退（乱序/重放不会把水位拉回去）。 */
    note(chatId, at = this.now()) {
        if (!Number.isFinite(at) || at <= 0)
            return;
        if ((this.map.get(chatId) ?? -Infinity) >= at)
            return;
        this.map.set(chatId, at);
        this.prune(at);
        this.dirty = true;
        this.saver.schedule();
    }
    entries() { return [...this.map.entries()].sort((a, b) => b[1] - a[1]).slice(0, SEEN_MAX_CHATS); }
    async flush() {
        if (!this.loaded || !this.dirty || this.path === '')
            return;
        this.dirty = false;
        try {
            await this.queue.run(() => atomicWriteJson(this.path, Object.fromEntries(this.map)));
        }
        catch (error) {
            this.dirty = true;
            this.log('warn', 'chat-seen 落盘失败: ' + String(error instanceof Error ? error.message : error));
        }
    }
    async stop() {
        this.saver.cancel();
        await this.flush();
        await this.queue.idle();
    }
    prune(now) {
        for (const [chatId, at] of this.map)
            if (now - at > REPLAY_LOOKBACK_MS)
                this.map.delete(chatId);
        if (this.map.size <= SEEN_MAX_CHATS)
            return;
        const keep = new Set(this.entries().map(([chatId]) => chatId));
        for (const chatId of [...this.map.keys()])
            if (!keep.has(chatId))
                this.map.delete(chatId);
    }
}
/** 正常入站与回补共用：按 event.time 推进水位；时间缺失/非法才退回当前时间。 */
export function noteSeen(store, event, now = Date.now()) {
    const seconds = Number(event.time);
    store.note(event.target, Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : now);
}
/** 连接恢复后对最近 30s 活跃过的会话补拉历史：只补水位之后、非自己发的消息，每会话最多 20 条。 */
export async function replayMissedMessages(options) {
    const now = options.now ?? Date.now();
    const log = options.log ?? (() => undefined);
    const perChat = Math.max(1, Math.floor(options.maxMessages ?? REPLAY_MAX_MESSAGES));
    await options.seen.load(now);
    let replayed = 0;
    for (const [chatId, lastSeenAt] of options.seen.entries()) {
        const age = now - lastSeenAt;
        if (age < REPLAY_MIN_AGE_MS || age > REPLAY_LOOKBACK_MS)
            continue;
        const parsed = parseTarget(chatId);
        const numericId = parsed === undefined ? NaN : Number(parsed.id);
        if (parsed === undefined || !Number.isFinite(numericId) || numericId <= 0)
            continue;
        const action = parsed.kind === 'group' ? 'get_group_msg_history' : 'get_friend_msg_history';
        const params = parsed.kind === 'group' ? { group_id: numericId, count: perChat } : { user_id: numericId, count: perChat };
        let messages;
        try {
            const data = await options.call(action, params);
            messages = Array.isArray(data?.messages) ? data.messages : [];
        }
        catch (error) {
            log('debug', '回补历史失败（' + action + ' ' + chatId + '）：' + (error instanceof Error ? error.message : String(error)));
            continue;
        }
        const picked = [];
        for (const item of messages) {
            if (item === null || typeof item !== 'object')
                continue;
            const record = item;
            const raw = { ...record, post_type: 'message', message_type: parsed.kind, self_id: options.selfId };
            if (parsed.kind === 'group')
                raw.group_id = numericId;
            // 个别协议端历史条目只在 sender.user_id 带发送者，补一下再归一化
            if ((raw.user_id === undefined || raw.user_id === null) && record.sender !== null && typeof record.sender === 'object') {
                const senderId = record.sender.user_id;
                if (senderId !== undefined && senderId !== null)
                    raw.user_id = senderId;
            }
            const event = normalizeEvent(raw, options.selfId);
            if (event === undefined || event.type !== 'message' || event.target !== chatId)
                continue;
            if (event.userId === options.selfId || event.time <= 0 || event.time * 1000 <= lastSeenAt)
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
                log('debug', '回补派发失败（' + chatId + '）：' + (error instanceof Error ? error.message : String(error)));
            }
        }
    }
    if (replayed > 0)
        log('info', '启动期丢消息补救：补进 ' + replayed + ' 条');
    return replayed;
}
