/**
 * 出站管线（chat 第四块）：终稿/中间消息/通知/回执走 sendText（清洗→约定→分条/气泡→t2i→发），工具 raw 段走
 * sendSegments，合并转发走 sendForward，qq_send_segments 走 sendTexts。不判忙、不跑模型、不做工具命令/权限；
 * 渲染委托 t2i（失败按 reason 回退文本），发送委托 transport。每 chat 串行；断线只有 queuable 文本进离线队列
 * （20 条/5 分钟 TTL/自己的短重试），重连调 drainPendingSends。主动写走独立 writeGate（actionRatePerMinute/PerDay，
 * 不混入站 rateLimitPerMinute）+ qq-actions.log 审计。
 */
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { OneBotActionError, OneBotNotConnectedError } from '../../onebot/connection.js';
import { renderTextImage } from '../../t2i/index.js';
import { replyMidLedger } from '../reply-mid.js';
import { bubbleGapMs, clampSegmentsInterval, cleanOutboundText, extractForwardBlocks, filterBlankTextSegments, isAsideOnly, isSilenceText, sanitizeAcpSegments, scanSensitive, scrubLeftoverMarkers, splitAtSegments, splitBubbles, stripBoundaryLeakage, stripMarkdown, } from './text.js';
export const DEFAULT_ACTION_RATE_PER_MINUTE = 20;
export const DEFAULT_ACTION_RATE_PER_DAY = 500;
export const ACTION_AUDIT_FILE = 'qq-actions.log';
export const PENDING_SEND_MAX = 20;
export const PENDING_SEND_TTL_MS = 5 * 60_000;
export const PENDING_RETRY_MS = 5_000;
const CARD_MAX_CHARS = 6000;
const AUDIT_FORWARD_ID_LIST_MAX = 20;
const SENT_RECALL_KEEP = 10;
const describeError = (error) => (error instanceof Error ? (error.message !== '' ? error.message : error.name) : String(error));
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
    wait;
    render;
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
        this.wait = deps.wait ?? (ms => new Promise(resolve => { setTimeout(resolve, ms); }));
        this.render = deps.render ?? renderTextImage;
        this.replyMids = deps.replyMids ?? replyMidLedger;
        this.retryDelayMs = Math.max(1, Math.floor(deps.pendingRetryMs ?? PENDING_RETRY_MS));
    }
    get config() { return this.deps.config; }
    // ── 对外发送
    /** 文本发送：清洗→约定→分条/气泡→t2i→发。queuable=true 断线进队列，否则抛 OneBotNotConnectedError；返回 message_id 列表（转发含 'forward'）。 */
    async sendText(chatId, text, options = {}) {
        if (!this.deps.connected()) {
            if (options.queuable === true) {
                this.queuePending(chatId, text, options);
                return [];
            }
            this.trace(chatId, { stage: 'outbound', ok: false, reason: 'outbound-not-connected' });
            throw new OneBotNotConnectedError();
        }
        try {
            return await this.enqueue(chatId, () => this.deliverText(chatId, text, options));
        }
        catch (error) {
            this.deps.log('warn', 'outbound send failed for ' + chatId + ': ' + describeError(error));
            this.trace(chatId, { stage: 'outbound', ok: false, reason: 'outbound-send-failed', data: { error: describeError(error) } });
            throw error;
        }
    }
    /** 工具 raw 段（图片/语音/文件/任意段）：单条消息；主动写 writeGate + 审计 + 串行；replyTo 支持 `#N`。 */
    sendSegments(chatId, segments, options = {}) {
        return this.enqueue(chatId, async () => {
            const reject = this.writeGateReject(chatId, 'send_msg');
            if (reject !== null)
                throw new OneBotActionError(reject);
            this.auditSensitive(chatId, segments.filter(s => s.type === 'text').map(s => String(s.data?.text ?? '')).join('\n'));
            const replyTo = this.resolveReply(chatId, options.replyTo);
            try {
                const id = await this.sendRaw(chatId, segments, replyTo);
                this.auditWrite(chatId, 'send_msg', true, '发送成功');
                return id;
            }
            catch (error) {
                this.auditWrite(chatId, 'send_msg', false, '发送失败: ' + describeError(error));
                this.trace(chatId, { stage: 'outbound', ok: false, reason: '主动写发送失败: ' + describeError(error) });
                throw error;
            }
        });
    }
    /** 工具合并转发（qq_send_forward）：主动写 writeGate + 审计（引用已有消息 id 记进 reason）。 */
    sendForward(chatId, nodes) {
        return this.enqueue(chatId, async () => {
            const reject = this.writeGateReject(chatId, 'send_forward_msg');
            if (reject !== null)
                throw new OneBotActionError(reject);
            this.auditSensitive(chatId, nodes.flatMap(node => ('content' in node ? [node.content] : [])).join('\n'));
            try {
                const id = await this.deps.transport.sendForward(chatId, nodes);
                this.trackSent(chatId, id, forwardText(nodes));
                this.auditWrite(chatId, 'send_forward_msg', true, forwardAuditReason('发送成功', nodes));
            }
            catch (error) {
                this.auditWrite(chatId, 'send_forward_msg', false, forwardAuditReason('发送失败: ' + describeError(error), nodes));
                this.trace(chatId, { stage: 'outbound', ok: false, reason: '主动写发送失败: ' + describeError(error) });
                throw error;
            }
        });
    }
    /** qq_send_segments：逐条文本气泡（stripMarkdown、丢空段，每段各算一次主动写）；间隔见 SendTextsOptions。 */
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
                    await this.wait(ms);
            }
            ids.push(await this.sendSegments(chatId, [{ type: 'text', data: { text: cleaned[i] } }]));
        }
        return ids;
    }
    /** 等该 chat 已入队的发送结束（interim/turn 对齐顺序）。 */
    chainTail(chatId) { return this.chains.get(chatId) ?? Promise.resolve(); }
    // ── 离线队列（重连补发 + 自己的短重试）
    /** 补发离线队列：过期丢弃；失败/再次断线保留原 sentAt 并安排短重试（受 TTL 约束）。返回本次投递条数。 */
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
    /** 停出站：清定时器、等在途与审计落盘；仍有离线排队未送达则 warn（不悄悄丢）。 */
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
    // ── 文本主路径
    async deliverText(chatId, text, options) {
        const defense = this.config.outboundDefenseEnabled !== false;
        this.auditSensitive(chatId, text);
        let bodyText = defense ? cleanOutboundText(text, { promptStyle: this.config.promptStyle }) : text;
        // [[reply:#id]] 只认正文最开头（可带前导空白）；正文里提到语法保持字面
        let replyTo = options.replyTo;
        const replyHit = /^\s*\[\[reply:([^\]\s]+)\]\]/.exec(bodyText);
        if (replyHit !== null) {
            if (replyTo === undefined || replyTo === '')
                replyTo = replyHit[1];
            bodyText = bodyText.replace(/^\s*\[\[reply:([^\]\s]+)\]\]/, '').replace(/^\s+/, '');
        }
        const resolvedReply = this.resolveReply(chatId, replyTo);
        const { body: bodyRaw, nodes } = extractForwardBlocks(bodyText, '助手');
        // 整段 [[不回]] 要在 scrub（会清掉整行孤标记）之前认出来，才能走 silenced 而不是“清洗后为空”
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
            return quiet(silent ? 'silenced' : 'outbound-empty-text', silent ? '回复整段为 [[不回]]，保持安静: ' : '正文清洗后为空，未发送: ');
        if (nodes.length === 0 && this.config.asideOnlySilentEnabled !== false && isAsideOnly(clean))
            return quiet('only-aside', '正文只有旁白，未发送: ');
        if (nodes.length > 0) {
            // 被动 [[qq_forward]] 回复块：不算主动写（不占 writeGate、不记审计）
            const forwardId = await this.deps.transport.sendForward(chatId, nodes);
            this.trackSent(chatId, forwardId, forwardText(nodes));
            ids.push('forward');
        }
        if (silent)
            return ids; // 转发块 + [[不回]]：只发转发，正文静默
        // 长正文先成图，分条走不到（成图阈值优先于分条）
        let sentCard = false;
        const threshold = this.config.textImageThreshold ?? 350;
        if (this.config.textImageEnabled !== false && threshold > 0 && clean.length > threshold && clean.length <= CARD_MAX_CHARS) {
            sentCard = await this.sendCard(chatId, clean, resolvedReply, ids);
        }
        if (!sentCard) {
            const plain = this.config.asideOnlySilentEnabled !== false && isAsideOnly(plainRaw) ? '' : plainRaw;
            if (plain === '') {
                quiet('outbound-empty-text', '正文为空，未发送: ');
                return ids;
            }
            const cut = options.bubbles === false || this.config.bubblesEnabled === false ? [clean] : splitBubbles(clean);
            const parts = cut.map(part => stripMarkdown(part)).filter(part => part !== '');
            if (parts.length === 0)
                parts.push(plain);
            for (let i = 0; i < parts.length; i += 1) {
                if (i > 0) {
                    const gap = bubbleGapMs(parts[i], this.config);
                    if (gap > 0)
                        await this.wait(gap);
                }
                const segments = defense ? splitAtSegments(parts[i]) : [{ type: 'text', data: { text: parts[i] } }];
                const id = await this.sendRaw(chatId, segments, i === 0 ? resolvedReply : undefined); // 引用只挂第一条
                if (id !== undefined)
                    ids.push(id);
            }
        }
        this.trace(chatId, { stage: 'outbound', ok: true, reason: 'outbound-sent', data: { segments: ids.length } });
        return ids;
    }
    /** t2i 成图：失败按 reason 记 warn+trace 并回退文本；超图片上限同样回退文本。 */
    async sendCard(chatId, clean, replyTo, ids) {
        const name = this.deps.nicknameFor?.(chatId) ?? '';
        if (name === '')
            this.deps.log('debug', '卡片没有可用的发送者昵称，顶栏省略: ' + chatId);
        let result;
        try {
            result = this.render(clean, {
                title: name !== '' ? 'To：' + name : undefined, footerBrand: this.config.cardFooter, fontFiles: this.config.fontFiles,
                fontFamilies: this.config.fontFamilies, monoFamilies: this.config.monoFamilies,
            });
        }
        catch (error) {
            result = { ok: false, reason: 'render-failed', message: describeError(error) };
        }
        if (!result.ok) {
            this.deps.log('warn', 't2i card failed (reason=' + result.reason + '), falling back to text: ' + result.message + ' [' + chatId + ']');
            this.trace(chatId, { stage: 'outbound', ok: false, reason: 't2i-' + result.reason, data: { message: result.message } });
            return false;
        }
        const file = 'base64://' + result.png.toString('base64');
        if (file.length > (this.config.outboundImageMaxBytes ?? 8 * 1024 * 1024)) {
            this.deps.log('warn', 't2i card exceeds outboundImageMaxBytes, falling back to text: ' + chatId);
            this.trace(chatId, { stage: 'outbound', ok: false, reason: 't2i-card-too-large' });
            return false;
        }
        const id = await this.sendRaw(chatId, [{ type: 'image', data: { file } }], replyTo, clean);
        if (id !== undefined)
            ids.push(id);
        return true;
    }
    /** 底层发一条：sanitize ACP、过滤空白文本段、按需加引用段；空消息不发。 */
    async sendRaw(chatId, segments, replyTo, historyText) {
        const filtered = filterBlankTextSegments(sanitizeAcpSegments(segments));
        if (filtered.length === 0) {
            this.deps.log('debug', '过滤空白文本段后无有效消息段，未发送: ' + chatId);
            this.trace(chatId, { stage: 'outbound', ok: false, reason: 'outbound-empty-text' });
            return undefined;
        }
        const id = await this.deps.transport.sendMessage(chatId, replyTo !== undefined && replyTo !== '' ? [{ type: 'reply', data: { id: replyTo } }, ...filtered] : filtered);
        this.trackSent(chatId, id, segmentText(filtered), historyText);
        return id;
    }
    trackSent(chatId, messageId, text, historyText) {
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
    // ── writeGate + 敏感审计 + 写操作审计
    writeGateStats() {
        const minuteLimit = this.config.actionRatePerMinute ?? DEFAULT_ACTION_RATE_PER_MINUTE;
        const dayLimit = this.config.actionRatePerDay ?? DEFAULT_ACTION_RATE_PER_DAY;
        const now = this.now();
        return { minuteUsed: minuteLimit > 0 ? this.writeActionTimes.filter(t => now - t < 60_000).length : 0, minuteLimit, dayUsed: dayLimit > 0 && this.writeDayKey === this.dayKey(now) ? this.writeDayCount : 0, dayLimit };
    }
    /** 主动写闸门：允许则占名额返回 null；拒发则 warn + 审计 ok:false + trace 并返原因（不占名额）。 */
    writeGateReject(chatId, action) {
        const perMinute = this.config.actionRatePerMinute ?? DEFAULT_ACTION_RATE_PER_MINUTE;
        const perDay = this.config.actionRatePerDay ?? DEFAULT_ACTION_RATE_PER_DAY;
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
    /** 敏感词软审计：只 warn + trace，不拦截（配置留空用内置模式）。 */
    auditSensitive(chatId, text) {
        if (text === '')
            return;
        const hits = scanSensitive(text, this.config.sensitivePatterns ?? []);
        if (hits.length === 0)
            return;
        this.deps.log('warn', 'sensitive outbound audit for ' + chatId + ': ' + hits.join(', '));
        this.trace(chatId, { stage: 'outbound', ok: true, reason: 'outbound-sensitive', data: { hits: hits.slice(0, 5) } });
    }
    /** 主动写审计（jsonl 落 stateDir/qq-actions.log）；追加串行化，写失败只 warn。 */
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
    /** 等审计落盘（测试/停止用）。 */
    async flushAudit() { await this.auditChain; }
    // ── 串行 / 队列 / 内部工具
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
        this.trace(chatId, { stage: 'queue', ok: true, reason: 'outbound-queued' });
    }
    dropOldest(chatId, queue) {
        queue.shift();
        this.deps.log('warn', 'pending send queue full for ' + chatId + ', dropped oldest');
        this.trace(chatId, { stage: 'queue', ok: false, reason: 'queue-full' });
    }
    requeue(chatId, items) {
        if (items.length === 0)
            return;
        const merged = [...items, ...(this.pending.get(chatId) ?? [])];
        while (merged.length > PENDING_SEND_MAX)
            this.dropOldest(chatId, merged);
        this.pending.set(chatId, merged);
    }
    /** 补发一批：按 chat 串行；失败/断线把当前及之后条目按原 sentAt 放回队首；过期项 warn 丢弃。 */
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
                    this.trace(chatId, { stage: 'queue', ok: false, reason: 'queue-ttl-expired' });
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
                    this.trace(chatId, { stage: 'queue', ok: false, reason: 'queued-resend-failed', data: { error: describeError(error) } });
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
