/**
 * 事件注入通道（仅调试）：监听 qq-inject.jsonl 的新行（归一化事件或旧 OneBot 原始帧）
 * 喂进真实入站管线（trace 标 stage=inject）；启动时已有历史行跳过。
 * dry-run=true 时注入回合触发的全部出站写操作（含异步回合终稿）被拦截计数、原文进 trace、绝不真发 QQ。
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { watch } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { toInboundEvent } from './codec.js';
import { newTraceId, TRACE_REASONS } from './trace.js';
export const INJECT_FILE = 'qq-inject.jsonl';
export const INTERCEPTED_MESSAGE_ID = -1;
export const INJECT_WARN_WINDOW_MS = 5 * 60_000;
const roundStorage = new AsyncLocalStorage();
export function runInjectRound(round, fn) {
    return roundStorage.run(round, fn);
}
export function currentInjectRound() {
    return roundStorage.getStore();
}
export function isWriteAction(action) {
    return action.startsWith('send_') || action.startsWith('set_') || action === 'delete_msg';
}
export function outboundTextOf(params) {
    const message = params.message;
    if (typeof message === 'string')
        return message.slice(0, 500);
    if (Array.isArray(message)) {
        return message
            .map(seg => {
            const s = seg;
            return s?.type === 'text' ? String(s.data?.text ?? '') : '';
        })
            .join('')
            .slice(0, 500);
    }
    return '';
}
export class InjectChannel {
    dryRun;
    opts;
    trace;
    activeRounds = new Map();
    watcher;
    consumedBytes = 0;
    lastWarnAt = 0;
    stopped = false;
    ticking = false;
    stats = { consumed: 0, skippedHistory: 0, intercepted: 0, parseErrors: 0, readFailures: 0 };
    pendingTick = false;
    constructor(options) {
        this.opts = options;
        this.dryRun = options.dryRun !== false;
        this.trace = options.trace;
    }
    get intercepting() {
        return this.dryRun;
    }
    async start() {
        await this.skipHistory();
        this.stopped = false;
        try {
            this.watcher = watch(this.opts.dir, (_eventType, filename) => {
                if (this.stopped)
                    return;
                if (filename !== null && String(filename) !== INJECT_FILE)
                    return;
                if (this.ticking) {
                    this.pendingTick = true;
                    return;
                }
                void this.tick();
            });
            this.watcher.unref?.();
            await this.tick();
        }
        catch (error) {
            this.warnOnce('注入通道监听失败: ' + (error instanceof Error ? error.message : String(error)));
        }
    }
    setTrace(trace) { this.trace = trace; }
    async stop() {
        this.stopped = true;
        this.watcher?.close();
        this.watcher = undefined;
        this.activeRounds.clear();
    }
    async skipHistory() {
        let text;
        try {
            text = await readFile(join(this.opts.dir, INJECT_FILE), 'utf8');
        }
        catch {
            return;
        }
        const complete = text.slice(0, completePrefix(text));
        const lines = complete.split('\n').map(l => l.trim()).filter(l => l !== '');
        this.consumedBytes = complete.length;
        if (lines.length === 0)
            return;
        this.stats.skippedHistory = lines.length;
        const reason = TRACE_REASONS.injectHistorySkipped + ' ' + lines.length + ' 条（只消费启动之后追加的行）';
        this.emitInjectEvent(reason, { skipped: lines.length });
        this.opts.log('info', reason);
    }
    async tick() {
        if (this.stopped || this.ticking)
            return;
        this.ticking = true;
        try {
            let text;
            try {
                text = await readFile(join(this.opts.dir, INJECT_FILE), 'utf8');
            }
            catch (error) {
                if (error.code === 'ENOENT')
                    return;
                this.stats.readFailures += 1;
                this.warnOnce('注入队列读取失败（5 分钟内不再重复告警）: ' + (error instanceof Error ? error.message : String(error)));
                return;
            }
            if (text.length < this.consumedBytes)
                this.consumedBytes = 0;
            const fresh = text.slice(this.consumedBytes);
            const nl = fresh.lastIndexOf('\n');
            if (nl === -1)
                return;
            const complete = fresh.slice(0, nl + 1);
            this.consumedBytes += complete.length;
            for (const line of complete.split('\n')) {
                const trimmed = line.trim();
                if (trimmed === '')
                    continue;
                let parsed;
                try {
                    parsed = JSON.parse(trimmed);
                }
                catch {
                    parsed = undefined;
                }
                const event = parsed === undefined ? undefined : toInboundEvent(parsed);
                if (event === undefined) {
                    this.stats.parseErrors += 1;
                    this.warnOnce('注入行解析失败，已跳过（5 分钟内不再重复告警）: ' + trimmed.slice(0, 120));
                    continue;
                }
                await this.consume(event);
            }
        }
        finally {
            this.ticking = false;
            if (this.pendingTick) {
                this.pendingTick = false;
                if (!this.stopped)
                    void this.tick();
            }
        }
    }
    async consume(event) {
        const round = { traceId: newTraceId(), intercepted: 0 };
        this.stats.consumed += 1;
        this.emitInjectEvent(TRACE_REASONS.injectConsumed, { dryRun: this.dryRun }, round.traceId);
        try {
            await runInjectRound(round, () => this.opts.handleEvent(event));
        }
        catch (error) {
            this.opts.log('warn', '注入事件处理失败: ' + (error instanceof Error ? error.message : String(error)));
        }
        if (this.dryRun && round.intercepted > 0) {
            this.emitInjectEvent(TRACE_REASONS.injectIntercepted + '（' + round.intercepted + ' 个出站调用）', { intercepted: round.intercepted }, round.traceId);
        }
    }
    /** bridge 在 dispatch trace 回调里登记：注入回合的异步出站（终稿/工具）凭 chatId 找到当前 round。 */
    noteDispatch(chatId, round) {
        if (round === undefined)
            this.activeRounds.delete(chatId);
        else
            this.activeRounds.set(chatId, round);
    }
    activeRoundFor(chatId) {
        return this.activeRounds.get(chatId);
    }
    clearChat(chatId) {
        this.activeRounds.delete(chatId);
    }
    intercept(round, action, params) {
        this.stats.intercepted += 1;
        if (round !== undefined)
            round.intercepted += 1;
        this.emitInjectEvent(TRACE_REASONS.injectIntercepted + '：' + action, { action, intercepted: true, text: outboundTextOf(params) }, round?.traceId);
        return Promise.resolve({ status: 'dry-run', retcode: 0, data: { message_id: INTERCEPTED_MESSAGE_ID } });
    }
    getStats() {
        return { ...this.stats };
    }
    emitInjectEvent(reason, data, traceId) {
        const sink = this.trace;
        if (sink === undefined || !sink.enabled)
            return;
        sink.emit({ traceId: traceId ?? newTraceId(sink.now()), stage: 'inject', ok: true, reason, data });
    }
    warnOnce(message) {
        const now = Date.now();
        if (now - this.lastWarnAt < INJECT_WARN_WINDOW_MS)
            return;
        this.lastWarnAt = now;
        this.opts.log('warn', message);
    }
}
function completePrefix(text) {
    const nl = text.lastIndexOf('\n');
    return nl === -1 ? 0 : nl + 1;
}
