/** 入站原始记录（qq-inbox）。 */
import { describeError } from '../shared/error.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import { RotatingJsonl } from '../shared/rotating-jsonl.js';
export const INBOX_FILE = 'qq-inbox.jsonl';
export function inboxRotatedFile(generation) {
    return 'qq-inbox.' + generation + '.jsonl';
}
export const INBOX_MAX_BYTES = 2 * 1024 * 1024;
export const INBOX_KEEP_ROTATED = 2;
export const INBOX_WRITE_WARN_WINDOW_MS = 5 * 60_000;
export function redactDigits(text) {
    return text.replace(/\d{6,}/g, match => match.slice(0, 3) + '****');
}
function redactValue(value) {
    if (typeof value === 'string')
        return redactDigits(value);
    if (Array.isArray(value))
        return value.map(redactValue);
    if (typeof value === 'object' && value !== null) {
        const out = {};
        for (const [key, item] of Object.entries(value))
            out[key] = redactValue(item);
        return out;
    }
    return value;
}
/** 深拷贝并把所有字符串里的 6 位以上数字串打码（QQ 号/群号/消息 id 等），数值型时间戳保留。 */
export function redactEvent(event) {
    return redactValue(event);
}
const recordStorage = new AsyncLocalStorage();
export function runWithRecord(session, fn) {
    return session === undefined ? fn() : recordStorage.run(session, fn);
}
export function currentRecord() {
    return recordStorage.getStore();
}
export class InboundRecorder {
    dir;
    redact;
    maxBytes;
    keepRotated;
    nowFn;
    log;
    writeChain = Promise.resolve();
    lastWriteWarnAt = 0;
    stats = { written: 0, writeFailures: 0 };
    writer;
    constructor(options) {
        this.dir = options.dir;
        this.redact = options.redact === true;
        this.maxBytes = options.maxBytes ?? INBOX_MAX_BYTES;
        this.keepRotated = Math.max(1, options.keepRotated ?? INBOX_KEEP_ROTATED);
        this.nowFn = options.now ?? Date.now;
        this.log = options.log ?? (() => undefined);
        this.writer = new RotatingJsonl({
            dir: this.dir, file: INBOX_FILE, rotated: inboxRotatedFile, maxBytes: this.maxBytes, keepRotated: this.keepRotated,
            rotationFailed: '录制文件轮转失败: ', log: this.log,
        });
    }
    begin(event) {
        const line = {
            v: 1,
            ts: this.nowFn(),
            kind: event.type,
            event: this.redact ? redactEvent(event) : event,
        };
        let decision;
        const session = {
            note: (event) => {
                decision = { stage: event.stage, ok: event.ok !== false, ...(event.reason !== undefined ? { reason: event.reason } : {}) };
            },
            end: () => {
                if (decision !== undefined)
                    line.decision = decision;
                this.write(line);
            },
        };
        return session;
    }
    write(line) {
        this.writeChain = this.writeChain.then(async () => {
            try {
                await this.writer.append(JSON.stringify(line) + '\n');
                this.stats.written += 1;
            }
            catch (error) {
                this.stats.writeFailures += 1;
                const now = this.nowFn();
                if (now - this.lastWriteWarnAt >= INBOX_WRITE_WARN_WINDOW_MS) {
                    this.lastWriteWarnAt = now;
                    this.log('warn', '入站录制写盘失败（5 分钟内不再重复告警）: ' + describeError(error));
                }
            }
        }).catch(() => undefined);
    }
    flush() {
        return this.writeChain;
    }
    getStats() {
        return { ...this.stats, rotated: this.writer.rotations };
    }
}
