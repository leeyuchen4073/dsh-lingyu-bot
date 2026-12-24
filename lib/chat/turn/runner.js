/** 回合块（TurnRunner）。 */
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { TRACE_REASONS } from '../../shared/trace-texts.js';
import { parseTarget } from '../../onebot/types.js';
import { failureRefSuffix } from '../../shared/ref.js';
import { takeInitiativeCommands } from '../../shared/initiative-command.js';
import { isSilenceText, textOfContentBlocks } from '../outbound/text.js';
import { describeError } from '../session/chat.js';
import { ChatSessionError } from '../session/session-errors.js';
import { DeferredDelivery } from './deferred.js';
import { InterimTracker } from './interim.js';
import { InteractionStore } from './interaction.js';
import { BLOCKED_NOTICE_TEXT, ERROR_NOTICE_PREFIX, QUEUE_NOTICE_TEXT, STEER_ACCEPTED_NOTICE, resolveNoticeText } from './notices.js';
function imageMediaType(path) {
    switch (extname(path).toLowerCase()) {
        case '.png': return 'image/png';
        case '.jpg':
        case '.jpeg': return 'image/jpeg';
        case '.webp': return 'image/webp';
        case '.gif': return 'image/gif';
        default: return undefined;
    }
}
const VOICE_TURN_PREFIX = '[小爱语音]';
const isVoiceTurnText = (text) => text.trimStart().startsWith(VOICE_TURN_PREFIX);
const RECENT_QQ_MS = 120_000;
const interimFieldsOf = (cfg) => ({ interimRecallMs: cfg.interimRecallMs, interimRecall: cfg.interimRecall, promptStyle: cfg.promptStyle });
const deferredFieldsOf = (cfg) => ({ stateDir: cfg.stateDir, timeoutMs: cfg.deferredTimeoutMs, notices: cfg.notices });
export class TurnRunner {
    deps;
    cfg;
    interimConfig;
    deferredCtx;
    interim;
    deferred;
    interactions;
    runtimes = new Map();
    now;
    off;
    stopping = false;
    constructor(deps) {
        this.deps = deps;
        this.now = deps.now ?? (() => Date.now());
        this.cfg = deps.config;
        this.interimConfig = { ...interimFieldsOf(this.cfg), ...(deps.interimTiming ?? {}) };
        this.interim = new InterimTracker({
            sendReply: (chatId, text, options) => this.sendTurnReply(chatId, text, options),
            chainTail: chatId => deps.outbound.chainTail(chatId),
            effectiveInterim: chatId => this.effectiveInterim(chatId),
            recallMessage: deps.deleteMessage,
            config: this.interimConfig,
            log: deps.log, now: deps.now, schedule: deps.schedule, cancel: deps.cancel,
        });
        this.deferredCtx = {
            sendReply: (chatId, text, options, voice) => this.sendDeferredReply(chatId, text, options, voice),
            isTurnRunning: chatId => this.isBusy(chatId),
            takePendingText: chatId => this.interim.takePendingText(chatId),
            log: deps.log, trace: deps.trace,
            ...deferredFieldsOf(this.cfg), isStopping: () => this.stopping || deps.isStopping?.() === true,
        };
        this.deferred = new DeferredDelivery(this.deferredCtx, { now: deps.now, schedule: deps.schedule, cancel: deps.cancel, sleep: deps.sleep });
        this.interactions = new InteractionStore({ log: deps.log, now: deps.now, schedule: deps.schedule, cancel: deps.cancel });
    }
    applyConfig(config) {
        this.cfg = config;
        Object.assign(this.interimConfig, interimFieldsOf(this.cfg));
        Object.assign(this.deferredCtx, deferredFieldsOf(this.cfg));
        if (this.cfg.chatTailsEnabled)
            this.deps.tails?.preload();
    }
    async start() {
        this.stopping = false;
        await this.deps.registry.start();
        if (this.off === undefined)
            this.off = this.deps.sessionEvents.on('session/event', (session, event) => this.onSessionEvent(session, event));
        if (this.cfg.chatTailsEnabled)
            this.deps.tails?.preload();
        await this.deferred.loadPersisted();
        this.log('info', 'turn runner started');
    }
    async stopAll() {
        this.stopping = true;
        if (this.off !== undefined) {
            try {
                this.off();
            }
            catch { /* 退订失败不影响停止 */ }
            this.off = undefined;
        }
        this.interim.stopAll();
        this.deferred.stopAll();
        this.interactions.stop();
        for (const runtime of this.runtimes.values())
            this.clearRuntime(runtime);
        this.runtimes.clear();
        for (const session of this.deps.registry.chats.values())
            session.activeTurnRole = 'member';
        this.log('info', 'turn runner stopped');
    }
    isBusy(chatId) { return this.runtimes.get(chatId)?.active === true || this.deps.registry.getSession(chatId)?.agent.status === 'running'; }
    activeTurnRole(chatId) { const runtime = this.runtimes.get(chatId); return runtime?.active === true ? runtime.role : undefined; }
    async dispatch(chatId, input) {
        if (this.stopping || this.deps.isStopping?.() === true)
            return { kind: 'rejected', reason: 'stopping' };
        const raw = typeof input.text === 'string' ? input.text : '';
        if (raw.trim() === '')
            return { kind: 'rejected', reason: 'empty' };
        let session;
        try {
            session = await this.deps.registry.ensureSession(chatId, input.nickname ?? '');
        }
        catch (error) {
            const reason = error instanceof ChatSessionError ? error.code : 'ensure-failed';
            this.log('warn', 'turn dispatch: ensureSession failed for ' + chatId + ': ' + describeError(error));
            this.trace(chatId, { stage: 'turn', ok: false, reason: TRACE_REASONS.ensureFailed + '：' + reason });
            return { kind: 'rejected', reason };
        }
        if (this.stopping || this.deps.isStopping?.() === true)
            return { kind: 'rejected', reason: 'stopping' };
        const runtime = this.chat(chatId);
        const running = runtime.active || session.agent.status === 'running';
        if (running && this.canSteer(chatId, input)) {
            try {
                session.agent.steer(await this.userMessage(raw, input.sourceUser === true ? 'user' : 'plugin:bot', input.images, input.fallbackText, session));
            }
            catch (error) {
                this.log('warn', 'steer failed for ' + chatId + ': ' + describeError(error));
                return { kind: 'rejected', reason: 'steer-failed' };
            }
            const currentRole = runtime.active && runtime.role !== undefined ? runtime.role : session.activeTurnRole;
            const role = currentRole === 'admin' && input.role === 'admin' ? 'admin' : 'member';
            if (runtime.active)
                runtime.role = role;
            session.activeTurnRole = role;
            if (input.reactionMessageId !== undefined && input.reactionMessageId !== '') {
                try {
                    this.deps.onReaction?.(chatId, input.reactionMessageId);
                }
                catch (error) {
                    this.log('debug', 'reaction hook failed: ' + describeError(error));
                }
            }
            this.trace(chatId, { stage: 'turn', ok: true, reason: TRACE_REASONS.steered, data: { role } });
            const notice = resolveNoticeText(this.cfg.notices.steerAccepted, STEER_ACCEPTED_NOTICE);
            if (notice !== null)
                this.notify(chatId, notice);
            return { kind: 'steered' };
        }
        try {
            await this.followUp(chatId, session, input, raw);
        }
        catch (error) {
            this.log('warn', 'followup failed for ' + chatId + ': ' + describeError(error));
            this.trace(chatId, { stage: 'turn', ok: false, reason: TRACE_REASONS.followupFailed + '：' + describeError(error) });
            return { kind: 'rejected', reason: 'followup-failed' };
        }
        if (running) {
            this.trace(chatId, { stage: 'turn', ok: true, reason: TRACE_REASONS.queued, data: { role: input.role } });
            const notice = resolveNoticeText(this.cfg.notices.queue, QUEUE_NOTICE_TEXT);
            if (notice !== null && !runtime.queueNoticeSent) {
                runtime.queueNoticeSent = true;
                this.notify(chatId, notice);
            }
            return { kind: 'queued' };
        }
        this.trace(chatId, { stage: 'turn', ok: true, reason: TRACE_REASONS.dispatched, data: { role: input.role } });
        return { kind: 'dispatched' };
    }
    async stop(chatId) {
        const runtime = this.runtimes.get(chatId);
        const chat = this.deps.registry.getSession(chatId);
        const running = runtime?.active === true || chat?.agent.status === 'running';
        if (running && chat !== undefined) {
            try {
                chat.agent.cancel({ kind: 'user' });
            }
            catch (error) {
                this.log('warn', 'agent cancel failed for ' + chatId + ': ' + describeError(error));
            }
            this.trace(chatId, { stage: 'turn', ok: true, reason: TRACE_REASONS.stopped });
        }
        if (runtime !== undefined)
            this.clearRuntime(runtime);
        this.interim.reset(chatId);
        this.deferred.cancelChat(chatId);
        this.interactions.cancelChat(chatId, 'stopped');
        this.deps.registry.noteActivity(chatId);
        this.log('info', '/stop handled for ' + chatId + (running ? ' (agent cancel requested)' : ' (idle)'));
    }
    async retry(chatId) {
        if (this.stopping || this.deps.isStopping?.() === true)
            return { kind: 'rejected', reason: 'stopping' };
        const runtime = this.runtimes.get(chatId);
        const settings = this.deps.registry.getSettings(chatId);
        const last = runtime?.lastText ?? settings.lastRetryText;
        if (last === undefined || last.trim() === '')
            return undefined;
        if (this.isBusy(chatId))
            return { kind: 'rejected', reason: 'busy' };
        const nickname = this.deps.registry.getSession(chatId)?.lastNickname;
        return this.dispatch(chatId, { text: last, role: runtime?.lastRole ?? settings.lastRetryRole ?? 'member', userMessage: true, recordTail: false, ...(nickname !== undefined && nickname !== '' ? { nickname } : {}) });
    }
    onChatRemoved(chatId) {
        const runtime = this.runtimes.get(chatId);
        if (runtime !== undefined) {
            this.clearRuntime(runtime);
            this.runtimes.delete(chatId);
        }
        const settings = this.deps.registry.getSettings(chatId);
        if (settings.lastRetryText !== undefined || settings.lastRetryRole !== undefined) {
            delete settings.lastRetryText;
            delete settings.lastRetryRole;
            this.deps.registry.saveMappingDebounced();
        }
        this.interim.drop(chatId);
        this.interactions.cancelChat(chatId, 'chat-removed');
        this.log('debug', 'turn runtime cleared for removed chat ' + chatId);
    }
    resetTurn(runtime) { runtime.active = false; runtime.role = undefined; runtime.hostTurn = false; runtime.queueNoticeSent = false; runtime.hasAssistantText = false; }
    clearRuntime(runtime) {
        this.resetTurn(runtime);
        runtime.pending = [];
        runtime.qqPending = false;
        delete runtime.firstUserMessageId;
        delete runtime.hasUserMessage;
        delete runtime.hasTitleEvent;
        delete runtime.logScanned;
    }
    chat(chatId) {
        let runtime = this.runtimes.get(chatId);
        if (runtime === undefined) {
            runtime = { active: false, hostTurn: false, qqThisTurn: false, qqPending: false, voice: false, pending: [], lastQqAt: 0, queueNoticeSent: false, hasAssistantText: false };
            this.runtimes.set(chatId, runtime);
        }
        return runtime;
    }
    sessionLogState(session) {
        try {
            const events = session.agent.session.snapshotEvents?.() ?? [];
            const hasUser = events.some(event => event?.type === 'user/message' && event.data?.source?.kind === 'user');
            return { hasUser, hasTitle: !hasUser && events.some(event => event?.type === 'session/title') };
        }
        catch (error) {
            this.log('warn', '检查会话首条 user 失败: ' + describeError(error));
            return { hasUser: true, hasTitle: true };
        }
    }
    inboxHasUserMessage(session) {
        const inbox = session.agent.inbox;
        return [...(inbox?.nextTurn ?? []), ...(inbox?.nextStep ?? [])].some(message => message?.source?.kind === 'user');
    }
    canSteer(chatId, input) {
        if (this.cfg.newMessagePolicy !== 'steer')
            return false;
        if (input.steerable === false || input.userMessage === false || input.bystander === true)
            return false;
        if (parseTarget(chatId) === undefined)
            return false;
        const runtime = this.runtimes.get(chatId);
        if (runtime === undefined || runtime.active !== true || runtime.hostTurn || runtime.role !== 'admin')
            return false;
        return this.cfg.autoSteerPolicy === 'all' || input.role === 'admin';
    }
    async followUp(chatId, session, input, raw) {
        const runtime = this.chat(chatId);
        const target = parseTarget(chatId);
        const qq = input.bystander !== true;
        if (qq) {
            runtime.qqPending = true;
            runtime.lastQqAt = this.now();
            if (input.userMessage !== false) {
                runtime.lastText = raw;
                runtime.lastRole = input.role;
                const settings = this.deps.registry.getSettings(chatId);
                settings.lastRetryText = raw;
                settings.lastRetryRole = input.role;
                this.deps.registry.saveMappingDebounced();
            }
        }
        if (input.nickname !== undefined && input.nickname !== '')
            session.lastNickname = input.nickname;
        this.deps.registry.noteActivity(chatId);
        this.interim.onNewUserTurn(chatId);
        if (input.bystander !== true)
            this.interim.clearLoop(chatId);
        runtime.pending.push({ role: input.role, qq });
        if (input.bystander !== true && input.recordTail !== false && this.cfg.chatTailsEnabled && this.deps.tails !== undefined) {
            const from = target?.kind === 'group' && input.senderId !== undefined && input.senderId !== ''
                ? (input.nickname !== undefined && input.nickname.trim() !== '' ? input.nickname.trim() + ':' + input.senderId : input.senderId) : undefined;
            this.deps.tails.push(chatId, 'user', raw, from);
        }
        if (input.fromRealUser === true && runtime.logScanned !== true && runtime.hasUserMessage !== true && runtime.hasTitleEvent !== true && runtime.firstUserMessageId === undefined
            && (this.cfg.firstMessageAsUser === true || this.cfg.titleSyncEnabled === true)) {
            const state = this.sessionLogState(session);
            if (state.hasUser)
                runtime.hasUserMessage = true;
            if (state.hasTitle)
                runtime.hasTitleEvent = true;
            runtime.logScanned = true;
        }
        const firstUser = input.fromRealUser === true && this.cfg.firstMessageAsUser === true && runtime.hasUserMessage !== true && runtime.hasTitleEvent !== true
            && runtime.firstUserMessageId === undefined && !this.inboxHasUserMessage(session);
        const message = await this.userMessage(raw, firstUser || input.sourceUser === true ? 'user' : 'plugin:bot', input.images, input.fallbackText, session);
        if (firstUser)
            runtime.firstUserMessageId = message.id;
        try {
            session.agent.followup(message);
        }
        catch (error) {
            runtime.pending.pop();
            if (firstUser)
                delete runtime.firstUserMessageId;
            throw error;
        }
        if (input.fromRealUser === true && !firstUser && runtime.firstUserMessageId === undefined && runtime.hasUserMessage === true)
            this.deps.onUserTurn?.(chatId);
        if (input.reactionMessageId !== undefined && input.reactionMessageId !== '') {
            try {
                this.deps.onReaction?.(chatId, input.reactionMessageId);
            }
            catch (error) {
                this.log('debug', 'reaction hook failed: ' + describeError(error));
            }
        }
        this.log('info', 'followup from ' + chatId + ': ' + raw.slice(0, 120));
    }
    async userMessage(text, sourceKind = 'plugin:bot', images, fallbackText, session) {
        const attached = await this.attachImages(session, images);
        const chosenText = attached.complete || fallbackText === undefined ? text : fallbackText;
        const content = [{ type: 'text', text: chosenText }];
        for (const ref of attached.refs)
            content.push({ type: 'image', attachment: ref });
        return createUserMessage({ content, source: { kind: attached.refs.length > 0 ? 'user' : sourceKind } });
    }
    async attachImages(session, images) {
        if (images === undefined || images.length === 0)
            return { refs: [], complete: true };
        const store = this.deps.attachments;
        const llm = this.deps.llm;
        if (session === undefined || store === undefined || llm === undefined)
            return { refs: [], complete: false };
        try {
            const current = session.agent.model?.current?.();
            if (current?.provider !== undefined && current.model !== undefined) {
                const info = await llm.resolveModelInfo(current.provider, current.model);
                if (info.inputModalities !== undefined && !info.inputModalities.includes('image'))
                    return { refs: [], complete: false };
            }
            const inputs = [];
            for (const image of images) {
                const mediaType = imageMediaType(image.path);
                if (mediaType === undefined)
                    continue;
                try {
                    inputs.push({ data: new Uint8Array(await readFile(image.path)), mediaType, name: basename(image.path) });
                }
                catch (error) {
                    this.log('debug', 'QQ 图片读取失败，走路径兜底: ' + image.path + ': ' + describeError(error));
                }
            }
            if (inputs.length === 0)
                return { refs: [], complete: false };
            let refs;
            try {
                refs = await store.saveImages(inputs);
            }
            catch (error) {
                this.log('debug', 'QQ 图片批量转附件失败，逐张再试: ' + describeError(error));
                const saved = [];
                for (const input of inputs) {
                    try {
                        saved.push(...await store.saveImages([input]));
                    }
                    catch { /* 走路径兜底 */ }
                }
                refs = saved;
            }
            return { refs, complete: inputs.length === images.length && refs.length === inputs.length };
        }
        catch (error) {
            this.log('debug', 'QQ 图片转附件失败，走路径兜底: ' + describeError(error));
            return { refs: [], complete: false };
        }
    }
    effectiveInterim(chatId) { return this.deps.registry.getSettings(chatId).interimOverride ?? this.cfg.interimMessages; }
    onSessionEvent(session, event) {
        if (this.stopping)
            return;
        const sessionId = String(session.id);
        const chatId = this.deps.registry.chatForSession(sessionId);
        if (chatId === undefined)
            return;
        const chat = this.deps.registry.getSession(chatId);
        if (chat === undefined || String(chat.sessionId) !== sessionId)
            return;
        const data = (event.data ?? {});
        if (event.type === 'user/message') {
            const runtime = this.runtimes.get(chatId);
            if (runtime !== undefined && runtime.voice !== true && isVoiceTurnText(textOfContentBlocks(data.content))) {
                runtime.voice = true;
                this.deferred.markTurnVoice(String(chat.sessionId));
                this.log('info', '语音轮（宿主注入）：不推 QQ ' + chatId);
            }
            if (data.source?.kind !== 'user')
                return;
            if (runtime !== undefined) {
                delete runtime.firstUserMessageId;
                runtime.hasUserMessage = true;
            }
            return;
        }
        if (event.type === 'session/title') {
            const runtime = this.runtimes.get(chatId);
            if (runtime !== undefined)
                runtime.hasTitleEvent = true;
            return;
        }
        if (String(event.type) === 'compaction/summary') {
            this.onCompactionSummary(chatId, data);
            return;
        }
        if (event.type === 'turn/start')
            this.onTurnStart(chatId, chat, data);
        else if (event.type === 'assistant/message')
            this.onAssistantMessage(chatId, chat, data);
        else if (event.type === 'turn/end')
            this.onTurnEnd(chatId, chat, data);
    }
    onCompactionSummary(chatId, data) {
        if (data.sourceCommandId !== undefined && data.sourceCommandId !== null)
            return;
        if (!chatId.startsWith('private:'))
            return;
        const count = Array.isArray(data.shadowedSeqs) ? data.shadowedSeqs.length : null;
        const tokens = typeof data.shadowedTokenCount === 'number' && Number.isSafeInteger(data.shadowedTokenCount) && data.shadowedTokenCount >= 0 ? data.shadowedTokenCount : null;
        if (count === null)
            return;
        const text = '♻️ 已压缩 ' + count + ' 条历史记录' + (tokens === null ? '' : '（约 ' + tokens + ' tokens）');
        void this.deps.outbound.sendText(chatId, text, { bubbles: false }).catch(error => {
            this.log('warn', '压缩提示发送失败 (' + chatId + '): ' + describeError(error));
        });
    }
    onTurnStart(chatId, chat, data) {
        const runtime = this.chat(chatId);
        const meta = runtime.pending.shift();
        runtime.active = true;
        runtime.hostTurn = meta === undefined;
        runtime.role = meta?.role ?? 'admin';
        runtime.qqThisTurn = runtime.qqPending;
        runtime.qqPending = false;
        runtime.voice = false;
        runtime.queueNoticeSent = false;
        runtime.hasAssistantText = false;
        chat.activeTurnRole = runtime.role;
        this.deps.registry.noteActivity(chatId);
        this.interim.onTurnStart(chatId);
        this.deferred.onTurnStart(chatId, String(chat.sessionId));
        this.log('info', 'turn/start for ' + chatId + ' (role=' + runtime.role + ', qq=' + String(runtime.qqThisTurn) + ', voice=' + String(runtime.voice) + ', turn=' + String(data.turn ?? '?') + ')');
        this.trace(chatId, { stage: 'agent', ok: true, reason: TRACE_REASONS.turnStart, data: { role: runtime.role, qq: runtime.qqThisTurn, voice: runtime.voice } });
    }
    onAssistantMessage(chatId, chat, data) {
        const message = data.message ?? { content: [] };
        const content = message.content ?? [];
        let directive;
        let changed = false;
        const blocks = content.map(block => {
            if (block.type !== 'text' || typeof block.text !== 'string')
                return block;
            const parsed = takeInitiativeCommands(block.text);
            if (parsed.command !== undefined)
                directive = parsed.command;
            if (parsed.text === block.text)
                return block;
            changed = true;
            return { ...block, text: parsed.text };
        });
        if (directive !== undefined)
            this.deps.onInitiativeCommand?.(chatId, directive);
        const cleanedContent = changed ? blocks : content;
        const cleanedMessage = changed ? { ...message, content: cleanedContent } : message;
        const text = textOfContentBlocks(cleanedContent);
        if (text.trim() !== '')
            this.chat(chatId).hasAssistantText = true;
        if (this.cfg.chatTailsEnabled && this.deps.tails !== undefined) {
            if (text !== '' && !isSilenceText(text))
                this.deps.tails.push(chatId, 'assistant', text);
        }
        try {
            this.deps.relayCards?.(chatId, cleanedContent);
        }
        catch (error) {
            this.log('debug', 'card relay hook failed: ' + describeError(error));
        }
        if (this.deferred.onAssistantMessage(chatId, String(chat.sessionId), cleanedMessage))
            return;
        this.interim.onAssistantMessage(chatId, cleanedMessage);
    }
    onTurnEnd(chatId, chat, data) {
        const runtime = this.chat(chatId);
        if (runtime.firstUserMessageId !== undefined) {
            const inbox = chat.agent.inbox;
            const stillQueued = inbox?.nextTurn?.some(message => message?.id === runtime.firstUserMessageId) === true
                || inbox?.nextStep?.some(message => message?.id === runtime.firstUserMessageId) === true;
            if (!stillQueued)
                delete runtime.firstUserMessageId;
        }
        const reason = data.reason ?? {};
        const errorMessage = reason.kind === 'error' ? (reason.error?.message ?? '未知错误') : undefined;
        const ref = errorMessage !== undefined ? this.deps.refForError?.(chatId, errorMessage) : undefined;
        const deferredTracked = this.deferred.onTurnEnd(String(chat.sessionId), reason, ref);
        this.interim.onTurnEnd(chatId, () => this.deps.onTurnSettled?.(chatId));
        if (reason.kind === 'error') {
            if (errorMessage !== undefined) {
                if (!deferredTracked && this.cfg.sendErrorNotice)
                    this.notify(chatId, ERROR_NOTICE_PREFIX + errorMessage + failureRefSuffix(ref), true);
            }
        }
        else if (reason.kind === 'blocked' && !deferredTracked && this.cfg.sendErrorNotice) {
            this.notify(chatId, BLOCKED_NOTICE_TEXT, true);
        }
        this.trace(chatId, { stage: 'agent', ok: reason.kind !== 'error', reason: TRACE_REASONS.turnEnd, data: { kind: reason.kind } });
        if (reason.kind === 'completed' && !runtime.hasAssistantText) {
            this.log('warn', '空正文告警（empty reply）：回合已完成但整轮没有任何助手文本，可能只调用了工具或正文块为空: ' + chatId);
            this.trace(chatId, { stage: 'agent', ok: false, reason: 'empty-reply', data: { role: runtime.role } });
        }
        this.resetTurn(runtime);
        chat.activeTurnRole = 'member';
        this.deps.registry.noteActivity(chatId);
        this.deps.registry.saveMappingDebounced();
        if (this.deps.flushSession !== undefined) {
            void this.deps.flushSession(chat.agent.session).catch(error => { this.log('warn', 'session flush failed: ' + describeError(error)); });
        }
        this.log('info', 'turn/end for ' + chatId + ': ' + String(reason.kind ?? 'unknown'));
    }
    sendDeferredReply(chatId, text, options = {}, voice) {
        if (voice === true) {
            this.log('info', '语音轮超时补发不推 QQ ' + chatId);
            return Promise.resolve([]);
        }
        return this.deps.outbound.sendText(chatId, text, options);
    }
    sendTurnReply(chatId, text, options = {}) {
        if (!this.suppressTurnReply(chatId))
            return this.deps.outbound.sendText(chatId, text, options);
        this.log('info', '非 QQ 发起/语音轮：回合回复不推 QQ ' + chatId);
        return Promise.resolve([]);
    }
    suppressTurnReply(chatId) {
        const runtime = this.runtimes.get(chatId);
        if (runtime === undefined)
            return false;
        if (runtime.voice)
            return true;
        if (!this.cfg.hostTurnSilent)
            return false;
        if (runtime.qqThisTurn || runtime.qqPending)
            return false;
        return this.now() - runtime.lastQqAt >= RECENT_QQ_MS;
    }
    notify(chatId, text, queuable = false) {
        void this.deps.outbound.sendText(chatId, text, { bubbles: false, queuable }).catch(error => {
            this.log('debug', 'notice send failed: ' + describeError(error));
            this.trace(chatId, { stage: 'notice', ok: false, reason: TRACE_REASONS.noticeFailed + '：' + describeError(error) });
        });
    }
    trace(chatId, event) {
        try {
            this.deps.trace?.(chatId, event);
        }
        catch { /* trace 失败不影响回合 */ }
    }
    log(level, message) { this.deps.log(level, message); }
}
