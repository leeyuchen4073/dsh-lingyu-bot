/** 出站管线：文本/段/转发/队列/writeGate。 */
import { appendFile, mkdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { join } from 'node:path';
import { OneBotActionError, OneBotNotConnectedError } from '../../onebot/connection.js';
import { renderTextImagePages } from '../../t2i/index.js';
import { TRACE_REASONS } from '../../shared/trace-texts.js';
import { replyMidLedger } from '../reply-mid.js';
import { describeError } from '../session/chat.js';
import { splitMarkdownSegments } from './markdown.js';
import { bubbleGapMs, clampSegmentsInterval, cleanOutboundText, extractForwardBlocks, filterBlankTextSegments, isAsideOnly, isSilenceText, sanitizeAcpSegments, scanSensitive, scrubLeftoverMarkers, splitAtSegments, splitBubbles, stripBoundaryLeakage, stripMarkdown, } from './text.js';
export const DEFAULT_ACTION_RATE_PER_MINUTE = 20;
export const DEFAULT_ACTION_RATE_PER_DAY = 500;
export const ACTION_AUDIT_FILE = 'qq-actions.log';
export const PENDING_SEND_MAX = 20;
export const PENDING_SEND_TTL_MS = 5 * 60_000;
export const PENDING_RETRY_MS = 5_000;
const AUDIT_FORWARD_ID_LIST_MAX = 20;
const SENT_RECALL_KEEP = 10;
function segmentText(segments) {
    return segments.map(segment => {
        if (segment.type === 'text')
            return String(segment.data?.text ?? '');
        if (segment.type === 'image')
            return '[图片]';
        if (segment.type === 'record')
            return '[语音]';
        if (segment.type === 'video')
            return '[视频]';
        if (segment.type === 'file')
            return '[文件]';
        return '[' + String(segment.type) + ']';
    }).filter(part => part !== '').join(' ').trim();
}
function forwardText(nodes) {
    return '[合并转发]\n' + nodes.map(node => ('id' in node ? '[转发消息]' : node.content)).join('\n');
}
function forwardAuditReason(base, nodes) {
    const ids = nodes.flatMap(node => ('id' in node ? [node.id] : []));
    if (ids.length === 0)
        return base;
    const shown = ids.slice(0, AUDIT_FORWARD_ID_LIST_MAX).join(',');
    return base + '（引用已有消息 id=' + shown + (ids.length > AUDIT_FORWARD_ID_LIST_MAX ? ' 等 ' + ids.length + ' 条' : '') + '）';
}
export class OutboundPipeline {
    deps;
    now;
    renderPages;
    replyMids;
    retryDelayMs;
    chains = new Map();
    sentMessages = new Map();
    pending = new Map();
    retryTimer;
    draining;
    stopping = false;
    writeActionTimes = [];
    writeDayKey = '';
    writeDayCount = 0;
    auditChain = Promise.resolve();
    auditDirWarned = false;
    constructor(deps) {
        this.deps = deps;
        this.now = deps.now ?? (() => Date.now());
        this.renderPages = deps.renderPages ?? renderTextImagePages;
        this.replyMids = deps.replyMids ?? replyMidLedger;
        this.retryDelayMs = Math.max(1, Math.floor(deps.pendingRetryMs ?? PENDING_RETRY_MS));
    }
    get config() { return this.deps.config; }
    async sendText(chatId, text, options = {}) {
        if (!this.deps.connected()) {
            if (options.queuable === true) {
                this.queuePending(chatId, text, options);
                return [];
            }
            this.trace(chatId, { stage: 'outbound', ok: false, reason: TRACE_REASONS.outboundNotConnected });
            throw new OneBotNotConnectedError();
        }
        try {
            return await this.enqueue(chatId, () => this.deliverText(chatId, text, options));
        }
        catch (error) {
            this.deps.log('warn', 'outbound send failed for ' + chatId + ': ' + describeError(error));
            this.trace(chatId, { stage: 'outbound', ok: false, reason: TRACE_REASONS.outboundSendFailed, data: { error: describeError(error) } });
            throw error;
        }
    }
    sendSegments(chatId, segments, options = {}) {
        const text = segments.filter(s => s.type === 'text').map(s => String(s.data?.text ?? '')).join('\n');
        return this.writeAction(chatId, 'send_msg', text, () => this.sendRaw(chatId, segments, this.resolveReply(chatId, options.replyTo)));
    }
    sendForward(chatId, nodes) {
        const text = nodes.flatMap(node => ('content' in node ? [node.content] : [])).join('\n');
        return this.writeAction(chatId, 'send_forward_msg', text, async () => {
            const id = await this.deps.transport.sendForward(chatId, nodes);
            this.trackSent(chatId, id, forwardText(nodes));
        }, reason => forwardAuditReason(reason, nodes));
    }
    writeAction(chatId, action, sensitiveText, run, reasonText = reason => reason) {
        return this.enqueue(chatId, async () => {
            const reject = this.writeGateReject(chatId, action);
            if (reject !== null)
                throw new OneBotActionError(reject);
            this.auditSensitive(chatId, sensitiveText);
            try {
                const result = await run();
                this.auditWrite(chatId, action, true, reasonText('发送成功'));
                return result;
            }
            catch (error) {
                this.auditWrite(chatId, action, false, reasonText('发送失败: ' + describeError(error)));
                this.trace(chatId, { stage: 'outbound', ok: false, reason: '主动写发送失败: ' + describeError(error) });
                throw error;
            }
        });
    }
    async sendTexts(chatId, texts, options = {}) {
        const cleaned = texts.map(text => stripMarkdown(String(text))).filter(text => text.trim() !== '');
        if (cleaned.length === 0)
            return [];
        const override = options.intervalMs;
        const configured = clampSegmentsInterval(this.config.segments?.intervalMs ?? 0);
        const interval = typeof override === 'number' && Number.isFinite(override) ? clampSegmentsInterval(override) : configured;
        const autoGap = override === undefined && configured === 0 && this.config.bubblesEnabled !== false;
        const ids = [];
        for (let i = 0; i < cleaned.length; i += 1) {
            if (i > 0) {
                const ms = autoGap ? bubbleGapMs(cleaned[i], this.config) : interval;
                if (ms > 0)
                    await delay(ms);
            }
            ids.push(await this.sendSegments(chatId, [{ type: 'text', data: { text: cleaned[i] } }]));
        }
        return ids;
    }
    chainTail(chatId) { return this.chains.get(chatId) ?? Promise.resolve(); }
    async drainPendingSends() {
        if (this.stopping || this.deps.isStopping?.() === true)
            return 0;
        if (this.draining !== undefined)
            return this.draining;
        this.clearRetryTimer();
        this.draining = this.drainOnce().finally(() => { this.draining = undefined; });
        return this.draining;
    }
    pendingCount() {
        let count = 0;
        for (const queue of this.pending.values())
            count += queue.length;
        return count;
    }
    async stop() {
        this.stopping = true;
        this.clearRetryTimer();
        const inflight = [...this.chains.values()];
        if (this.draining !== undefined)
            inflight.push(this.draining);
        await Promise.all(inflight);
        await this.auditChain;
        const pending = this.pendingCount();
        if (pending > 0)
            this.deps.log('warn', '出站停止：仍有 ' + pending + ' 条离线排队回复未送达');
        this.pending.clear();
    }
    async deliverText(chatId, text, options) {
        const defense = this.config.outboundDefenseEnabled !== false;
        this.auditSensitive(chatId, text);
        let bodyText = defense ? cleanOutboundText(text, { promptStyle: this.config.promptStyle }) : text;
        let replyTo = options.replyTo;
        const replyHit = /^\s*\[\[reply:([^\]\s]+)\]\]/.exec(bodyText);
        if (replyHit !== null) {
            if (replyTo === undefined || replyTo === '')
                replyTo = replyHit[1];
            bodyText = bodyText.replace(/^\s*\[\[reply:([^\]\s]+)\]\]/, '').replace(/^\s+/, '');
        }
        const resolvedReply = this.resolveReply(chatId, replyTo);
        const { body: bodyRaw, nodes } = extractForwardBlocks(bodyText, '助手');
        const rawSilent = isSilenceText(bodyRaw) || isSilenceText(bodyText);
        const clean = stripBoundaryLeakage(defense ? scrubLeftoverMarkers(bodyRaw) : bodyRaw, { promptStyle: this.config.promptStyle });
        const plainRaw = stripMarkdown(clean);
        const silent = rawSilent || isSilenceText(clean) || isSilenceText(plainRaw);
        const ids = [];
        const quiet = (reason, message) => {
            this.deps.log('debug', message + chatId);
            this.trace(chatId, { stage: 'outbound', ok: false, reason });
            return [];
        };
        if (nodes.length === 0 && (silent || clean === ''))
            return quiet(silent ? 'silenced' : TRACE_REASONS.outboundEmptyText, silent ? '回复整段为 [[不回]]，保持安静: ' : '正文清洗后为空，未发送: ');
        if (nodes.length === 0 && this.config.asideOnlySilentEnabled !== false && isAsideOnly(clean))
            return quiet('only-aside', '正文只有旁白，未发送: ');
        if (nodes.length > 0) {
            const forwardId = await this.deps.transport.sendForward(chatId, nodes);
            this.trackSent(chatId, forwardId, forwardText(nodes));
            ids.push('forward');
        }
        if (silent)
            return ids; // 转发块 + [[不回]]：只发转发，正文静默
        let quote = resolvedReply;
        const sendBubblePart = async (content) => {
            const plain = this.config.asideOnlySilentEnabled !== false && isAsideOnly(stripMarkdown(content)) ? '' : stripMarkdown(content);
            if (plain === '')
                return;
            const cut = options.bubbles === false || this.config.bubblesEnabled === false ? [content] : splitBubbles(content);
            const parts = cut.map(part => stripMarkdown(part)).filter(part => part !== '');
            if (parts.length === 0)
                parts.push(plain);
            for (let i = 0; i < parts.length; i += 1) {
                if (i > 0) {
                    const gap = bubbleGapMs(parts[i], this.config);
                    if (gap > 0)
                        await delay(gap);
                }
                const segments = defense ? splitAtSegments(parts[i]) : [{ type: 'text', data: { text: parts[i] } }];
                const id = await this.sendRaw(chatId, segments, i === 0 ? quote : undefined); // 引用只挂第一条
                if (id !== undefined) {
                    ids.push(id);
                    if (i === 0)
                        quote = undefined;
                }
            }
        };
        const cardEnabled = this.config.textImageEnabled !== false;
        const threshold = this.config.textImageThreshold ?? 500;
        const segments = cardEnabled && threshold > 0
            ? splitMarkdownSegments(clean)
            : [{ kind: 'text', content: clean }];
        const hasMd = cardEnabled && segments.some(segment => segment.kind === 'card');
        if (hasMd) {
            for (const segment of segments) {
                if (segment.kind === 'card') {
                    const sent = await this.sendCardPages(chatId, segment.content, quote, ids);
                    if (sent && quote !== undefined)
                        quote = undefined;
                    if (!sent)
                        await sendBubblePart(segment.content);
                }
                else {
                    await sendBubblePart(segment.content);
                }
            }
        }
        else if (cardEnabled && threshold > 0 && clean.length > threshold) {
            const sent = await this.sendCardPages(chatId, clean, quote, ids);
            if (sent && quote !== undefined)
                quote = undefined;
            if (!sent)
                await sendBubblePart(clean);
        }
        else {
            await sendBubblePart(clean);
        }
        if (ids.length === 0) {
            const plain = this.config.asideOnlySilentEnabled !== false && isAsideOnly(plainRaw) ? '' : plainRaw;
            if (plain === '') {
                quiet(TRACE_REASONS.outboundEmptyText, '正文为空，未发送: ');
                return ids;
            }
        }
        this.trace(chatId, { stage: 'outbound', ok: true, reason: TRACE_REASONS.outboundSent, data: { segments: ids.length } });
        return ids;
    }
    async sendCardPages(chatId, text, replyTo, ids) {
        const name = this.deps.nicknameFor?.(chatId) ?? '';
        if (name === '')
            this.deps.log('debug', '卡片没有可用的发送者昵称，顶栏省略: ' + chatId);
        let result;
        try {
            result = this.renderPages(text, {
                title: name !== '' ? 'To：' + name : undefined, footerBrand: this.config.cardFooter, fontFiles: this.config.fontFiles,
                fontFamilies: this.config.fontFamilies, monoFamilies: this.config.monoFamilies,
                cardBackgroundColor: this.config.cardBackgroundColor, cardStatusBarColor: this.config.cardStatusBarColor,
            }, this.config.textImageMaxChars, this.config.textImageCharTolerance === undefined ? undefined : this.config.textImageCharTolerance / 100);
        }
        catch (error) {
            result = { ok: false, reason: 'render-failed', message: describeError(error) };
        }
        if (!result.ok) {
            this.deps.log('warn', 't2i card failed (reason=' + result.reason + '), falling back to text: ' + result.message + ' [' + chatId + ']');
            this.trace(chatId, { stage: 'outbound', ok: false, reason: result.reason === 'unavailable' ? TRACE_REASONS.t2iUnavailable : result.reason === 'no-font' ? TRACE_REASONS.t2iNoFont : TRACE_REASONS.t2iRenderFailed, data: { message: result.message } });
            return false;
        }
        if (result.pages.length === 0)
            return false;
        const maxBytes = this.config.outboundImageMaxBytes ?? 8 * 1024 * 1024;
        const files = result.pages.map(page => 'base64://' + page.png.toString('base64'));
        if (files.some(file => file.length > maxBytes)) {
            this.deps.log('warn', 't2i card exceeds outboundImageMaxBytes, falling back to text: ' + chatId);
            this.trace(chatId, { stage: 'outbound', ok: false, reason: TRACE_REASONS.outboundCardTooLarge });
            return false;
        }
        for (let i = 0; i < files.length; i += 1) {
            const id = await this.sendRaw(chatId, [{ type: 'image', data: { file: files[i] } }], i === 0 ? replyTo : undefined, i === 0 ? text : undefined);
            if (id !== undefined)
                ids.push(id);
        }
        return true;
    }
    async sendRaw(chatId, segments, replyTo, historyText) {
        const filtered = filterBlankTextSegments(sanitizeAcpSegments(segments));
        if (filtered.length === 0) {
            this.deps.log('debug', '过滤空白文本段后无有效消息段，未发送: ' + chatId);
            this.trace(chatId, { stage: 'outbound', ok: false, reason: TRACE_REASONS.outboundEmptyText });
            return undefined;
        }
        const id = await this.deps.transport.sendMessage(chatId, replyTo !== undefined && replyTo !== '' ? [{ type: 'reply', data: { id: replyTo } }, ...filtered] : filtered);
        this.trackSent(chatId, id, segmentText(filtered), historyText);
        return id;
    }
    trackSent(chatId, messageId, text, historyText) {
        this.deps.onSent?.(chatId, historyText ?? text);
        if (this.deps.skipSentRecord?.(messageId) === true)
            return;
        this.noteSent(chatId, messageId, text);
        if (this.deps.history === undefined)
            return;
        const name = this.deps.selfName?.() ?? '';
        this.deps.history.record({
            chatId, role: 'assistant', text: historyText ?? text,
            ...(name !== '' ? { name } : {}),
            ...(messageId !== undefined && messageId !== '' ? { messageId } : {}),
        });
    }
    noteSent(chatId, id, text) {
        if (id === undefined || id === '' || id === 'forward')
            return;
        const list = this.sentMessages.get(chatId) ?? [];
        list.push({ id: String(id), at: this.now(), text });
        while (list.length > SENT_RECALL_KEEP)
            list.shift();
        this.sentMessages.set(chatId, list);
    }
    recentSentMessages(chatId, limit = SENT_RECALL_KEEP) {
        const list = this.sentMessages.get(chatId) ?? [];
        const count = Math.max(1, Math.min(SENT_RECALL_KEEP, Math.floor(limit)));
        return list.slice(-count).map(item => ({ ...item }));
    }
    forgetSentMessage(chatId, messageId) {
        const list = this.sentMessages.get(chatId);
        if (list === undefined)
            return;
        const index = list.findIndex(item => item.id === messageId);
        if (index >= 0)
            list.splice(index, 1);
        if (list.length === 0)
            this.sentMessages.delete(chatId);
    }
    resolveReply(chatId, replyTo) {
        if (replyTo === undefined || replyTo.trim() === '')
            return undefined;
        const resolved = this.replyMids.resolve(chatId, replyTo);
        if (resolved === undefined)
            this.deps.log('debug', 'reply target ' + replyTo + ' unresolved for ' + chatId + ', sending without quote');
        return resolved;
    }
    writeLimits() { return { perMinute: this.config.actionRatePerMinute ?? DEFAULT_ACTION_RATE_PER_MINUTE, perDay: this.config.actionRatePerDay ?? DEFAULT_ACTION_RATE_PER_DAY }; }
    writeGateStats() {
        const { perMinute: minuteLimit, perDay: dayLimit } = this.writeLimits();
        const now = this.now();
        return { minuteUsed: minuteLimit > 0 ? this.writeActionTimes.filter(t => now - t < 60_000).length : 0, minuteLimit, dayUsed: dayLimit > 0 && this.writeDayKey === this.dayKey(now) ? this.writeDayCount : 0, dayLimit };
    }
    writeGateReject(chatId, action) {
        const { perMinute, perDay } = this.writeLimits();
        if (perMinute <= 0 && perDay <= 0)
            return null;
        const now = this.now();
        this.writeActionTimes = this.writeActionTimes.filter(t => now - t < 60_000);
        const dayKey = this.dayKey(now);
        if (this.writeDayKey !== dayKey) {
            this.writeDayKey = dayKey;
            this.writeDayCount = 0;
        }
        const reason = perMinute > 0 && this.writeActionTimes.length >= perMinute
            ? '写操作频率超限：60 秒内主动写已达 ' + perMinute + ' 次上限（actionRatePerMinute=' + perMinute + '），请稍后再试'
            : perDay > 0 && this.writeDayCount >= perDay
                ? '写操作次数超限：今日主动写已达 ' + perDay + ' 次上限（actionRatePerDay=' + perDay + '），明日自动恢复'
                : null;
        if (reason !== null) {
            this.deps.log('warn', '已拒发主动写操作: chat=' + chatId + ' action=' + action + '，' + reason);
            this.auditWrite(chatId, action, false, reason);
            this.trace(chatId, { stage: 'outbound', ok: false, reason });
            return reason;
        }
        this.writeActionTimes.push(now);
        this.writeDayCount += 1;
        return null;
    }
    dayKey(now) {
        const date = new Date(now);
        return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    }
    auditSensitive(chatId, text) {
        if (text === '')
            return;
        const hits = scanSensitive(text, this.config.sensitivePatterns ?? []);
        if (hits.length === 0)
            return;
        this.deps.log('warn', 'sensitive outbound audit for ' + chatId + ': ' + hits.join(', '));
        this.trace(chatId, { stage: 'outbound', ok: true, reason: TRACE_REASONS.outboundSensitive, data: { hits: hits.slice(0, 5) } });
    }
    auditWrite(chatId, action, ok, reason) {
        if (this.config.actionAuditEnabled === false)
            return;
        const dir = this.config.stateDir;
        if (dir === undefined || dir === '') {
            if (this.auditDirWarned)
                return;
            this.auditDirWarned = true;
            this.deps.log('warn', '写操作审计：stateDir 未配置，审计已跳过（不会再提示）');
            return;
        }
        const line = JSON.stringify({ ts: this.now(), chatId, action, ok, reason }) + '\n';
        this.auditChain = this.auditChain
            .then(async () => { await mkdir(dir, { recursive: true }); await appendFile(join(dir, ACTION_AUDIT_FILE), line, 'utf8'); })
            .catch(error => { this.deps.log('warn', '写操作审计写入失败: ' + describeError(error)); });
    }
    async flushAudit() { await this.auditChain; }
    enqueue(chatId, work) {
        const prev = this.chains.get(chatId) ?? Promise.resolve();
        const run = prev.then(work, work);
        const tail = run.then(() => undefined, () => undefined);
        this.chains.set(chatId, tail);
        void tail.then(() => { if (this.chains.get(chatId) === tail)
            this.chains.delete(chatId); });
        return run;
    }
    trace(chatId, event) { try {
        this.deps.trace?.(chatId, event);
    }
    catch { /* trace 失败不影响发送 */ } }
    queuePending(chatId, text, options) {
        const queue = this.pending.get(chatId) ?? [];
        if (queue.some(item => item.text === text)) {
            this.deps.log('debug', '离线队列已有相同回复，跳过重复入队: ' + chatId);
            return;
        }
        if (queue.length >= PENDING_SEND_MAX)
            this.dropOldest(chatId, queue);
        queue.push({ text, sentAt: this.now(), bubbles: options.bubbles, replyTo: options.replyTo });
        this.pending.set(chatId, queue);
        this.deps.log('debug', '连接断开，回复已排队等待重连补发: ' + chatId);
        this.trace(chatId, { stage: 'queue', ok: true, reason: TRACE_REASONS.outboundQueued });
    }
    dropOldest(chatId, queue) {
        queue.shift();
        this.deps.log('warn', 'pending send queue full for ' + chatId + ', dropped oldest');
        this.trace(chatId, { stage: 'queue', ok: false, reason: TRACE_REASONS.queueFull });
    }
    requeue(chatId, items) {
        if (items.length === 0)
            return;
        const merged = [...items, ...(this.pending.get(chatId) ?? [])];
        while (merged.length > PENDING_SEND_MAX)
            this.dropOldest(chatId, merged);
        this.pending.set(chatId, merged);
    }
    async drainOnce() {
        const now = this.now();
        const batch = [];
        for (const [chatId, queue] of [...this.pending]) {
            this.pending.delete(chatId);
            const fresh = [];
            for (const item of queue) {
                if (now - item.sentAt < PENDING_SEND_TTL_MS)
                    fresh.push(item);
                else {
                    this.deps.log('warn', '排队回复超过 5 分钟未送达，已丢弃: ' + chatId);
                    this.trace(chatId, { stage: 'queue', ok: false, reason: TRACE_REASONS.queueTtlExpired });
                }
            }
            if (fresh.length > 0)
                batch.push({ chatId, items: fresh });
        }
        let sent = 0;
        await Promise.all(batch.map(({ chatId, items }) => this.enqueue(chatId, async () => {
            for (let i = 0; i < items.length; i += 1) {
                if (this.stopping || this.deps.isStopping?.() === true || !this.deps.connected()) {
                    this.requeue(chatId, items.slice(i));
                    return;
                }
                try {
                    await this.deliverText(chatId, items[i].text, { bubbles: items[i].bubbles, replyTo: items[i].replyTo });
                    sent += 1;
                }
                catch (error) {
                    this.deps.log('warn', 'queued resend failed for ' + chatId + ': ' + describeError(error));
                    this.trace(chatId, { stage: 'queue', ok: false, reason: TRACE_REASONS.queuedResendFailed, data: { error: describeError(error) } });
                    this.requeue(chatId, items.slice(i));
                    return;
                }
            }
        })));
        if (this.pending.size > 0 && !this.stopping && this.deps.isStopping?.() !== true) {
            if (!this.deps.connected())
                this.deps.log('debug', '连接仍断开，离线队列保留 ' + this.pendingCount() + ' 条，稍后重试');
            this.scheduleRetry();
        }
        return sent;
    }
    scheduleRetry() {
        if (this.retryTimer !== undefined || this.stopping)
            return;
        this.retryTimer = setTimeout(() => {
            this.retryTimer = undefined;
            void this.drainPendingSends();
        }, this.retryDelayMs);
        this.retryTimer.unref?.();
    }
    clearRetryTimer() { if (this.retryTimer !== undefined) {
        clearTimeout(this.retryTimer);
        this.retryTimer = undefined;
    } }
}
