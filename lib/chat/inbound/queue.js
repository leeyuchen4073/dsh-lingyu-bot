export const INBOUND_MAX_PENDING = 50;
export const INBOUND_MERGE_WINDOW_MS = 600;
export const INBOUND_MERGE_MAX_WAIT_MS = 3000;
const defaultTimers = {
    schedule: (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; },
    cancel: handle => clearTimeout(handle),
};
/** 斜杠命令不参与合并（文本段拼起来以 / 开头；@ 段不算文本）。 */
export function isCommandText(event) {
    return event.segments.filter(seg => seg.type === 'text').map(seg => seg.data.text ?? '').join('').trim().startsWith('/');
}
export function mergeInboundMessages(events) {
    const first = events[0];
    const last = events[events.length - 1];
    return {
        ...first, segments: events.flatMap(event => event.segments), messageId: last.messageId,
        messageIds: events.map(event => event.messageId).filter(id => id !== ''), time: last.time,
        nickname: last.nickname !== '' ? last.nickname : first.nickname, selfId: last.selfId !== '' ? last.selfId : first.selfId,
    };
}
const chatKey = (event) => event.target;
const slotKey = (event, bySender) => bySender && event.target.startsWith('group:') && event.userId !== '' ? event.target + '\u0000' + event.userId : event.target;
export class InboundQueue {
    log;
    deliver;
    mergeEnabled;
    mergeBySender;
    mergeWindowMs;
    mergeMaxWaitMs;
    maxPending;
    timers;
    now;
    chains = new Map();
    slots = new Map();
    pending = 0;
    stopped = false;
    constructor(options) {
        this.log = options.log;
        this.deliver = options.deliver;
        this.mergeEnabled = options.mergeEnabled === true;
        this.mergeBySender = options.mergeBySender !== false;
        this.mergeWindowMs = options.mergeWindowMs ?? INBOUND_MERGE_WINDOW_MS;
        this.mergeMaxWaitMs = options.mergeMaxWaitMs ?? INBOUND_MERGE_MAX_WAIT_MS;
        this.maxPending = options.maxPending ?? INBOUND_MAX_PENDING;
        this.timers = options.timers ?? defaultTimers;
        this.now = options.now ?? (() => Date.now());
    }
    applyConfig(options) {
        if (options.mergeEnabled !== undefined)
            this.mergeEnabled = options.mergeEnabled;
        if (options.mergeWindowMs !== undefined)
            this.mergeWindowMs = options.mergeWindowMs;
        if (options.mergeMaxWaitMs !== undefined)
            this.mergeMaxWaitMs = options.mergeMaxWaitMs;
    }
    /** 推入一条消息：命令/关闭合并时直接串行；否则进合并槽等窗口（封顶 mergeMaxWaitMs，0 不封顶）。 */
    push(event) {
        if (this.stopped)
            return Promise.resolve();
        if (this.pending >= this.maxPending) {
            this.log('warn', '入站队列已满(' + this.maxPending + ')，丢弃一条: ' + chatKey(event));
            return Promise.resolve();
        }
        if (!this.mergeEnabled || this.mergeWindowMs <= 0 || isCommandText(event)) {
            return this.enqueue(chatKey(event), () => this.deliver({ ...event, messageIds: event.messageId === '' ? [] : [event.messageId] }));
        }
        const key = slotKey(event, this.mergeBySender);
        let slot = this.slots.get(key);
        if (slot === undefined) {
            slot = { events: [], waiters: [], timer: undefined, firstAt: this.now() };
            this.slots.set(key, slot);
        }
        slot.events.push(event);
        this.pending += 1;
        const done = new Promise(resolve => { slot.waiters.push(resolve); });
        if (slot.timer !== undefined)
            this.timers.cancel(slot.timer);
        const elapsed = this.now() - slot.firstAt;
        const wait = this.mergeMaxWaitMs > 0 ? Math.max(0, Math.min(this.mergeWindowMs, this.mergeMaxWaitMs - elapsed)) : Math.max(0, this.mergeWindowMs);
        slot.timer = this.timers.schedule(() => { this.flush(key); }, wait);
        return done;
    }
    stop() {
        this.stopped = true;
        for (const slot of this.slots.values()) {
            if (slot.timer !== undefined)
                this.timers.cancel(slot.timer);
            this.pending = Math.max(0, this.pending - slot.events.length);
            for (const resolve of slot.waiters)
                resolve();
        }
        this.slots.clear();
    }
    flush(key) {
        const slot = this.slots.get(key);
        if (slot === undefined)
            return;
        this.slots.delete(key);
        if (slot.timer !== undefined)
            this.timers.cancel(slot.timer);
        this.pending = Math.max(0, this.pending - slot.events.length);
        const merged = mergeInboundMessages(slot.events);
        const waiters = slot.waiters.splice(0);
        void this.enqueue(chatKey(merged), () => this.deliver(merged)).then(() => { for (const resolve of waiters)
            resolve(); });
    }
    enqueue(key, run) {
        if (this.pending >= this.maxPending) {
            this.log('warn', '入站队列已满(' + this.maxPending + ')，丢弃一条: ' + key);
            return Promise.resolve();
        }
        this.pending += 1;
        const next = (this.chains.get(key) ?? Promise.resolve()).catch(() => undefined).then(run).catch((error) => {
            const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
            this.log('error', 'inbound handling failed: ' + detail);
        }).finally(() => {
            this.pending -= 1;
            if (this.chains.get(key) === next)
                this.chains.delete(key);
        });
        this.chains.set(key, next);
        return next;
    }
}
