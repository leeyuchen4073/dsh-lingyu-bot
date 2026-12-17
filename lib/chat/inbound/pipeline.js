import { normalizeMessageSnapshot } from '../../onebot/normalize.js';
import { parseTarget } from '../../onebot/types.js';
import { formatShortMid, replyMidLedger } from '../reply-mid.js';
import { noteSeen, replayMissedMessages, SeenChatStore } from '../session/startup-replay.js';
import { resolveNoticeText } from '../turn/notices.js';
import { AmbientStore, ambientLineForNotice, injectAmbientBlock } from './ambient.js';
import { BystanderTracker, BYSTANDER_DEFAULTS } from './bystander.js';
import { DedupStore } from './dedup.js';
import { buildBody, composeEnvelope, detectExplicitMention, detectMention, detectWakeName, expandForward, expandQuote, numericReplyId, parseInbound, sanitizeNickname, stripLeadingBotMention, VOICE_TURN_PREFIX, } from './message.js';
import { PokeHandler } from './poke.js';
import { InboundQueue } from './queue.js';
/** 默认命令表（与 prompt 默认斜杠命令清单一致；actions 用 commandCatalog 覆盖）。 */
export const DEFAULT_INBOUND_COMMANDS = ['new', 'stop', 'steer', 'model', 'workspace', 'preset', 'session', 'status', 'doctor', 'retry', 'id', 'ver', 'ocr', 'silent', 'mode', 'plan', 'permission', 'goal', 'help'];
export const DEFAULT_COMMAND_CATALOG = {
    resolve(name) {
        const raw = name.toLowerCase();
        const canonical = raw === 'healthcheck' ? 'doctor' : raw;
        return DEFAULT_INBOUND_COMMANDS.includes(canonical) ? { name: canonical, adminOnly: true } : undefined;
    },
};
export const DEFAULT_DEDUP_WINDOW_SECONDS = 300;
export const DEDUP_MAX_ENTRIES = 4096;
export const RATE_LIMIT_NOTICE_TEXT = '⏳ 消息太频繁，请稍后再试。';
const COMMAND_TOKEN_RE = /^\/[A-Za-z][A-Za-z0-9_-]*$/;
const finiteOr = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const describeErr = (error) => (error instanceof Error ? (error.message !== '' ? error.message : error.name) : String(error));
export class InboundPipeline {
    cfg;
    deps;
    now;
    queue;
    silentBacklog = new Map();
    ambient = new AmbientStore();
    bystander = new BystanderTracker();
    pokes;
    seen;
    seenOwned;
    seenLoad;
    nicknames = new Map();
    dedup;
    rate = new Map();
    replaying = false;
    constructor(deps) {
        this.deps = deps;
        this.now = deps.now ?? (() => Date.now());
        const raw = deps.config;
        const bystander = {
            enabled: raw.bystanderEnabled === true, capacity: finiteOr(raw.bystanderCapacity, BYSTANDER_DEFAULTS.capacity),
            topics: [...(raw.bystanderTopics ?? BYSTANDER_DEFAULTS.topics)],
            cooldownMinutes: finiteOr(raw.bystanderCooldownMinutes, BYSTANDER_DEFAULTS.cooldownMinutes),
            dailyLimit: finiteOr(raw.bystanderDailyLimit, BYSTANDER_DEFAULTS.dailyLimit),
        };
        this.cfg = {
            stateDir: raw.stateDir ?? '', promptStyle: raw.promptStyle === 'plain' ? 'plain' : 'tag', botQQ: raw.botQQ ?? '',
            ignoreSelf: raw.ignoreSelf !== false, requireMention: raw.requireMention !== false,
            replyCountsAsMention: raw.replyCountsAsMention === true, atAllCountsAsMention: raw.atAllCountsAsMention === true,
            unknownCommand: raw.unknownCommand === 'intercept' ? 'intercept' : 'passthrough', gifFramesEnabled: raw.gifFramesEnabled !== false,
            pokeEnabled: raw.pokeEnabled !== false, queueEnabled: raw.inboxQueueEnabled !== false, mergeEnabled: raw.inboundMergeEnabled === true,
            mergeWindowMs: finiteOr(raw.inboxQueueDelayMs, 600), mergeMaxWaitMs: finiteOr(raw.inboxQueueMaxWaitMs, 3000),
            rateLimitPerMinute: finiteOr(raw.rateLimitPerMinute, 30), dedupWindowSeconds: finiteOr(raw.dedupWindowSeconds, DEFAULT_DEDUP_WINDOW_SECONDS),
            bystander, inboundFileMaxBytes: finiteOr(raw.inboundFileMaxBytes, 20 * 1024 * 1024),
            notices: { rateLimited: true, ...(raw.notices ?? {}) },
        };
        this.pokes = new PokeHandler({ selfId: () => this.selfIdOf(), now: this.now, log: (level, message) => this.log(level, message) });
        const log = (level, message) => this.deps.log(level, message);
        this.seenOwned = deps.seen === undefined;
        this.seen = deps.seen ?? new SeenChatStore({ stateDir: this.cfg.stateDir, log, now: this.now });
        this.dedup = new DedupStore({ stateDir: this.cfg.stateDir, windowMs: Math.max(0, this.cfg.dedupWindowSeconds) * 1000, maxEntries: DEDUP_MAX_ENTRIES, now: this.now, log });
        this.queue = new InboundQueue({
            log, deliver: event => this.processMessage(event), mergeEnabled: this.cfg.mergeEnabled, mergeWindowMs: this.cfg.mergeWindowMs,
            mergeMaxWaitMs: this.cfg.mergeMaxWaitMs, timers: deps.timers, now: this.now,
        });
    }
    /** 设置热应用：换新入站配置快照（队列/去重窗口一并更新；stateDir 改动不在此处理）。 */
    applyConfig(raw) {
        const bystander = {
            enabled: raw.bystanderEnabled === true, capacity: finiteOr(raw.bystanderCapacity, BYSTANDER_DEFAULTS.capacity),
            topics: [...(raw.bystanderTopics ?? BYSTANDER_DEFAULTS.topics)],
            cooldownMinutes: finiteOr(raw.bystanderCooldownMinutes, BYSTANDER_DEFAULTS.cooldownMinutes),
            dailyLimit: finiteOr(raw.bystanderDailyLimit, BYSTANDER_DEFAULTS.dailyLimit),
        };
        this.cfg = {
            stateDir: raw.stateDir ?? '', promptStyle: raw.promptStyle === 'plain' ? 'plain' : 'tag', botQQ: raw.botQQ ?? '',
            ignoreSelf: raw.ignoreSelf !== false, requireMention: raw.requireMention !== false,
            replyCountsAsMention: raw.replyCountsAsMention === true, atAllCountsAsMention: raw.atAllCountsAsMention === true,
            unknownCommand: raw.unknownCommand === 'intercept' ? 'intercept' : 'passthrough', gifFramesEnabled: raw.gifFramesEnabled !== false,
            pokeEnabled: raw.pokeEnabled !== false, queueEnabled: raw.inboxQueueEnabled !== false, mergeEnabled: raw.inboundMergeEnabled === true,
            mergeWindowMs: finiteOr(raw.inboxQueueDelayMs, 600), mergeMaxWaitMs: finiteOr(raw.inboxQueueMaxWaitMs, 3000),
            rateLimitPerMinute: finiteOr(raw.rateLimitPerMinute, 30), dedupWindowSeconds: finiteOr(raw.dedupWindowSeconds, DEFAULT_DEDUP_WINDOW_SECONDS),
            bystander, inboundFileMaxBytes: finiteOr(raw.inboundFileMaxBytes, 20 * 1024 * 1024),
            notices: { rateLimited: true, ...(raw.notices ?? {}) },
        };
        this.queue.applyConfig({ mergeEnabled: this.cfg.mergeEnabled, mergeWindowMs: this.cfg.mergeWindowMs, mergeMaxWaitMs: this.cfg.mergeMaxWaitMs });
        this.dedup.applyConfig(Math.max(0, this.cfg.dedupWindowSeconds) * 1000);
    }
    // ── InboundBlock
    async handleEvent(event, opts = {}) {
        if (event.type === 'notice') {
            await this.handleNotice(event);
            return;
        }
        this.noteSeenEvent(event);
        await this.enqueue(opts.injected === true || opts.trusted === true ? { ...event, injected: opts.injected === true, trusted: opts.trusted === true } : event);
    }
    /** 启动/重连回补：按 SeenChatStore 水位（event.time）拉最近历史，投进同一入站管线；回补到的每条也推进水位。 */
    async replayMissed() {
        if (this.replaying)
            return 0;
        const selfId = this.deps.selfId() !== '' ? this.deps.selfId() : this.cfg.botQQ;
        if (selfId === '') {
            this.log('debug', '启动期回补跳过：还没拿到 self id');
            return 0;
        }
        this.replaying = true;
        try {
            const seen = await this.ensureSeen();
            return await replayMissedMessages({
                seen, selfId, call: (action, params) => this.deps.call(action, params),
                dispatch: event => { noteSeen(seen, event, this.now()); void this.handleEvent(event).catch(error => this.log('debug', '回补消息处理失败：' + describeErr(error))); },
                now: this.now(), log: (level, message) => this.log(level, message),
            });
        }
        catch (error) {
            this.log('warn', '启动期回补失败：' + describeErr(error));
            return 0;
        }
        finally {
            this.replaying = false;
        }
    }
    async stop() {
        for (const entry of this.silentBacklog.values())
            this.cancelSilentTimer(entry.timer);
        this.silentBacklog.clear();
        this.queue.stop();
        try {
            await this.dedup.stop();
        }
        catch (error) {
            this.log('warn', 'chat-dedup flush failed: ' + describeErr(error));
        }
        if (this.seenOwned) {
            try {
                await this.ensureSeen();
                await this.seen.stop();
            }
            catch (error) {
                this.log('warn', 'chat-seen flush failed: ' + describeErr(error));
            }
        }
        this.log('info', 'inbound stopped');
    }
    // ── 事件入口
    async enqueue(event) {
        if (this.cfg.queueEnabled)
            return this.queue.push(event);
        return this.processMessage({ ...event, messageIds: event.messageId === '' ? [] : [event.messageId] });
    }
    noteSeenEvent(event) {
        if (event.messageId.startsWith('poke-'))
            return;
        this.ensureSeen().then(seen => noteSeen(seen, event, this.now())).catch(error => this.log('debug', 'chat-seen note failed: ' + describeErr(error)));
    }
    ensureSeen() {
        this.seenLoad ??= this.seen.load().catch(error => { this.log('debug', 'chat-seen load failed: ' + describeErr(error)); });
        return this.seenLoad.then(() => this.seen);
    }
    selfIdOf() { return this.deps.selfId() !== '' ? this.deps.selfId() : this.cfg.botQQ; }
    async handleNotice(notice) {
        if (notice.kind === 'poke') {
            if (!this.cfg.pokeEnabled)
                return;
            const outcome = this.pokes.handle(notice);
            if (outcome === null)
                return;
            if (outcome.ambient !== undefined) {
                this.ambient.push(notice.target, outcome.ambient);
                this.trace(notice.target, { stage: 'ambient', ok: true, reason: 'poke' });
                if (this.deps.history !== undefined && this.deps.policy.admit(notice.target, notice.userId).allowed) {
                    this.deps.history.record({
                        chatId: notice.target, role: 'user', userId: notice.userId, name: notice.nickname !== undefined && notice.nickname !== '' ? notice.nickname : notice.userId,
                        text: '[戳一戳]', ...(notice.time !== undefined && notice.time > 0 ? { ts: Math.round(notice.time * 1000) } : {}),
                    });
                }
            }
            if (outcome.pseudo !== undefined) {
                this.log('debug', '戳一戳伪消息: ' + notice.target);
                await this.enqueue(outcome.pseudo);
            }
            return;
        }
        const self = this.deps.selfId() !== '' ? this.deps.selfId() : (notice.selfId !== '' ? notice.selfId : this.cfg.botQQ);
        const line = ambientLineForNotice(notice, self);
        if (line !== null) {
            this.ambient.push(notice.target, line);
            this.trace(notice.target, { stage: 'ambient', ok: true, reason: notice.kind });
        }
    }
    // ── 主流程（已排队/合并后的一条）
    async processMessage(msg, skipDedup = false) {
        const parsedTarget = parseTarget(msg.target);
        if (parsedTarget === undefined)
            return;
        const chatId = msg.target;
        const kind = parsedTarget.kind;
        const groupId = kind === 'group' ? parsedTarget.id : '';
        const userId = msg.userId;
        const segments = msg.segments;
        if (!skipDedup && await this.duplicated(chatId, msg.messageIds, userId, msg.time))
            return;
        const self = this.deps.selfId() !== '' ? this.deps.selfId() : (msg.selfId !== '' ? msg.selfId : this.cfg.botQQ);
        if (this.cfg.ignoreSelf && self !== '' && userId === self) {
            this.log('debug', '机器人自己的消息已忽略: ' + chatId);
            this.trace(chatId, { stage: 'self', ok: false, reason: 'inbound-self' });
            return;
        }
        const trusted = msg.trusted === true;
        const admission = trusted ? { allowed: true, role: 'admin' } : this.deps.policy.admit(msg.target, userId);
        if (!admission.allowed) {
            this.log('debug', '入站被策略拒绝 (' + admission.reason + '): ' + chatId);
            this.trace(chatId, { stage: 'whitelist', ok: false, reason: admission.reason });
            return;
        }
        const role = admission.role;
        const parsed = parseInbound(segments);
        const isPoke = msg.messageId.startsWith('poke-');
        const injected = msg.injected === true;
        if (!trusted && !injected && userId !== self && this.deps.history !== undefined) {
            const body = isPoke ? '[戳一戳]' : parsed.text.startsWith(VOICE_TURN_PREFIX) ? parsed.text.slice(VOICE_TURN_PREFIX.length).trim() : parsed.text;
            if (body !== '' && !body.startsWith('/')) {
                this.deps.history.record({
                    chatId, role: 'user', userId, name: msg.nickname !== '' ? msg.nickname : userId, text: body,
                    ...(msg.messageId !== '' ? { messageId: msg.messageId } : {}),
                    ...(msg.time > 0 ? { ts: Math.round(msg.time * 1000) } : {}),
                });
            }
        }
        // @ / 唤醒 / 引用核验（唤醒词只认开头；wakeNameHit 防止下方引用复核把已命中的唤醒改回 false）
        const mentionOpts = { reply: this.cfg.replyCountsAsMention, atAll: this.cfg.atAllCountsAsMention };
        const atBotHit = kind === 'group' && detectExplicitMention(segments, self, '', false);
        let mentioned = detectMention(segments, self, '', mentionOpts);
        if (trusted && kind === 'group')
            mentioned = true;
        let verifiedQuote;
        let mentionDropReason = 'inbound-unmentioned';
        let wakeNameHit = false;
        if (kind === 'group' && !mentioned) {
            const wakeNames = this.deps.policy.wakeNamesFor(role);
            if (wakeNames.length > 0 && detectWakeName(parsed.text, wakeNames)) {
                mentioned = true;
                wakeNameHit = true;
                this.trace(chatId, { stage: 'mention', ok: true, reason: 'inbound-wake-name', data: { names: [...wakeNames], textLen: parsed.text.length, role } });
            }
        }
        if (kind === 'group' && !trusted && this.cfg.requireMention && !wakeNameHit && !mentionOpts.reply && !detectExplicitMention(segments, self, '', mentionOpts.atAll)) {
            mentioned = false;
            if (self !== '' && parsed.replyId !== undefined) {
                const numeric = numericReplyId(parsed.replyId);
                if (numeric === undefined)
                    mentionDropReason = 'quote-invalid-id';
                else {
                    try {
                        const data = await this.deps.call('get_msg', { message_id: numeric });
                        verifiedQuote = data;
                        const snap = normalizeMessageSnapshot(data);
                        const author = snap?.userId ?? '';
                        mentioned = author === self;
                        if (data === null || data === undefined || snap === undefined)
                            mentionDropReason = 'inbound-reply-lookup-failed';
                        else if (author === '')
                            mentionDropReason = 'inbound-reply-author-unknown';
                        else if (!mentioned)
                            mentionDropReason = 'inbound-reply-other-author';
                    }
                    catch (error) {
                        mentionDropReason = 'inbound-reply-lookup-failed';
                        this.log('debug', '引用作者校验失败，未唤醒机器人: ' + describeErr(error));
                    }
                }
            }
        }
        if (kind === 'group' && this.cfg.requireMention && !mentioned) {
            this.log('debug', mentionDropReason + ': ' + chatId);
            this.trace(chatId, { stage: 'mention', ok: false, reason: mentionDropReason });
            if (this.holdSilentMessage(chatId, msg, this.deps.registry?.getSettings(chatId)))
                return;
            await this.feedBystander(chatId, { seq: msg.messageId, time: msg.time, userId, nickname: msg.nickname, text: parsed.text });
            return;
        }
        const voiceTurn = parsed.text.trimStart().startsWith(VOICE_TURN_PREFIX);
        const rawNickname = await this.resolveSenderNickname(chatId, kind, groupId, userId, msg.nickname);
        const nickname = voiceTurn ? '超级小爱' : rawNickname;
        if (nickname !== '' && !voiceTurn)
            this.rememberNickname(chatId, userId, nickname);
        const settings = this.deps.registry?.getSettings(chatId);
        if (this.deps.registry?.sweepIdleChats !== undefined) {
            try {
                await this.deps.registry.sweepIdleChats();
            }
            catch (error) {
                this.log('warn', 'sweepIdleChats failed: ' + describeErr(error));
            }
        }
        void this.deps.media.cleanupExpired().catch(error => this.log('debug', 'media cleanup failed: ' + describeErr(error)));
        if (settings !== undefined)
            for (const ref of parsed.media)
                if (ref.kind === 'image')
                    settings.pendingImageRef = ref;
        // 命令：只识别并产出结构化结果；成员发管理员命令静默吞掉；未知命令按 unknownCommand 策略。
        if (await this.consumeCommand(chatId, parsed.text, role, userId, nickname))
            return;
        if (this.holdSilentMessage(chatId, msg, settings))
            return;
        if (this.rateLimited(chatId))
            return;
        const ctx = this.expandContext(chatId, settings);
        let body = await buildBody(ctx, parsed.text, parsed.media, chatId);
        let quote = '';
        if (parsed.replyId !== undefined) {
            quote = await expandQuote(ctx, parsed.replyId, verifiedQuote);
            if (quote !== '' && body !== '')
                body = body.replace(/^\s*\[引用\]\s*/, '');
        }
        let forward = '';
        if (parsed.forwardId !== undefined) {
            const expansion = await expandForward(ctx, parsed.forwardId);
            forward = expansion.text;
            body = body.replace('[合并转发]', '').trim();
            if (expansion.media.length > 0) {
                const pending = settings?.pendingImageRef;
                forward = await buildBody(ctx, expansion.text, expansion.media, chatId);
                if (settings !== undefined)
                    settings.pendingImageRef = pending;
            }
        }
        if ((quote !== '' || forward !== '') && body !== '')
            body = '[' + (nickname !== '' ? nickname : userId) + '] ' + body;
        let content = [forward, quote, body].filter(part => part !== '').join('\n');
        const onlyPoke = segments.length === 1 && segments[0]?.type === 'poke';
        const pokeTurn = isPoke || (onlyPoke && content.trim() === '');
        if (voiceTurn)
            content = content.replace(/^\s*\[小爱语音\]\s*/, '');
        if (content.trim() === '' && !pokeTurn) {
            this.log('debug', '消息展开后无有效文本内容，已丢弃: ' + chatId);
            this.trace(chatId, { stage: 'dispatch', ok: false, reason: 'inbound-empty-content' });
            return;
        }
        const replySeq = msg.messageId === '' ? undefined : (this.deps.ledger ?? replyMidLedger).record(chatId, msg.messageId);
        const shortMid = replySeq === undefined ? undefined : formatShortMid(replySeq);
        const restricted = this.deps.policy.isRestricted(msg.target, role);
        const final = composeEnvelope({
            promptStyle: this.cfg.promptStyle, kind, nickname, userId, mentioned, role, restricted, time: msg.time, shortMid,
            voiceTurn, poke: pokeTurn, quoted: quote !== '' && !pokeTurn, content,
        });
        const plain = parsed.media.length === 0 && parsed.replyId === undefined && parsed.forwardId === undefined;
        // 问答/审批答复调用点：plain 消息才试；actions 负责解析并 resolve turn.interactions。
        if (plain) {
            const answerText = stripLeadingBotMention(parsed.text, segments, self, '');
            for (const [hook, reason] of [[this.deps.interceptQuestionAnswer, 'question-answered'], [this.deps.interceptApprovalAnswer, 'approval-answered']]) {
                if (hook === undefined)
                    continue;
                try {
                    if (await hook(chatId, answerText, { userId, role })) {
                        this.trace(chatId, { stage: 'dispatch', ok: true, reason });
                        return;
                    }
                }
                catch (error) {
                    this.log('warn', reason + ' hook failed: ' + describeErr(error));
                }
            }
        }
        const input = {
            text: final, role, userMessage: true, senderId: userId, voiceTurn, steerable: plain,
            ...(nickname !== '' ? { nickname } : {}), ...(msg.messageId !== '' ? { messageId: msg.messageId } : {}), ...(pokeTurn ? { recordTail: false } : {}),
            ...(atBotHit && !isPoke && msg.messageId !== '' ? { reactionMessageId: msg.messageId } : {}),
        };
        await this.dispatchTurn(chatId, input);
    }
    /** 静音中的普通消息（含未 @ 的群消息）：攒进留言队列，到期补投；注入消息照常走。 */
    holdSilentMessage(chatId, msg, settings) {
        if (msg.injected === true)
            return false;
        if (settings?.silentUntil === undefined || settings.silentUntil <= this.now())
            return false;
        const entry = this.silentBacklog.get(chatId);
        if (entry !== undefined)
            entry.events.push(msg);
        else
            this.scheduleSilentBacklog(chatId, settings.silentUntil, [msg]);
        this.log('info', '静音窗口内，留言攒着（到期补投）: ' + chatId);
        this.trace(chatId, { stage: 'dispatch', ok: false, reason: 'inbound-silenced' });
        return true;
    }
    scheduleSilentTimer(fn, ms) {
        if (this.deps.timers !== undefined)
            return this.deps.timers.schedule(fn, ms);
        const timer = setTimeout(fn, ms);
        timer.unref?.();
        return timer;
    }
    cancelSilentTimer(timer) {
        if (this.deps.timers !== undefined) {
            this.deps.timers.cancel(timer);
            return;
        }
        clearTimeout(timer);
    }
    scheduleSilentBacklog(chatId, until, events) {
        const existing = this.silentBacklog.get(chatId);
        if (existing !== undefined)
            this.cancelSilentTimer(existing.timer);
        const timer = this.scheduleSilentTimer(() => { void this.flushSilentBacklog(chatId); }, Math.max(0, until - this.now()) + 1500);
        this.silentBacklog.set(chatId, { events, timer });
    }
    async flushSilentBacklog(chatId) {
        const entry = this.silentBacklog.get(chatId);
        if (entry === undefined)
            return;
        this.silentBacklog.delete(chatId);
        const settings = this.deps.registry?.getSettings(chatId);
        if (settings?.silentUntil !== undefined && settings.silentUntil > this.now()) {
            this.scheduleSilentBacklog(chatId, settings.silentUntil, entry.events);
            return;
        }
        this.log('info', '静音结束，补投留言 ' + entry.events.length + ' 条: ' + chatId);
        for (const event of entry.events) {
            try {
                await this.processMessage(event, true);
            }
            catch (error) {
                this.log('warn', '留言补投失败: ' + describeErr(error));
            }
        }
    }
    // ── 命令识别
    commandParts(text) {
        const normalized = text.replace(/^@\d+\s*/, '');
        const first = (normalized.split(/\s+/, 1)[0] ?? '').trim();
        if (!COMMAND_TOKEN_RE.test(first))
            return null;
        return { rawName: first.slice(1), arg: normalized.slice(first.length).trim() };
    }
    /** 返回 true = 已消费（不再进模型）；false = 当普通消息继续。 */
    async consumeCommand(chatId, text, role, userId, nickname) {
        const parsed = this.commandParts(text);
        if (parsed === null)
            return false;
        const resolved = (this.deps.commandCatalog ?? DEFAULT_COMMAND_CATALOG).resolve(parsed.rawName);
        if (resolved === undefined) {
            if (role !== 'admin' || this.cfg.unknownCommand !== 'intercept')
                return false;
            const command = { known: false, name: parsed.rawName.toLowerCase(), rawName: parsed.rawName, arg: parsed.arg, adminOnly: true, allowed: true, role, chatId, userId, nickname };
            const handled = await this.invokeCommand(command);
            this.trace(chatId, { stage: 'command', ok: handled, reason: handled ? 'unknown-command-intercept' : 'unknown-command-passthrough' });
            return handled;
        }
        const allowed = !resolved.adminOnly || role === 'admin';
        const command = { known: true, name: resolved.name, rawName: parsed.rawName, arg: parsed.arg, adminOnly: resolved.adminOnly, allowed, role, chatId, userId, nickname };
        if (!allowed) {
            this.log('debug', 'slash /' + parsed.rawName + ' (member, silently ignored) for ' + chatId);
            this.trace(chatId, { stage: 'command', ok: true, reason: 'command-blocked-member' });
            return true;
        }
        const handled = await this.invokeCommand(command);
        this.log('debug', 'slash /' + parsed.rawName + ' for ' + chatId + ' -> ' + (handled ? 'handled' : 'declined'));
        this.trace(chatId, { stage: 'command', ok: handled, reason: handled ? 'command-handled' : 'command-declined' });
        return handled;
    }
    async invokeCommand(command) {
        // 未接执行方时：命令也不能漏给模型（已知命令/未知拦截都吞掉），由 bridge/actions 接 onCommand 执行。
        if (this.deps.onCommand === undefined)
            return true;
        try {
            return (await this.deps.onCommand(command)) !== false;
        }
        catch (error) {
            this.log('warn', 'command handler failed for /' + command.rawName + ': ' + describeErr(error));
            return true;
        }
    }
    // ── 去重 / 限流 / 昵称
    /** 去重键 = chat + message_id；再核对 userId 与 event.time（不同人/不同时间同 id 视为新消息）。窗口内全部命中才跳过。 */
    async duplicated(chatId, ids, userId, time) {
        const windowMs = this.cfg.dedupWindowSeconds * 1000;
        if (windowMs <= 0 || ids.length === 0)
            return false;
        await this.dedup.load();
        let allSeen = true;
        for (const id of ids)
            if (!this.dedup.hit(chatId, id, userId, time))
                allSeen = false;
        if (allSeen) {
            this.log('debug', 'dedup hit in ' + chatId + ': 重投窗口内跳过');
            this.trace(chatId, { stage: 'dedup', ok: false, reason: 'inbound-dedup' });
        }
        return allSeen;
    }
    rateLimited(chatId) {
        const limit = this.cfg.rateLimitPerMinute;
        if (limit <= 0)
            return false;
        const now = this.now();
        let state = this.rate.get(chatId);
        if (state === undefined) {
            state = { times: [] };
            this.rate.set(chatId, state);
        }
        state.times = state.times.filter(at => now - at < 60_000);
        if (state.times.length < limit) {
            state.times.push(now);
            return false;
        }
        this.trace(chatId, { stage: 'ratelimit', ok: false, reason: 'inbound-rate-limited' });
        if (state.noticeAt === undefined || now - state.noticeAt >= 60_000) {
            state.noticeAt = now;
            const notice = resolveNoticeText(this.cfg.notices.rateLimited, RATE_LIMIT_NOTICE_TEXT);
            if (notice !== null && this.deps.sendText !== undefined) {
                void this.deps.sendText(chatId, notice, { bubbles: false }).catch(error => { this.log('debug', '限流提示发送失败: ' + describeErr(error)); this.trace(chatId, { stage: 'ratelimit', ok: false, reason: 'rate-notice-failed' }); });
            }
        }
        return true;
    }
    async resolveSenderNickname(chatId, kind, groupId, userId, incoming) {
        const direct = sanitizeNickname(incoming) || sanitizeNickname(this.deps.knownNickname?.(chatId, userId) ?? this.nicknames.get(chatId + '\u0000' + userId) ?? '');
        if (direct !== '')
            return direct;
        try {
            const resolved = this.deps.resolveNickname !== undefined ? await this.deps.resolveNickname(chatId, kind, groupId, userId) : await this.lookupNickname(kind, groupId, userId);
            return sanitizeNickname(resolved);
        }
        catch (error) {
            this.log('debug', '昵称解析失败: ' + describeErr(error));
            return '';
        }
    }
    async lookupNickname(kind, groupId, userId) {
        const uid = Number(userId);
        if (!Number.isFinite(uid) || uid <= 0)
            return '';
        if (kind === 'group') {
            const gid = Number(groupId);
            if (!Number.isFinite(gid) || gid <= 0)
                return '';
            const data = await this.deps.call('get_group_member_info', { group_id: gid, user_id: uid, no_cache: false });
            return typeof data?.card === 'string' && data.card !== '' ? data.card : typeof data?.nickname === 'string' ? data.nickname : '';
        }
        const data = await this.deps.call('get_stranger_info', { user_id: uid });
        return typeof data?.nickname === 'string' ? data.nickname : '';
    }
    rememberNickname(chatId, userId, nickname) {
        this.nicknames.set(chatId + '\u0000' + userId, nickname);
        try {
            this.deps.rememberNickname?.(chatId, userId, nickname);
        }
        catch { /* 昵称缓存失败不影响入站 */ }
    }
    // ── 群聊旁观 / 派发
    async feedBystander(chatId, entry) {
        const settings = this.cfg.bystander;
        if (!settings.enabled)
            return;
        const wakeNames = [...this.deps.policy.wakeNamesFor('admin'), ...this.deps.policy.wakeNamesFor('member')];
        const trigger = this.bystander.feed(chatId, entry, settings, { wakeNames, nowMs: this.now() });
        if (trigger === null)
            return;
        const reviewText = this.bystander.buildReviewText(chatId, this.cfg.promptStyle);
        if (reviewText === null)
            return;
        // 不判忙：忙时由 TurnRunner 排队（bystander 不参与插话）；被 turn 拒绝才不消耗冷却。
        const result = await this.dispatchTurn(chatId, { text: reviewText, role: 'member', userMessage: false, bystander: true, claimUserSource: false, steerable: false, recordTail: false });
        if (result.kind === 'rejected') {
            this.log('debug', '旁观触发未投出（' + (result.reason ?? 'rejected') + '）: ' + chatId);
            this.trace(chatId, { stage: 'bystander', ok: false, reason: 'bystander-dispatch-rejected: ' + (result.reason ?? '') });
            return;
        }
        this.bystander.markDispatched(chatId, settings, this.now());
        this.log('info', '旁观回顾回合 (' + trigger + '): ' + chatId + ' [' + result.kind + ']');
        this.trace(chatId, { stage: 'bystander', ok: true, reason: trigger, data: { kind: result.kind } });
    }
    /** 交回合：先按 ambient 桶注入「你不在的时候」（认不出信封就留着下次带），立即返回，不等回合空闲。 */
    async dispatchTurn(chatId, input) {
        let text = input.text;
        const lines = this.ambient.get(chatId);
        if (lines.length > 0) {
            const injected = injectAmbientBlock(text, lines);
            if (injected !== null) {
                this.ambient.drain(chatId);
                text = injected;
            }
        }
        let result;
        try {
            result = await this.deps.turn.dispatch(chatId, { ...input, text });
        }
        catch (error) {
            this.log('warn', 'turn dispatch failed for ' + chatId + ': ' + describeErr(error));
            result = { kind: 'rejected', reason: 'dispatch-failed' };
        }
        this.trace(chatId, { stage: 'dispatch', ok: result.kind !== 'rejected', reason: result.kind + (result.reason !== undefined ? ':' + result.reason : ''), data: { role: input.role } });
        this.log(result.kind === 'rejected' ? 'warn' : 'info', 'inbound dispatch ' + chatId + ': ' + result.kind + (result.reason !== undefined ? ' (' + result.reason + ')' : ''));
        return result;
    }
    expandContext(chatId, settings) {
        return { call: (action, params) => this.deps.call(action, params), media: this.deps.media, transcriber: this.deps.transcriber, gifFramesEnabled: this.cfg.gifFramesEnabled,
            inboundFileMaxBytes: this.cfg.inboundFileMaxBytes, promptStyle: this.cfg.promptStyle, ...(settings !== undefined ? { settings } : {}),
            log: (level, message) => this.log(level, message), trace: event => this.trace(chatId, event) };
    }
    trace(chatId, event) { try {
        this.deps.trace?.(chatId, event);
    }
    catch { /* trace 失败不影响入站 */ } }
    log(level, message) { this.deps.log(level, message); }
}
