import { describeError } from './chat.js';
export class SessionLease {
    options;
    locks = new Map();
    waiters = new Map();
    occupiedAt = new Map();
    constructor(options) {
        this.options = options;
    }
    /** 同 chat 串行，其它 chat 不受影响。 */
    enqueue(chatId, run) {
        const prev = this.locks.get(chatId) ?? Promise.resolve();
        const next = prev.then(run, run);
        const tail = next.then(() => undefined, () => undefined);
        this.locks.set(chatId, tail);
        void tail.finally(() => { if (this.locks.get(chatId) === tail)
            this.locks.delete(chatId); });
        return next;
    }
    wake(sessionId) {
        const set = this.waiters.get(sessionId);
        if (set !== undefined)
            for (const done of [...set])
                done();
    }
    wakeAll() {
        for (const set of [...this.waiters.values()])
            for (const done of [...set])
                done();
    }
    /** 等 agent/created 或超时（按 sessionId 唤醒）。 */
    waitForAgentEvent(sessionId, ms) {
        if (ms <= 0)
            return Promise.resolve();
        return new Promise(resolvePromise => {
            let set = this.waiters.get(sessionId);
            if (set === undefined) {
                set = new Set();
                this.waiters.set(sessionId, set);
            }
            let settled = false;
            let timer;
            const done = () => {
                if (settled)
                    return;
                settled = true;
                if (timer !== undefined)
                    clearTimeout(timer);
                set?.delete(done);
                if (set?.size === 0)
                    this.waiters.delete(sessionId);
                resolvePromise();
            };
            set.add(done);
            timer = setTimeout(done, ms);
            timer.unref?.();
        });
    }
    reportOccupied(chatId, sessionId) {
        const now = this.options.now();
        const last = this.occupiedAt.get(chatId);
        if (last !== undefined && now - last < this.options.occupiedNoticeIntervalMs) {
            this.options.log('debug', 'occupied notice suppressed (rate-limited) for ' + chatId);
            return;
        }
        this.occupiedAt.set(chatId, now);
        this.options.log('warn', 'session for ' + chatId + ' @ ' + sessionId + ' still occupied; sending a rate-limited notice');
        try {
            const result = this.options.onOccupied?.(chatId, sessionId);
            if (result !== undefined && typeof result.then === 'function')
                void Promise.resolve(result).catch(error => this.options.log('warn', 'occupied notice failed for ' + chatId + ': ' + describeError(error)));
        }
        catch (error) {
            this.options.log('warn', 'occupied notice failed for ' + chatId + ': ' + describeError(error));
        }
    }
}
