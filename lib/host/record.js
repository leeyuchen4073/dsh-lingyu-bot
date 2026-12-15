/**
 * 入站录制：每条入站事件（含被门控跳过的，附当时决策 reason）按可回放形状逐行写 qq-inbox.jsonl
 * （2MiB 轮转，保留 .1/.2）。纯旁路：写失败仅限频 warn，绝不影响回复管线；注入帧不录制。
 * 行格式 `{v,ts,kind,event,decision?}`（归一化事件；replay 仍兼容旧 `frame` 原始帧文件）。
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { appendFile, mkdir, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';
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
    dirEnsured = false;
    lastWriteWarnAt = 0;
    stats = { written: 0, writeFailures: 0, rotated: 0 };
    constructor(options) {
        this.dir = options.dir;
        this.redact = options.redact === true;
        this.maxBytes = options.maxBytes ?? INBOX_MAX_BYTES;
        this.keepRotated = Math.max(1, options.keepRotated ?? INBOX_KEEP_ROTATED);
        this.nowFn = options.now ?? Date.now;
        this.log = options.log ?? (() => undefined);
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
                if (!this.dirEnsured) {
                    await mkdir(this.dir, { recursive: true });
                    this.dirEnsured = true;
                }
                const file = join(this.dir, INBOX_FILE);
                if (await this.fileAtCap(file))
                    await this.rotate();
                await appendFile(file, JSON.stringify(line) + '\n', 'utf8');
                this.stats.written += 1;
                if (await this.fileAtCap(file))
                    await this.rotate();
            }
            catch (error) {
                this.stats.writeFailures += 1;
                const now = this.nowFn();
                if (now - this.lastWriteWarnAt >= INBOX_WRITE_WARN_WINDOW_MS) {
                    this.lastWriteWarnAt = now;
                    this.log('warn', '入站录制写盘失败（5 分钟内不再重复告警）: ' + describe(error));
                }
            }
        }).catch(() => undefined);
    }
    async fileAtCap(file) {
        try {
            return (await stat(file)).size >= this.maxBytes;
        }
        catch {
            return false;
        }
    }
    async rotate() {
        const file = join(this.dir, INBOX_FILE);
        for (let i = this.keepRotated - 1; i >= 1; i--) {
            try {
                await rename(join(this.dir, inboxRotatedFile(i)), join(this.dir, inboxRotatedFile(i + 1)));
            }
            catch {
            }
        }
        try {
            await rename(file, join(this.dir, inboxRotatedFile(1)));
            this.stats.rotated += 1;
        }
        catch (error) {
            this.log('warn', '录制文件轮转失败: ' + describe(error));
        }
    }
    flush() {
        return this.writeChain;
    }
    getStats() {
        return { ...this.stats };
    }
}
function describe(error) {
    return error instanceof Error ? error.message : String(error);
}
