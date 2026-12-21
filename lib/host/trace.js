/** host trace 落盘。 */
import { describeError } from '../shared/error.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import { RotatingJsonl } from '../shared/rotating-jsonl.js';
export const TRACE_FILE = 'qq-trace.jsonl';
export function traceRotatedFile(generation) {
    return 'qq-trace.' + generation + '.jsonl';
}
const TRACE_MAX_BYTES = 1 * 1024 * 1024;
const TRACE_KEEP_ROTATED = 4;
const TRACE_MAX_QUEUE = 1000;
const TRACE_SAME_CAUSE_WINDOW_MS = 5 * 60_000;
const TRACE_MAX_CAUSE_KEYS = 512;
export const REASON_MAX_LENGTH = 300;
const TRACE_WRITE_WARN_WINDOW_MS = 5 * 60_000;
export { TRACE_STAGES, TRACE_REASONS } from '../shared/trace-texts.js';
let traceCounter = 0;
export function newTraceId(now = Date.now()) {
    traceCounter = (traceCounter + 1) % 0xffffff;
    return 't-' + Math.floor(now / 1000).toString(36) + '-' + traceCounter.toString(36);
}
const traceStorage = new AsyncLocalStorage();
export function runWithTrace(scope, fn) {
    return scope === undefined ? fn() : traceStorage.run(scope, fn);
}
export function currentTrace() {
    return traceStorage.getStore();
}
export class TraceSink {
    enabled;
    level;
    dir;
    maxBytes;
    maxQueue;
    keepRotated;
    nowFn;
    log;
    queue = [];
    causes = new Map();
    writeChain = Promise.resolve();
    lastWriteWarnAt = 0;
    stats = { written: 0, dropped: 0, suppressed: 0, writeFailures: 0 };
    writer;
    constructor(options = {}) {
        this.enabled = options.enabled !== false;
        this.level = options.level === 'warn' ? 'warn' : 'debug';
        this.dir = options.dir ?? '';
        this.maxBytes = options.maxBytes ?? TRACE_MAX_BYTES;
        this.maxQueue = options.maxQueue ?? TRACE_MAX_QUEUE;
        this.keepRotated = Math.max(1, options.keepRotated ?? TRACE_KEEP_ROTATED);
        this.nowFn = options.now ?? Date.now;
        this.log = options.log ?? (() => undefined);
        this.writer = new RotatingJsonl({
            dir: this.dir, file: TRACE_FILE, rotated: traceRotatedFile, maxBytes: this.maxBytes, keepRotated: this.keepRotated,
            rotationFailed: '追踪文件轮转失败: ', log: this.log,
        });
    }
    now() {
        return this.nowFn();
    }
    scope(traceId, chatId, messageId) {
        return { traceId, chatId, messageId };
    }
    emit(input) {
        if (!this.enabled)
            return null;
        const ok = input.ok !== false;
        if (this.level === 'warn' && ok)
            return null;
        const event = { v: 1, ts: this.nowFn(), traceId: input.traceId, stage: input.stage, ok };
        if (input.reason !== undefined && input.reason !== '')
            event.reason = input.reason.slice(0, REASON_MAX_LENGTH);
        if (input.chatId !== undefined && input.chatId !== '')
            event.chatId = input.chatId;
        if (input.messageId !== undefined && input.messageId !== '')
            event.messageId = input.messageId;
        if (input.ms !== undefined && Number.isFinite(input.ms))
            event.ms = Math.max(0, Math.round(input.ms));
        if (input.data !== undefined)
            event.data = serializableData(input.data);
        const ref = event.data?.['ref'];
        const hasRef = typeof ref === 'string' && ref !== '';
        if (event.reason !== undefined && event.ok !== false && !hasRef && event.stage !== 'inbound') {
            const key = event.stage + '\u0000' + event.reason;
            const seen = this.causes.get(key);
            if (seen !== undefined && event.ts - seen.lastAt < TRACE_SAME_CAUSE_WINDOW_MS) {
                seen.count += 1;
                this.stats.suppressed += 1;
                return null;
            }
            if (seen === undefined) {
                while (this.causes.size >= TRACE_MAX_CAUSE_KEYS) {
                    const oldest = this.causes.keys().next().value;
                    if (oldest === undefined)
                        break;
                    this.causes.delete(oldest);
                }
            }
            this.causes.set(key, { lastAt: event.ts, count: 1 });
        }
        this.queue.push(event);
        if (this.queue.length > this.maxQueue) {
            this.queue.shift();
            this.stats.dropped += 1;
        }
        void this.flush();
        return event;
    }
    flush() {
        const run = this.writeChain.then(() => this.drain());
        this.writeChain = run.catch(() => undefined);
        return run;
    }
    async drain() {
        while (this.queue.length > 0) {
            const events = this.queue.splice(0, this.queue.length);
            const text = events.map(event => jsonlSafe(event) + '\n').join('');
            try {
                if (this.dir === '') {
                    this.stats.written += events.length;
                    continue;
                }
                await this.writer.append(text);
                this.stats.written += events.length;
            }
            catch (error) {
                this.stats.writeFailures += events.length;
                const now = this.nowFn();
                if (now - this.lastWriteWarnAt >= TRACE_WRITE_WARN_WINDOW_MS) {
                    this.lastWriteWarnAt = now;
                    this.log('warn', '追踪事件写盘失败（5 分钟内不再重复告警）: ' + describeError(error));
                }
            }
        }
    }
    getStats() {
        return { ...this.stats, rotated: this.writer.rotations };
    }
}
function jsonlSafe(event) {
    try {
        return JSON.stringify(event);
    }
    catch {
        return JSON.stringify({ v: 1, ts: event.ts, traceId: event.traceId, stage: event.stage, ok: false, reason: '追踪事件不可序列化' });
    }
}
function serializableData(data) {
    try {
        JSON.stringify(data);
        return data;
    }
    catch {
        let keys = [];
        try {
            keys = Object.keys(data ?? {}).slice(0, 10);
        }
        catch {
            keys = [];
        }
        return { unserializable: true, type: typeof data, keys };
    }
}
