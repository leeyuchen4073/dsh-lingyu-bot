/** 超时补发（deferred）。 */
import { readFile } from 'node:fs/promises';
import { TRACE_REASONS } from '../../shared/trace-texts.js';
import { join } from 'node:path';
import { OneBotActionError, OneBotNotConnectedError } from '../../onebot/connection.js';
import { failureRefSuffix } from '../../shared/ref.js';
import { atomicWriteText } from '../../shared/store.js';
import { isSilenceText, textOfContentBlocks } from '../outbound/text.js';
import { describeError } from '../session/chat.js';
import { defaultDeferredTimeoutNotice, resolveNoticeText } from './notices.js';
export const DEFERRED_REGISTRY_FILE = 'deferred-delivery.jsonl';
export const DEFERRED_MAX_SEND_ATTEMPTS = 3;
export const DEFERRED_RETRY_BACKOFF_MS = [2_000, 10_000];
export const DEFERRED_MAX_ENTRIES = 200;
export const DEFERRED_PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const DEFERRED_PREFIX = '（超时补发）\n';
export function classifySendError(error) {
    if (error instanceof OneBotNotConnectedError)
        return 'retryable';
    if (error instanceof OneBotActionError)
        return /timed out/i.test(error.message) ? 'uncertain' : 'retryable';
    return 'uncertain';
}
function textOnly(message) {
    try {
        return textOfContentBlocks(message.content);
    }
    catch {
        return '';
    }
}
export function buildDeferredText(entry, reason) {
    const ref = failureRefSuffix(entry.ref);
    if (reason?.kind === 'error')
        return DEFERRED_PREFIX + '任务已结束：运行出错：' + (reason.error?.message ?? '未知错误') + ref;
    const text = (entry.resultText ?? '').trim();
    if (text === '' || isSilenceText(text))
        return DEFERRED_PREFIX + '任务已完成，但没有产生文字结果。';
    return DEFERRED_PREFIX + text;
}
const STATES = ['pending', 'delivered', 'failed', 'uncertain', 'cancelled'];
function sanitizeEntry(raw) {
    if (raw === null || typeof raw !== 'object')
        return null;
    const rec = raw;
    if (typeof rec.chatId !== 'string' || rec.chatId === '' || typeof rec.sessionId !== 'string' || rec.sessionId === '')
        return null;
    if (typeof rec.state !== 'string' || !STATES.includes(rec.state))
        return null;
    const registeredAt = typeof rec.registeredAt === 'number' && Number.isFinite(rec.registeredAt) ? rec.registeredAt : 0;
    const updatedAt = typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? rec.updatedAt : registeredAt;
    const entry = {
        chatId: rec.chatId, sessionId: rec.sessionId, registeredAt, updatedAt,
        attempts: typeof rec.attempts === 'number' && Number.isFinite(rec.attempts) ? rec.attempts : 0,
        state: rec.state,
    };
    if (typeof rec.traceId === 'string' && rec.traceId !== '')
        entry.traceId = rec.traceId;
    if (typeof rec.ref === 'string' && rec.ref !== '')
        entry.ref = rec.ref;
    if (typeof rec.reason === 'string' && rec.reason !== '')
        entry.reason = rec.reason;
    if (typeof rec.resultText === 'string' && rec.resultText !== '')
        entry.resultText = rec.resultText;
    if (rec.voice === true)
        entry.voice = true;
    return entry;
}
export class DeferredDelivery {
    ctx;
    now;
    scheduleFn;
    cancelFn;
    entries = new Map();
    turnVoice = new Map();
    timers = new Map();
    delivering = new Set();
    wakers = new Map();
    saveChain = Promise.resolve();
    constructor(ctx, options = {}) {
        this.ctx = ctx;
        this.now = options.now ?? (() => Date.now());
        this.scheduleFn = options.schedule ?? ((fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; });
        this.cancelFn = options.cancel ?? (handle => clearTimeout(handle));
    }
    log(level, message) { this.ctx.log(level, message); }
    finish(entry, state, reason) {
        entry.state = state;
        entry.reason = reason;
        entry.updatedAt = this.now();
    }
    trace(chatId, event) {
        try {
            this.ctx.trace?.(chatId, event);
        }
        catch { /* trace 失败不影响补发 */ }
    }
    markTurnVoice(sessionId) { this.turnVoice.set(sessionId, true); }
    onTurnStart(chatId, sessionId) {
        this.turnVoice.set(sessionId, false);
        this.clearTimer(sessionId);
        if (this.ctx.timeoutMs <= 0)
            return;
        if (this.entries.get(sessionId)?.state === 'pending')
            return;
        this.armTimer(chatId, sessionId);
    }
    onAssistantMessage(chatId, sessionId, message) {
        const entry = this.entries.get(sessionId);
        if (entry !== undefined && entry.state === 'pending') {
            const text = textOnly(message).trim();
            if (text !== '' && !isSilenceText(text))
                entry.resultText = text;
            return true;
        }
        if (this.ctx.timeoutMs > 0 && this.timers.has(sessionId))
            this.armTimer(chatId, sessionId);
        return false;
    }
    onTurnEnd(sessionId, reason, ref) {
        this.clearTimer(sessionId);
        const entry = this.entries.get(sessionId);
        if (entry === undefined || entry.state !== 'pending')
            return false;
        if (ref !== undefined)
            entry.ref = ref;
        entry.updatedAt = this.now();
        if (this.delivering.has(entry))
            return reason === undefined || reason.kind === 'completed';
        void this.deliverWithRetry(entry, buildDeferredText(entry, reason));
        return true;
    }
    cancelChat(chatId) {
        for (const [sessionId, timer] of [...this.timers])
            if (timer.chatId === chatId)
                this.clearTimer(sessionId);
        let changed = false;
        for (const entry of this.entries.values()) {
            if (entry.chatId !== chatId || entry.state !== 'pending')
                continue;
            this.finish(entry, 'cancelled', '用户已停止该聊天的生成（/stop），补发跟踪终止');
            this.wakers.get(entry)?.();
            this.trace(chatId, { stage: 'queue', ok: true, reason: TRACE_REASONS.deferredCancelled, data: { sessionId: entry.sessionId } });
            changed = true;
        }
        if (changed) {
            this.log('info', '已终止该聊天的超时补发跟踪: ' + chatId);
            void this.save();
        }
    }
    stopAll() {
        for (const sessionId of [...this.timers.keys()])
            this.clearTimer(sessionId);
        for (const entry of [...this.delivering]) {
            this.delivering.delete(entry);
            this.wakers.get(entry)?.();
        }
    }
    snapshot() { return [...this.entries.values()].map(entry => ({ ...entry })); }
    armTimer(chatId, sessionId) {
        this.clearTimer(sessionId);
        const record = { chatId, handle: undefined, cancelled: false };
        record.handle = this.scheduleFn(() => {
            if (record.cancelled)
                return;
            this.timers.delete(sessionId);
            this.onTimeout(chatId, sessionId);
        }, this.ctx.timeoutMs);
        if (!record.cancelled)
            this.timers.set(sessionId, record);
    }
    clearTimer(sessionId) {
        const timer = this.timers.get(sessionId);
        if (timer === undefined)
            return;
        timer.cancelled = true;
        this.cancelFn(timer.handle);
        this.timers.delete(sessionId);
    }
    onTimeout(chatId, sessionId) {
        if (this.ctx.isStopping?.() === true)
            return;
        if (this.entries.get(sessionId)?.state === 'pending')
            return;
        if (!this.ctx.isTurnRunning(chatId))
            return;
        const at = this.now();
        const entry = { chatId, sessionId, registeredAt: at, updatedAt: at, attempts: 0, state: 'pending', ...(this.turnVoice.get(sessionId) === true ? { voice: true } : {}) };
        const pending = this.ctx.takePendingText(chatId);
        if (pending !== null && pending.trim() !== '')
            entry.resultText = pending;
        this.entries.set(sessionId, entry);
        this.prune();
        void this.save();
        this.log('info', '等待模型回复超时，已登记超时补发跟踪: chat=' + chatId + ' session=' + sessionId);
        this.trace(chatId, { stage: 'notice', ok: true, reason: TRACE_REASONS.deferredRegistered, data: { sessionId } });
        const seconds = Math.round(this.ctx.timeoutMs / 1000);
        const notice = resolveNoticeText(this.ctx.notices?.deferredTimeout, defaultDeferredTimeoutNotice(seconds));
        if (notice === null)
            return;
        void this.ctx.sendReply(chatId, notice, { bubbles: false, queuable: true }, entry.voice === true).catch((error) => {
            this.log('debug', '超时提醒发送失败: ' + describeError(error));
            this.trace(chatId, { stage: 'notice', ok: false, reason: TRACE_REASONS.deferredNoticeFailed + '：' + describeError(error) });
        });
    }
    async deliverWithRetry(entry, text) {
        if (entry.state !== 'pending' || this.entries.get(entry.sessionId) !== entry || this.delivering.has(entry))
            return;
        this.delivering.add(entry);
        const active = () => this.delivering.has(entry) && entry.state === 'pending' && this.entries.get(entry.sessionId) === entry;
        try {
            for (let attempt = 1; attempt <= DEFERRED_MAX_SEND_ATTEMPTS; attempt += 1) {
                if (this.ctx.isStopping?.() === true || !active())
                    return;
                entry.attempts = attempt;
                try {
                    await this.ctx.sendReply(entry.chatId, text, undefined, entry.voice === true);
                }
                catch (error) {
                    if (!active())
                        return;
                    const described = describeError(error);
                    if (classifySendError(error) === 'uncertain') {
                        this.finish(entry, 'uncertain', '发送结果不确定（' + described + '），已保留记录并停止自动重试，避免重复消息');
                        this.log('warn', '超时补发第 ' + attempt + ' 次发送结果不确定，停止自动重试: chat=' + entry.chatId + ' ' + described);
                        this.trace(entry.chatId, { stage: 'queue', ok: false, reason: TRACE_REASONS.deferredUncertain + '：' + described, data: { sessionId: entry.sessionId, attempt } });
                        void this.save();
                        return;
                    }
                    if (attempt < DEFERRED_MAX_SEND_ATTEMPTS) {
                        const backoff = DEFERRED_RETRY_BACKOFF_MS[attempt - 1] ?? 10_000;
                        this.log('debug', '超时补发第 ' + attempt + ' 次发送明确失败，' + Math.round(backoff / 1000) + 's 后重试: ' + described);
                        this.trace(entry.chatId, { stage: 'queue', ok: false, reason: TRACE_REASONS.deferredRetryable + '（第 ' + attempt + '/' + DEFERRED_MAX_SEND_ATTEMPTS + ' 次）：' + described, data: { sessionId: entry.sessionId, attempt } });
                        await this.sleep(entry, backoff);
                        if (!active())
                            return;
                        continue;
                    }
                    this.finish(entry, 'failed', '发送明确失败，已尝试 ' + DEFERRED_MAX_SEND_ATTEMPTS + ' 次（最后错误: ' + described + '）');
                    this.log('warn', '超时补发连续 ' + DEFERRED_MAX_SEND_ATTEMPTS + ' 次发送失败，停止自动重试: chat=' + entry.chatId + ' ' + described);
                    this.trace(entry.chatId, { stage: 'queue', ok: false, reason: TRACE_REASONS.deferredExhausted + '：' + described, data: { sessionId: entry.sessionId, attempt } });
                    void this.save();
                    return;
                }
                if (!active())
                    return;
                this.finish(entry, 'delivered', '超时补发已送达');
                this.log('info', '超时补发已送达: chat=' + entry.chatId + ' session=' + entry.sessionId);
                this.trace(entry.chatId, { stage: 'queue', ok: true, reason: TRACE_REASONS.deferredDelivered, data: { sessionId: entry.sessionId, attempt } });
                void this.save();
                return;
            }
        }
        finally {
            this.delivering.delete(entry);
        }
    }
    sleep(entry, ms) {
        return new Promise(resolve => {
            let handle;
            let settled = false;
            const finish = () => {
                if (settled)
                    return;
                settled = true;
                if (handle !== undefined)
                    this.cancelFn(handle);
                if (this.wakers.get(entry) === finish)
                    this.wakers.delete(entry);
                resolve();
            };
            this.wakers.set(entry, finish);
            handle = this.scheduleFn(finish, ms);
            if (settled)
                this.cancelFn(handle);
        });
    }
    prune() {
        if (this.entries.size <= DEFERRED_MAX_ENTRIES)
            return;
        const terminal = [...this.entries.values()].filter(entry => entry.state !== 'pending').sort((a, b) => a.updatedAt - b.updatedAt);
        for (const entry of terminal) {
            if (this.entries.size <= DEFERRED_MAX_ENTRIES)
                break;
            this.entries.delete(entry.sessionId);
        }
    }
    registryPath() { return join(this.ctx.stateDir, DEFERRED_REGISTRY_FILE); }
    save() {
        const run = this.saveChain.then(async () => {
            if (this.ctx.stateDir === '')
                return;
            const lines = [...this.entries.values()].map(entry => JSON.stringify(entry));
            await atomicWriteText(this.registryPath(), lines.length === 0 ? '' : lines.join('\n') + '\n');
        });
        this.saveChain = run.catch(() => undefined);
        return run.catch(error => { this.log('warn', '超时补发注册表写入失败: ' + describeError(error)); });
    }
    async loadPersisted() {
        let content;
        try {
            content = await readFile(this.registryPath(), 'utf8');
        }
        catch (error) {
            if (error?.code !== 'ENOENT')
                this.log('warn', '超时补发注册表读取失败；按空注册表继续: ' + describeError(error));
            return;
        }
        let restored = 0;
        let skipped = 0;
        let pending = 0;
        for (const line of content.split('\n')) {
            const trimmed = line.trim();
            if (trimmed === '')
                continue;
            try {
                const entry = sanitizeEntry(JSON.parse(trimmed));
                if (entry === null) {
                    skipped += 1;
                    continue;
                }
                if (entry.state === 'pending' && this.now() - entry.registeredAt > DEFERRED_PENDING_MAX_AGE_MS) {
                    this.finish(entry, 'cancelled', '补发跟踪超过 24 小时未兑现（原回合已随上次进程结束），自动终止');
                }
                if (entry.state === 'pending')
                    pending += 1;
                this.entries.set(entry.sessionId, entry);
                restored += 1;
            }
            catch {
                skipped += 1;
            }
        }
        if (skipped > 0)
            this.log('warn', '超时补发注册表有 ' + skipped + ' 行损坏，已跳过（损坏降级，不影响其余条目）');
        if (restored > 0) {
            this.log('info', '已恢复 ' + restored + ' 条超时补发跟踪（其中 ' + pending + ' 条等待兑现）');
            await this.save();
        }
    }
}
