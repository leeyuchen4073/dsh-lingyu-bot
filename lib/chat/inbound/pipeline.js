import { normalizeMessageSnapshot } from '../../onebot/normalize.js';
import { parseTarget } from '../../onebot/types.js';
import { COMMAND_SPECS } from '../../shared/command-specs.js';
import { TRACE_REASONS } from '../../shared/trace-texts.js';
import { formatShortMid, replyMidLedger } from '../reply-mid.js';
import { noteSeen, replayMissedMessages, SeenChatStore } from '../session/startup-replay.js';
import { describeError } from '../session/chat.js';
import { resolveNoticeText } from '../turn/notices.js';
import { CARD_PENDING_NOTICE, DEFAULT_NOTICE_TEXTS } from '../../shared/notice-texts.js';
import { AmbientStore, ambientLineForNotice, injectAmbientBlock } from './ambient.js';
import { BystanderTracker } from './bystander.js';
import { DedupStore } from './dedup.js';
import { buildBody, expandForward, expandQuote, isCrossChatQuote } from './expand.js';
import { composeEnvelope, sanitizeNickname } from './format.js';
import { detectExplicitMention, detectMention, detectWakeName, numericReplyId, parseInbound, stripLeadingBotMention } from './parse.js';
import { PokeHandler } from './poke.js';
import { InboundQueue } from './queue.js';
function resolveInboundConfig(raw) {
    return {
        stateDir: raw.stateDir,
        promptStyle: raw.promptStyle,
        botQQ: raw.botQQ,
        ignoreSelf: raw.ignoreSelf,
        requireMention: raw.requireMention,
        replyCountsAsMention: raw.replyCountsAsMention,
        atAllCountsAsMention: raw.atAllCountsAsMention,
        unknownCommand: raw.unknownCommand,
        gifFramesEnabled: raw.gifFramesEnabled,
        gifFramesColumns: raw.gifFramesColumns,
        gifFramesRows: raw.gifFramesRows,
        queueEnabled: raw.inboxQueueEnabled,
        mergeEnabled: raw.inboundMergeEnabled,
        mergeWindowMs: raw.inboxQueueDelayMs,
        mergeMaxWaitMs: raw.inboxQueueMaxWaitMs,
        rateLimitPerMinute: raw.rateLimitPerMinute,
        dedupWindowSeconds: raw.dedupWindowSeconds,
        bystander: {
            enabled: raw.bystanderEnabled,
            capacity: raw.bystanderCapacity,
            topics: [...raw.bystanderTopics],
            cooldownMinutes: raw.bystanderCooldownMinutes,
            dailyLimit: raw.bystanderDailyLimit,
        },
        inboundFileMaxBytes: raw.inboundFileMaxBytes,
        notices: raw.notices,
    };
}
export const DEFAULT_INBOUND_COMMANDS = COMMAND_SPECS.map(spec => spec.name);
export const DEFAULT_COMMAND_CATALOG = {
    resolve(name) {
        const raw = name.trim().toLowerCase();
        const spec = COMMAND_SPECS.find(item => item.name === raw || ('aliases' in item && item.aliases.some(alias => alias === raw)));
        return spec === undefined ? undefined : { name: spec.name, adminOnly: true };
    },
};
export const DEDUP_MAX_ENTRIES = 4096;
export const RATE_LIMIT_NOTICE_TEXT = DEFAULT_NOTICE_TEXTS.rateLimited;
const COMMAND_TOKEN_RE = /^\/[A-Za-z][A-Za-z0-9_-]*$/;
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
    timers;
    dedup;
    rate = new Map();
    replaying = false;
    constructor(deps) {
        this.deps = deps;
        this.now = deps.now ?? (() => Date.now());
        this.cfg = resolveInboundConfig(deps.config);
        this.timers = deps.timers ?? {
            schedule: (fn, ms) => {
                const t = setTimeout(fn, ms);
                t.unref?.();
                return t;
            },
            cancel: handle => clearTimeout(handle),
        };
        this.pokes = new PokeHandler({
            selfId: () => this.selfIdOf(),
            now: this.now,
            log: (level, message) => this.log(level, message),
        });
        const log = (level, message) => this.deps.log(level, message);
        this.seenOwned = deps.seen === undefined;
        this.seen = deps.seen ?? new SeenChatStore({ stateDir: this.cfg.stateDir, log, now: this.now });
        this.dedup = new DedupStore({
            stateDir: this.cfg.stateDir,
            windowMs: Math.max(0, this.cfg.dedupWindowSeconds) * 1000,
            maxEntries: DEDUP_MAX_ENTRIES,
            now: this.now,
            log,
        });
        this.queue = new InboundQueue({
            log,
            deliver: event => this.processMessage(event),
            mergeEnabled: this.cfg.mergeEnabled,
            mergeWindowMs: this.cfg.mergeWindowMs,
            mergeMaxWaitMs: this.cfg.mergeMaxWaitMs,
            timers: this.timers,
            now: this.now,
        });
    }
    applyConfig(raw) {
        this.cfg = resolveInboundConfig(raw);
        this.queue.applyConfig({
            mergeEnabled: this.cfg.mergeEnabled,
            mergeWindowMs: this.cfg.mergeWindowMs,
            mergeMaxWaitMs: this.cfg.mergeMaxWaitMs,
        });
        this.dedup.applyConfig(Math.max(0, this.cfg.dedupWindowSeconds) * 1000);
    }
    async handleEvent(event, opts = {}) {
        if (event.type === 'notice') {
            await this.handleNotice(event);
            return;
        }
        this.noteSeenEvent(event);
        await this.enqueue({
            ...event,
            injected: opts.injected === true,
            trusted: opts.trusted === true,
            agentInjected: opts.agent === true,
        });
    }
    async replayMissed() {
        if (this.replaying)
            return 0;
        const selfId = this.selfIdOf();
        if (selfId === '') {
            this.log('debug', '启动期回补跳过：还没拿到 self id');
            return 0;
        }
        this.replaying = true;
        try {
            const seen = await this.ensureSeen();
            return await replayMissedMessages({
                seen,
                selfId,
                call: (action, params) => this.deps.call(action, params),
                dispatch: event => {
                    noteSeen(seen, event, this.now());
                    void this.handleEvent(event).catch(error => this.log('debug', '回补消息处理失败：' + describeError(error)));
                },
                now: this.now(),
                log: (level, message) => this.log(level, message),
            });
        }
        catch (error) {
            this.log('warn', '启动期回补失败：' + describeError(error));
            return 0;
        }
        finally {
            this.replaying = false;
        }
    }
    async stop() {
        for (const entry of this.silentBacklog.values())
            this.timers.cancel(entry.timer);
        this.silentBacklog.clear();
        this.queue.stop();
        try {
            await this.dedup.stop();
        }
        catch (error) {
            this.log('warn', 'chat-dedup flush failed: ' + describeError(error));
        }
        if (this.seenOwned) {
            try {
                await this.ensureSeen();
                await this.seen.stop();
            }
            catch (error) {
                this.log('warn', 'chat-seen flush failed: ' + describeError(error));
            }
        }
        this.log('info', 'inbound stopped');
    }
    async enqueue(event) {
        if (this.cfg.queueEnabled)
            return this.queue.push(event);
        return this.processMessage({ ...event, messageIds: event.messageId === '' ? [] : [event.messageId] });
    }
    noteSeenEvent(event) {
        if (event.messageId.startsWith('poke-'))
            return;
        this.ensureSeen()
            .then(seen => noteSeen(seen, event, this.now()))
            .catch(error => this.log('debug', 'chat-seen note failed: ' + describeError(error)));
    }
    ensureSeen() {
        this.seenLoad ??= this.seen.load().catch(error => {
            this.log('debug', 'chat-seen load failed: ' + describeError(error));
        });
        return this.seenLoad.then(() => this.seen);
    }
    selfIdOf(fallback = '') {
        return this.deps.selfId() || fallback || this.cfg.botQQ;
    }
    async handleNotice(notice) {
        if (notice.kind === 'poke') {
            await this.handlePoke(notice);
            return;
        }
        const self = this.selfIdOf(notice.selfId);
        const line = ambientLineForNotice(notice, self);
        if (line === null)
            return;
        this.ambient.push(notice.target, line);
        this.trace(notice.target, { stage: 'ambient', ok: true, reason: TRACE_REASONS[notice.kind] });
    }
    async handlePoke(notice) {
        const outcome = this.pokes.handle(notice);
        if (outcome === null)
            return;
        if (outcome.ambient !== undefined) {
            this.ambient.push(notice.target, outcome.ambient);
            this.trace(notice.target, { stage: 'ambient', ok: true, reason: TRACE_REASONS.poke });
            if (this.deps.history !== undefined && this.deps.policy.admit(notice.target, notice.userId).allowed) {
                this.recordHistory(notice.target, notice.userId, notice.nickname, '[戳一戳]', notice.time);
            }
        }
        if (outcome.pseudo !== undefined) {
            this.log('debug', '戳一戳伪消息: ' + notice.target);
            await this.enqueue(outcome.pseudo);
        }
    }
    recordHistory(chatId, userId, nickname, text, time, messageId) {
        this.deps.history?.record({
            chatId,
            role: 'user',
            userId,
            name: nickname !== undefined && nickname !== '' ? nickname : userId,
            text,
            ...(messageId !== undefined && messageId !== '' ? { messageId } : {}),
            ...(time !== undefined && time > 0 ? { ts: Math.round(time * 1000) } : {}),
        });
    }
    recordInboundMessage(chatId, msg, parsedText, isPoke, trusted, injected, userId, self) {
        if (trusted || injected || userId === self || this.deps.history === undefined)
            return;
        const body = isPoke ? '[戳一戳]' : parsedText;
        if (body !== '' && !body.startsWith('/'))
            this.recordHistory(chatId, userId, msg.nickname, body, msg.time, msg.messageId);
    }
    async resolveMention(parsed, segments, context) {
        const { chatId, kind, self, role, trusted, agentInjected } = context;
        const mentionOpts = { reply: this.cfg.replyCountsAsMention, atAll: this.cfg.atAllCountsAsMention };
        const hasReply = (segments ?? []).some(seg => seg.type === 'reply');
        const explicitMention = detectExplicitMention(segments, self, '', mentionOpts.atAll);
        const anyReplyWake = mentionOpts.reply && hasReply;
        const atBotHit = kind === 'group' && detectExplicitMention(segments, self, '', false);
        let mentioned = anyReplyWake || detectMention(segments, self, '', { atAll: mentionOpts.atAll });
        if ((trusted || agentInjected) && kind === 'group')
            mentioned = true;
        let verifiedQuote;
        let mentionDropReason = TRACE_REASONS.inboundUnmentioned;
        let wakeNameHit = false;
        if (kind === 'group' && !mentioned) {
            const wakeNames = this.deps.policy.wakeNamesFor(role);
            if (wakeNames.length > 0 && detectWakeName(parsed.text, wakeNames)) {
                wakeNameHit = true;
                this.trace(chatId, {
                    stage: 'mention',
                    ok: true,
                    reason: TRACE_REASONS.inboundWakeName,
                    data: { names: [...wakeNames], textLen: parsed.text.length, role },
                });
            }
        }
        if (kind === 'group'
            && !trusted
            && !agentInjected
            && (this.cfg.requireMention || this.cfg.bystander.enabled)
            && !wakeNameHit
            && !anyReplyWake
            && !explicitMention) {
            mentioned = false;
            if (self !== '' && parsed.replyId !== undefined) {
                const numeric = numericReplyId(parsed.replyId);
                if (numeric === undefined) {
                    mentionDropReason = TRACE_REASONS.quoteInvalidId;
                }
                else {
                    try {
                        const data = await this.deps.call('get_msg', { message_id: numeric });
                        if (isCrossChatQuote(chatId, data, self)) {
                            verifiedQuote = undefined;
                            mentioned = false;
                            mentionDropReason = TRACE_REASONS.inboundReplyCrossChat;
                            this.log('warn', '引用消息归属与当前聊天不一致，已拒绝跨聊唤醒: chat=' + chatId + ' id=' + parsed.replyId);
                        }
                        else {
                            verifiedQuote = data;
                            const snap = normalizeMessageSnapshot(data);
                            const author = snap?.userId ?? '';
                            mentioned = author === self;
                            if (data === null || data === undefined || snap === undefined) {
                                mentionDropReason = TRACE_REASONS.inboundReplyLookupFailed;
                            }
                            else if (author === '') {
                                mentionDropReason = TRACE_REASONS.inboundReplyAuthorUnknown;
                            }
                            else if (!mentioned) {
                                mentionDropReason = TRACE_REASONS.inboundReplyOtherAuthor;
                            }
                        }
                    }
                    catch (error) {
                        mentionDropReason = TRACE_REASONS.inboundReplyLookupFailed;
                        this.log('debug', '引用作者校验失败，未唤醒机器人: ' + describeError(error));
                    }
                }
            }
        }
        return { mentioned, wakeNameHit, verifiedQuote, mentionDropReason, atBotHit };
    }
    async composeContent(ctx, parsed, context) {
        const { chatId, nickname, userId, settings, verifiedQuote, segments, isPoke } = context;
        const body = await buildBody(ctx, parsed.text, parsed.media, chatId);
        let quote = { text: '', fallback: '' };
        if (parsed.replyId !== undefined) {
            quote = await expandQuote(ctx, parsed.replyId, verifiedQuote, chatId);
            if (quote.text !== '' && body.content !== '')
                body.content = body.content.replace(/^\s*\[引用\]\s*/, '');
            if (quote.fallback !== '' && body.fallback !== '')
                body.fallback = body.fallback.replace(/^\s*\[引用\]\s*/, '');
        }
        let forward = { content: '', fallback: '' };
        if (parsed.forwardId !== undefined) {
            const expansion = await expandForward(ctx, parsed.forwardId);
            forward = { content: expansion.text, fallback: expansion.text };
            body.content = body.content.replace('[合并转发]', '').trim();
            body.fallback = body.fallback.replace('[合并转发]', '').trim();
            if (expansion.media.length > 0) {
                const pending = settings?.pendingImageRef;
                forward = await buildBody(ctx, expansion.text, expansion.media, chatId, 'forward');
                if (settings !== undefined)
                    settings.pendingImageRef = pending;
            }
        }
        const combine = (forwardText, quoteText, bodyText) => {
            const bodyPart = (quoteText !== '' || forwardText !== '') && bodyText !== ''
                ? '[' + (nickname !== '' ? nickname : userId) + '] ' + bodyText
                : bodyText;
            return [forwardText, quoteText, bodyPart].filter(part => part !== '').join('\n');
        };
        const content = combine(forward.content, quote.text, body.content);
        const fallbackContent = combine(forward.fallback, quote.fallback, body.fallback);
        const onlyPoke = segments.length === 1 && segments[0]?.type === 'poke';
        const pokeTurn = isPoke || (onlyPoke && content.trim() === '');
        if (content.trim() === '' && (ctx.images?.length ?? 0) === 0 && !pokeTurn) {
            this.log('debug', '消息展开后无有效文本内容，已丢弃: ' + chatId);
            this.trace(chatId, { stage: 'dispatch', ok: false, reason: TRACE_REASONS.inboundEmptyContent });
            return null;
        }
        return { content, fallbackContent, quote: quote.text, pokeTurn };
    }
    async tryAnswerHooks(chatId, parsed, segments, self, userId, role) {
        const plain = parsed.media.length === 0 && parsed.replyId === undefined && parsed.forwardId === undefined;
        if (!plain)
            return false;
        const answerText = stripLeadingBotMention(parsed.text, segments, self, '');
        for (const [hook, reason] of [
            [this.deps.interceptQuestionAnswer, 'question-answered'],
            [this.deps.interceptApprovalAnswer, 'approval-answered'],
        ]) {
            if (hook === undefined)
                continue;
            try {
                if (await hook(chatId, answerText, { userId, role })) {
                    this.trace(chatId, { stage: 'dispatch', ok: true, reason });
                    return true;
                }
            }
            catch (error) {
                this.log('warn', reason + ' hook failed: ' + describeError(error));
            }
        }
        return false;
    }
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
        const self = this.selfIdOf(msg.selfId);
        if (this.cfg.ignoreSelf && self !== '' && userId === self) {
            this.log('debug', '机器人自己的消息已忽略: ' + chatId);
            this.trace(chatId, { stage: 'self', ok: false, reason: TRACE_REASONS.inboundSelf });
            return;
        }
        const trusted = msg.trusted === true;
        const agentInjected = msg.agentInjected === true;
        const admission = trusted
            ? { allowed: true, role: 'admin' }
            : agentInjected
                ? { allowed: true, role: 'member' }
                : this.deps.policy.admit(msg.target, userId);
        if (!admission.allowed) {
            this.log('debug', '入站被策略拒绝 (' + admission.reason + '): ' + chatId);
            this.trace(chatId, {
                stage: 'whitelist',
                ok: false,
                reason: admission.reason === 'dm-blocked'
                    ? TRACE_REASONS.inboundDmBlocked
                    : admission.reason === 'group-blocked'
                        ? TRACE_REASONS.inboundGroupBlocked
                        : TRACE_REASONS.invalidTarget,
            });
            return;
        }
        const role = admission.role;
        const parsed = parseInbound(segments);
        const isPoke = msg.messageId.startsWith('poke-');
        const injected = msg.injected === true;
        this.recordInboundMessage(chatId, msg, parsed.text, isPoke, trusted, injected, userId, self);
        const { mentioned, wakeNameHit, verifiedQuote, mentionDropReason, atBotHit } = await this.resolveMention(parsed, segments, { chatId, kind, self, role, trusted, agentInjected });
        if (kind === 'group' && !mentioned && !wakeNameHit && (this.cfg.requireMention || (this.cfg.bystander.enabled && this.commandParts(parsed.text) === null))) {
            if (this.cfg.requireMention) {
                this.log('debug', mentionDropReason + ': ' + chatId);
                this.trace(chatId, { stage: 'mention', ok: false, reason: mentionDropReason });
            }
            if (this.holdSilentMessage(chatId, msg, this.deps.registry?.getSettings(chatId)))
                return;
            await this.feedBystander(chatId, { seq: msg.messageId, time: msg.time, userId, nickname: msg.nickname, text: parsed.text });
            return;
        }
        const nickname = await this.resolveSenderNickname(chatId, kind, groupId, userId, msg.nickname);
        if (nickname !== '')
            this.rememberNickname(chatId, userId, nickname);
        const settings = this.deps.registry?.getSettings(chatId);
        if (this.deps.registry?.sweepIdleChats !== undefined) {
            try {
                await this.deps.registry.sweepIdleChats();
            }
            catch (error) {
                this.log('warn', 'sweepIdleChats failed: ' + describeError(error));
            }
        }
        void this.deps.media.cleanupExpired().catch(error => this.log('debug', 'media cleanup failed: ' + describeError(error)));
        if (settings !== undefined)
            for (const ref of parsed.media)
                if (ref.kind === 'image')
                    settings.pendingImageRef = ref;
        if (await this.consumeCommand(chatId, parsed.text, role, userId, nickname))
            return;
        if (this.holdSilentMessage(chatId, msg, settings))
            return;
        if (this.rateLimited(chatId))
            return;
        const ctx = this.expandContext(chatId, settings);
        const composed = await this.composeContent(ctx, parsed, {
            chatId, nickname, userId, settings, verifiedQuote, segments, isPoke,
        });
        if (composed === null)
            return;
        const { content, fallbackContent, quote, pokeTurn } = composed;
        const images = [...new Map((ctx.images ?? []).map(image => [image.path, image])).values()];
        const directImages = images.filter(image => image.source === 'message');
        const imageNote = directImages.length === 1
            ? (directImages[0].animated === true ? '发来一张动图' : '发来一张图')
            : directImages.length > 1 ? '发来' + directImages.length + '张图' : '';
        const replySeq = msg.messageId === '' || injected || isPoke ? undefined : (this.deps.ledger ?? replyMidLedger).record(chatId, msg.messageId);
        const shortMid = replySeq === undefined ? undefined : formatShortMid(replySeq);
        const restricted = this.deps.policy.isRestricted(msg.target, role);
        const envelope = {
            promptStyle: this.cfg.promptStyle,
            kind,
            nickname,
            userId,
            mentioned,
            role,
            restricted,
            time: msg.time,
            shortMid,
            poke: pokeTurn,
            quoted: quote !== '' && !pokeTurn,
            injected,
            ...(typeof msg.injectFrom === 'string' && msg.injectFrom !== '' ? { injectFrom: msg.injectFrom } : {}),
            ...(imageNote !== '' ? { imageNote } : {}),
        };
        const final = composeEnvelope({ ...envelope, content });
        const fallbackFinal = fallbackContent !== content ? composeEnvelope({ ...envelope, content: fallbackContent }) : final;
        if (await this.tryAnswerHooks(chatId, parsed, segments, self, userId, role))
            return;
        if (!injected && !agentInjected && this.deps.pendingCard?.(chatId) === true && this.deps.sendText !== undefined) {
            try {
                await this.deps.sendText(chatId, CARD_PENDING_NOTICE, { bubbles: false });
            }
            catch (error) {
                this.log('warn', '卡片等待提示发送失败 (' + chatId + '): ' + describeError(error));
            }
        }
        const input = {
            text: final,
            ...(fallbackFinal !== final ? { fallbackText: fallbackFinal } : {}),
            ...(images.length > 0 ? { images } : {}),
            role,
            userMessage: true,
            fromRealUser: !injected && !agentInjected,
            ...(trusted && (injected || agentInjected) ? { sourceUser: true } : {}),
            senderId: userId,
            steerable: true,
            ...(nickname !== '' ? { nickname } : {}),
            ...(msg.messageId !== '' ? { messageId: msg.messageId } : {}),
            ...(pokeTurn ? { recordTail: false } : {}),
            ...(atBotHit && !isPoke && msg.messageId !== '' ? { reactionMessageId: msg.messageId } : {}),
        };
        await this.dispatchTurn(chatId, input);
    }
    holdSilentMessage(chatId, msg, settings) {
        if (msg.trusted === true)
            return false;
        if (settings?.silentUntil === undefined || settings.silentUntil <= this.now())
            return false;
        const entry = this.silentBacklog.get(chatId);
        if (entry !== undefined)
            entry.events.push(msg);
        else
            this.scheduleSilentBacklog(chatId, settings.silentUntil, [msg]);
        this.log('info', '静音窗口内，留言攒着（到期补投）: ' + chatId);
        this.trace(chatId, { stage: 'dispatch', ok: false, reason: TRACE_REASONS.inboundSilenced });
        return true;
    }
    scheduleSilentBacklog(chatId, until, events) {
        const existing = this.silentBacklog.get(chatId);
        if (existing !== undefined)
            this.timers.cancel(existing.timer);
        const timer = this.timers.schedule(() => {
            void this.flushSilentBacklog(chatId);
        }, Math.max(0, until - this.now()) + 1500);
        this.silentBacklog.set(chatId, { events, timer });
    }
    refreshSilentBacklog(chatId) {
        const entry = this.silentBacklog.get(chatId);
        if (entry === undefined)
            return;
        const until = this.deps.registry?.getSettings(chatId).silentUntil;
        if (until === undefined || until <= this.now()) {
            void this.flushSilentBacklog(chatId);
            return;
        }
        this.scheduleSilentBacklog(chatId, until, entry.events);
    }
    async flushSilentBacklog(chatId) {
        const entry = this.silentBacklog.get(chatId);
        if (entry === undefined)
            return;
        this.timers.cancel(entry.timer);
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
                this.log('warn', '留言补投失败: ' + describeError(error));
            }
        }
    }
    commandParts(text) {
        const normalized = text.replace(/^@\d+\s*/, '');
        const first = (normalized.split(/\s+/, 1)[0] ?? '').trim();
        if (!COMMAND_TOKEN_RE.test(first))
            return null;
        return { rawName: first.slice(1), arg: normalized.slice(first.length).trim() };
    }
    async consumeCommand(chatId, text, role, userId, nickname) {
        const parsed = this.commandParts(text);
        if (parsed === null)
            return false;
        const resolved = (this.deps.commandCatalog ?? DEFAULT_COMMAND_CATALOG).resolve(parsed.rawName);
        if (resolved === undefined) {
            if (role !== 'admin' || this.cfg.unknownCommand !== 'intercept')
                return false;
            const command = {
                known: false,
                name: parsed.rawName.toLowerCase(),
                rawName: parsed.rawName,
                arg: parsed.arg,
                adminOnly: true,
                allowed: true,
                role,
                chatId,
                userId,
                nickname,
            };
            const handled = await this.invokeCommand(command);
            this.trace(chatId, {
                stage: 'command',
                ok: handled,
                reason: handled ? TRACE_REASONS.unknownCommandIntercept : TRACE_REASONS.unknownCommandPassthrough,
            });
            return handled;
        }
        const allowed = !resolved.adminOnly || role === 'admin';
        const command = {
            known: true,
            name: resolved.name,
            rawName: parsed.rawName,
            arg: parsed.arg,
            adminOnly: resolved.adminOnly,
            allowed,
            role,
            chatId,
            userId,
            nickname,
        };
        if (!allowed) {
            this.log('debug', 'slash /' + parsed.rawName + ' (member, silently ignored) for ' + chatId);
            this.trace(chatId, { stage: 'command', ok: true, reason: TRACE_REASONS.commandBlockedMember });
            return true;
        }
        const handled = await this.invokeCommand(command);
        this.log('debug', 'slash /' + parsed.rawName + ' for ' + chatId + ' -> ' + (handled ? 'handled' : 'declined'));
        this.trace(chatId, { stage: 'command', ok: handled, reason: handled ? TRACE_REASONS.commandHandled : TRACE_REASONS.commandDeclined });
        return handled;
    }
    async invokeCommand(command) {
        if (this.deps.onCommand === undefined)
            return true;
        try {
            return (await this.deps.onCommand(command)) !== false;
        }
        catch (error) {
            this.log('warn', 'command handler failed for /' + command.rawName + ': ' + describeError(error));
            return true;
        }
    }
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
            this.trace(chatId, { stage: 'dedup', ok: false, reason: TRACE_REASONS.inboundDedup });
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
        this.trace(chatId, { stage: 'ratelimit', ok: false, reason: TRACE_REASONS.inboundRateLimited });
        if (state.noticeAt === undefined || now - state.noticeAt >= 60_000) {
            state.noticeAt = now;
            const notice = resolveNoticeText(this.cfg.notices.rateLimited, RATE_LIMIT_NOTICE_TEXT);
            if (notice !== null && this.deps.sendText !== undefined) {
                void this.deps.sendText(chatId, notice, { bubbles: false }).catch(error => {
                    this.log('debug', '限流提示发送失败: ' + describeError(error));
                    this.trace(chatId, { stage: 'ratelimit', ok: false, reason: TRACE_REASONS.inboundRateNoticeFailed });
                });
            }
        }
        return true;
    }
    async resolveSenderNickname(chatId, kind, groupId, userId, incoming) {
        const direct = sanitizeNickname(incoming)
            || sanitizeNickname(this.deps.knownNickname?.(chatId, userId) || this.nicknames.get(chatId + '\u0000' + userId) || '');
        if (direct !== '')
            return direct;
        try {
            const resolved = this.deps.resolveNickname !== undefined
                ? await this.deps.resolveNickname(chatId, kind, groupId, userId)
                : await this.lookupNickname(kind, groupId, userId);
            return sanitizeNickname(resolved);
        }
        catch (error) {
            this.log('debug', '昵称解析失败: ' + describeError(error));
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
        catch {
            /* 昵称缓存失败不影响入站 */
        }
    }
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
        const result = await this.dispatchTurn(chatId, {
            text: reviewText,
            role: 'member',
            userMessage: false,
            bystander: true,
            steerable: false,
            recordTail: false,
        });
        if (result.kind === 'rejected') {
            this.log('debug', '旁观触发未投出（' + (result.reason ?? 'rejected') + '）: ' + chatId);
            this.trace(chatId, {
                stage: 'bystander',
                ok: false,
                reason: TRACE_REASONS.bystanderDispatchRejected + '：' + (result.reason ?? ''),
            });
            return;
        }
        this.bystander.markDispatched(chatId, this.now());
        this.log('info', '旁观回顾回合 (' + trigger + '): ' + chatId + ' [' + result.kind + ']');
        this.trace(chatId, { stage: 'bystander', ok: true, reason: TRACE_REASONS[trigger], data: { kind: result.kind } });
    }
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
            this.log('warn', 'turn dispatch failed for ' + chatId + ': ' + describeError(error));
            result = { kind: 'rejected', reason: 'dispatch-failed' };
        }
        this.trace(chatId, {
            stage: 'dispatch',
            ok: result.kind !== 'rejected',
            reason: TRACE_REASONS[result.kind] + (result.reason !== undefined ? '：' + result.reason : ''),
            data: { role: input.role },
        });
        this.log(result.kind === 'rejected' ? 'warn' : 'info', 'inbound dispatch ' + chatId + ': ' + result.kind + (result.reason !== undefined ? ' (' + result.reason + ')' : ''));
        return result;
    }
    expandContext(chatId, settings) {
        return {
            call: (action, params) => this.deps.call(action, params),
            images: [],
            media: this.deps.media,
            transcriber: this.deps.transcriber,
            gifFramesEnabled: this.cfg.gifFramesEnabled,
            gifFramesColumns: this.cfg.gifFramesColumns,
            gifFramesRows: this.cfg.gifFramesRows,
            inboundFileMaxBytes: this.cfg.inboundFileMaxBytes,
            promptStyle: this.cfg.promptStyle,
            selfId: this.selfIdOf(),
            ...(settings !== undefined ? { settings } : {}),
            log: (level, message) => this.log(level, message),
            trace: event => this.trace(chatId, event),
        };
    }
    trace(chatId, event) {
        try {
            this.deps.trace?.(chatId, event);
        }
        catch {
            /* trace 失败不影响入站 */
        }
    }
    log(level, message) {
        this.deps.log(level, message);
    }
}
