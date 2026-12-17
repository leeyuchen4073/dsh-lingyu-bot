import { describeError } from '../session/chat.js';
export const DEFAULT_INTERACTION_TIMEOUT_MS = 15 * 60_000;
export const INTERACTION_MAX_ENTRIES = 500;
const copy = (record) => ({ ...record, ...(record.payload !== undefined ? { payload: { ...record.payload } } : {}) });
const TERMINAL = new Set(['resolved', 'timeout', 'cancelled']);
export class InteractionStore {
    log;
    now;
    defaultTimeoutMs;
    scheduleFn;
    cancelFn;
    entries = new Map();
    seq = 0;
    constructor(options = {}) {
        this.log = options.log ?? (() => undefined);
        this.now = options.now ?? (() => Date.now());
        this.defaultTimeoutMs = options.defaultTimeoutMs ?? DEFAULT_INTERACTION_TIMEOUT_MS;
        this.scheduleFn = options.schedule ?? ((fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; });
        this.cancelFn = options.cancel ?? (handle => clearTimeout(handle));
    }
    create(input) {
        if (input.id !== undefined && this.entries.has(input.id))
            throw new Error('interaction id already exists: ' + input.id);
        if (String(input.chatId).trim() === '')
            throw new Error('interaction chatId is required');
        this.prune();
        const at = this.now();
        const timeoutMs = typeof input.timeoutMs === 'number' && Number.isFinite(input.timeoutMs) && input.timeoutMs > 0 ? input.timeoutMs : this.defaultTimeoutMs;
        const id = input.id ?? 'ix-' + (++this.seq);
        const record = {
            id, kind: input.kind, chatId: input.chatId, status: 'pending', createdAt: at, updatedAt: at, expiresAt: at + timeoutMs,
            ...(input.callId !== undefined && input.callId !== '' ? { callId: input.callId } : {}),
            ...(input.payload !== undefined ? { payload: { ...input.payload } } : {}),
        };
        const entry = { record, waiters: [] };
        entry.timer = this.scheduleFn(() => { this.onTimeout(id); }, timeoutMs);
        this.entries.set(id, entry);
        return copy(record);
    }
    wait(id, options = {}) {
        const entry = this.entries.get(id);
        if (entry === undefined)
            return Promise.resolve({ status: 'cancelled', reason: 'not-found' });
        if (this.settled(entry.record))
            return Promise.resolve(this.outcomeOf(entry.record));
        if (entry.record.status === 'pending')
            this.mark(entry, 'waiting');
        const signal = options.signal;
        if (signal?.aborted === true) {
            this.cancel(id, 'aborted');
            return Promise.resolve(this.outcomeOf(entry.record));
        }
        return new Promise(resolve => {
            const waiter = { resolve };
            if (signal !== undefined) {
                const onAbort = () => { this.cancel(id, 'aborted'); };
                signal.addEventListener('abort', onAbort, { once: true });
                waiter.cleanup = () => signal.removeEventListener('abort', onAbort);
            }
            entry.waiters.push(waiter);
        });
    }
    resolve(id, result) {
        const entry = this.openEntry(id);
        if (entry === undefined)
            return false;
        this.settle(entry, { status: 'resolved', result });
        return true;
    }
    cancel(id, reason = 'cancelled') {
        const entry = this.openEntry(id);
        if (entry === undefined)
            return false;
        this.settle(entry, { status: 'cancelled', reason });
        return true;
    }
    cancelChat(chatId, reason = 'cancelled') {
        let count = 0;
        for (const entry of this.entries.values()) {
            if (entry.record.chatId !== chatId || this.settled(entry.record))
                continue;
            this.settle(entry, { status: 'cancelled', reason });
            count += 1;
        }
        if (count > 0)
            this.log('info', '已撤销 ' + chatId + ' 的 ' + count + ' 条等待中的问答/审批（' + reason + '）');
        return count;
    }
    get(id) {
        const entry = this.entries.get(id);
        return entry === undefined ? undefined : copy(entry.record);
    }
    forChat(chatId, kind) {
        return [...this.entries.values()]
            .filter(entry => entry.record.chatId === chatId && (kind === undefined || entry.record.kind === kind))
            .map(entry => copy(entry.record));
    }
    snapshot() { return [...this.entries.values()].map(entry => copy(entry.record)); }
    stop() {
        for (const entry of this.entries.values()) {
            if (!this.settled(entry.record))
                this.settle(entry, { status: 'cancelled', reason: 'stopped' });
            this.clearTimer(entry);
        }
    }
    openEntry(id) {
        const entry = this.entries.get(id);
        return entry !== undefined && !this.settled(entry.record) ? entry : undefined;
    }
    mark(entry, status) { entry.record.status = status; entry.record.updatedAt = this.now(); }
    onTimeout(id) {
        const entry = this.openEntry(id);
        if (entry === undefined)
            return;
        entry.timer = undefined;
        this.settle(entry, { status: 'timeout', reason: 'timeout' });
    }
    settle(entry, next) {
        this.clearTimer(entry);
        this.mark(entry, next.status);
        if (next.status === 'resolved')
            entry.record.result = next.result;
        else if (next.reason !== undefined)
            entry.record.reason = next.reason;
        const waiters = entry.waiters.splice(0);
        const outcome = this.outcomeOf(entry.record);
        for (const waiter of waiters) {
            try {
                waiter.cleanup?.();
            }
            catch (error) {
                this.log('debug', 'interaction abort cleanup failed: ' + describeError(error));
            }
            waiter.resolve(outcome);
        }
    }
    outcomeOf(record) {
        if (record.status === 'resolved')
            return { status: 'resolved', result: record.result };
        return { status: record.status === 'timeout' ? 'timeout' : 'cancelled', ...(record.reason !== undefined ? { reason: record.reason } : {}) };
    }
    settled(record) { return TERMINAL.has(record.status); }
    clearTimer(entry) { if (entry.timer === undefined)
        return; this.cancelFn(entry.timer); entry.timer = undefined; }
    prune() {
        if (this.entries.size < INTERACTION_MAX_ENTRIES)
            return;
        for (const [id, entry] of this.entries) {
            if (this.entries.size < INTERACTION_MAX_ENTRIES)
                break;
            if (this.settled(entry.record))
                this.entries.delete(id);
        }
    }
}
