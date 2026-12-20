export const INBOUND_MAX_PENDING = 50;
export const INBOUND_MERGE_WINDOW_MS = 600;
export const INBOUND_MERGE_MAX_WAIT_MS = 3000;
const defaultTimers = {
    schedule: (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; },
    cancel: handle => clearTimeout(handle),
};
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
const bypassMerge = (event) => {
    const e = event;
    return e.injected === true || e.trusted === true || e.agentInjected === true;
};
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
        this.mergeEnabled = options.mergeEnabled ?? this.mergeEnabled;
        this.mergeWindowMs = options.mergeWindowMs ?? this.mergeWindowMs;
        this.mergeMaxWaitMs = options.mergeMaxWaitMs ?? this.mergeMaxWaitMs;
    }
    push(event) {
        const chat = chatKey(event);
        if (this.stopped)
            return Promise.resolve();
        if (!this.mergeEnabled || this.mergeWindowMs <= 0 || isCommandText(event) || bypassMerge(event)) {
            return this.enqueue(chat, () => this.deliver({ ...event, messageIds: event.messageId === '' ? [] : [event.messageId] }));
        }
        if (this.full(chat))
            return Promise.resolve();
        const key = slotKey(event, this.mergeBySender);
        const now = this.now();
        let slot = this.slots.get(key);
        if (slot === undefined) {
            const { promise: done, resolve } = Promise.withResolvers();
            slot = { events: [], done, resolve, timer: undefined, firstAt: now };
            this.slots.set(key, slot);
        }
        slot.events.push(event);
        this.pending += 1;
        if (slot.timer !== undefined)
            this.timers.cancel(slot.timer);
        const wait = this.mergeMaxWaitMs > 0 ? Math.max(0, Math.min(this.mergeWindowMs, this.mergeMaxWaitMs - (now - slot.firstAt))) : Math.max(0, this.mergeWindowMs);
        slot.timer = this.timers.schedule(() => { this.flush(key); }, wait);
        return slot.done;
    }
    stop() {
        this.stopped = true;
        for (const slot of this.slots.values()) {
            if (slot.timer !== undefined)
                this.timers.cancel(slot.timer);
            this.pending = Math.max(0, this.pending - slot.events.length);
            slot.resolve();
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
        void this.enqueue(chatKey(merged), () => this.deliver(merged)).then(slot.resolve);
    }
    full(key) {
        if (this.pending < this.maxPending)
            return false;
        this.log('warn', '入站队列已满(' + this.maxPending + ')，丢弃一条: ' + key);
        return true;
    }
    enqueue(key, run) {
        if (this.full(key))
            return Promise.resolve();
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
