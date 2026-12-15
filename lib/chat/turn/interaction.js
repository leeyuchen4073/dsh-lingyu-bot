import { describeError } from '../session/chat.js';
export const DEFAULT_INTERACTION_TIMEOUT_MS = 15 * 60_000;
export const INTERACTION_MAX_ENTRIES = 500;
const copy = (record) => ({ ...record, ...(record.payload !== undefined ? { payload: { ...record.payload } } : {}) });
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
    /** 登记一条待答/待审批（pending）；到时限自动转 timeout（不会无限挂着）。 */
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
    /** 等待答复：pending → waiting；已有终态直接回报；中止/超时/取消都会兑现（不悬挂）。 */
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
    /** 结算（resolved）：只在 pending/waiting 时生效；已终态返回 false（不覆盖 timeout/cancelled）。 */
    resolve(id, result) {
        const entry = this.entries.get(id);
        if (entry === undefined || this.settled(entry.record))
            return false;
        this.settle(entry, { status: 'resolved', result });
        return true;
    }
    cancel(id, reason = 'cancelled') {
        const entry = this.entries.get(id);
        if (entry === undefined || this.settled(entry.record))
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
    /** 插件停止：撤销全部未决等待并清定时器（保留记录供诊断快照）。 */
    stop() {
        for (const entry of this.entries.values()) {
            if (!this.settled(entry.record))
                this.settle(entry, { status: 'cancelled', reason: 'stopped' });
            this.clearTimer(entry);
        }
    }
    mark(entry, status) { entry.record.status = status; entry.record.updatedAt = this.now(); }
    onTimeout(id) {
        const entry = this.entries.get(id);
        if (entry === undefined || this.settled(entry.record))
            return;
        entry.timer = undefined;
        this.settle(entry, { status: 'timeout', reason: 'timeout' });
    }
    settle(entry, next) {
        this.clearTimer(entry);
        entry.record.status = next.status;
        entry.record.updatedAt = this.now();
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
        if (record.status === 'timeout')
            return { status: 'timeout', ...(record.reason !== undefined ? { reason: record.reason } : {}) };
        return { status: 'cancelled', ...(record.reason !== undefined ? { reason: record.reason } : {}) };
    }
    settled(record) { return record.status === 'resolved' || record.status === 'timeout' || record.status === 'cancelled'; }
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
