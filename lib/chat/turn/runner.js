/**
 * 回合块（TurnRunner）：每 chat 一次只跑一个回合，忙闲只在这里判。dispatch 按 newMessagePolicy/autoSteerPolicy/
 * 受限与 steerable 决定插话（agent.steer）或排队（agent.followup 进宿主 inbox）；订阅 session/event，把模型输出交
 * interim/deferred，turn/end 收尾。静默/语音轮与 hostTurnSilent 只压回合回复（工具直发不经这里）；不判工具权限、不解析卡片、t2i 只经出站。
 */
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { parseTarget } from '../../onebot/types.js';
import { isSilenceText } from '../outbound/text.js';
import { describeError } from '../session/chat.js';
import { ChatSessionError } from '../session/registry.js';
import { DeferredDelivery } from './deferred.js';
import { InterimTracker } from './interim.js';
import { InteractionStore } from './interaction.js';
import { BLOCKED_NOTICE_TEXT, ERROR_NOTICE_PREFIX, QUEUE_NOTICE_TEXT, STEER_ACCEPTED_NOTICE, resolveNoticeText } from './notices.js';
const RECENT_QQ_MS = 120_000;
const COLLISION_RE = /persisted log on disk that does not match this live session|id collision/i;
const finiteOr = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
function resolveTurnConfig(raw) {
    return {
        newMessagePolicy: raw.newMessagePolicy ?? 'steer',
        autoSteerPolicy: raw.autoSteerPolicy ?? 'admin',
        restrictedMemberPrefix: raw.restrictedMemberPrefix !== false,
        hostTurnSilent: raw.hostTurnSilent === true,
        chatTailsEnabled: raw.chatTailsEnabled !== false,
        sendErrorNotice: raw.sendErrorNotice === true,
        interimMessages: raw.interimMessages !== false,
        interimRecallMs: finiteOr(raw.interimRecallMs, 90_000),
        interimRecall: raw.interimRecall === true,
        deferredTimeoutMs: finiteOr(raw.deferredTimeoutMs, 600_000),
        // 与 config 默认值一致：插话/排队提示默认关（config.zod 会显式给 false；这里兼容只传部分配置的调用方）
        notices: { steerAccepted: false, queue: false, ...(raw.notices ?? {}) },
        stateDir: raw.stateDir ?? '',
        promptStyle: raw.promptStyle ?? 'tag',
    };
}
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
        this.cfg = resolveTurnConfig(deps.config);
        this.interimConfig = { interimRecallMs: this.cfg.interimRecallMs, interimRecall: this.cfg.interimRecall, promptStyle: this.cfg.promptStyle, ...(deps.interimTiming ?? {}) };
        this.interim = new InterimTracker({
            sendReply: (chatId, text, options) => this.sendTurnReply(chatId, text, options),
            chainTail: chatId => deps.outbound.chainTail(chatId),
            effectiveInterim: chatId => this.effectiveInterim(chatId),
            recallMessage: deps.deleteMessage,
            config: this.interimConfig,
            log: deps.log, now: deps.now, schedule: deps.schedule, cancel: deps.cancel,
        });
        this.deferredCtx = {
            sendReply: (chatId, text, options) => deps.outbound.sendText(chatId, text, options),
            isTurnRunning: chatId => this.isBusy(chatId),
            takePendingText: chatId => this.interim.takePendingText(chatId),
            log: deps.log, trace: deps.trace, stateDir: this.cfg.stateDir, timeoutMs: this.cfg.deferredTimeoutMs,
            notices: this.cfg.notices, isStopping: () => this.stopping || deps.isStopping?.() === true,
        };
        this.deferred = new DeferredDelivery(this.deferredCtx, { now: deps.now, schedule: deps.schedule, cancel: deps.cancel, sleep: deps.sleep });
        this.interactions = new InteractionStore({ log: deps.log, now: deps.now, schedule: deps.schedule, cancel: deps.cancel });
    }
    /** 设置热应用：换新配置快照（不动运行中的回合状态）。 */
    applyConfig(config) {
        this.cfg = resolveTurnConfig(config);
        this.interimConfig.interimRecallMs = this.cfg.interimRecallMs;
        this.interimConfig.interimRecall = this.cfg.interimRecall;
        this.interimConfig.promptStyle = this.cfg.promptStyle;
        this.deferredCtx.stateDir = this.cfg.stateDir;
        this.deferredCtx.timeoutMs = this.cfg.deferredTimeoutMs;
        this.deferredCtx.notices = this.cfg.notices;
        if (this.cfg.chatTailsEnabled)
            this.deps.tails?.preload();
    }
    /** 启动：registry.start 幂等对账 → 订阅 session/event → tails 预热 → 恢复 deferred 注册表。 */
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
    /** 插件停止：退订、清定时器/等待/运行态；不 cancel 运行中的 agent（热重载不打断，新实例接管）。 */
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
        for (const runtime of this.runtimes.values()) {
            runtime.active = false;
            runtime.role = undefined;
            runtime.pending = [];
            runtime.qqPending = false;
        }
        this.runtimes.clear();
        for (const session of this.deps.registry.chats.values())
            session.activeTurnRole = 'member';
        this.log('info', 'turn runner stopped');
    }
    /** 忙闲：运行中回合（turn/start→turn/end）或活 agent running（含网页发起、事件窗口内）。 */
    isBusy(chatId) { return this.runtimes.get(chatId)?.active === true || this.deps.registry.getSession(chatId)?.agent.status === 'running'; }
    /** 当前回合档位（回合外 undefined，fail-closed）；turn/start 同时写入绑定上的 activeTurnRole。 */
    activeTurnRole(chatId) { const runtime = this.runtimes.get(chatId); return runtime?.active === true ? runtime.role : undefined; }
    async dispatch(chatId, input) {
        if (this.stopping || this.deps.isStopping?.() === true)
            return { kind: 'rejected', reason: 'stopping' };
        const raw = typeof input.text === 'string' ? input.text : '';
        const final = this.prefixGoal(chatId, raw);
        if (raw.trim() === '' || final === '')
            return { kind: 'rejected', reason: 'empty' };
        let session;
        try {
            session = await this.deps.registry.ensureSession(chatId, input.nickname ?? '');
        }
        catch (error) {
            const reason = error instanceof ChatSessionError ? error.code : 'ensure-failed';
            this.log('warn', 'turn dispatch: ensureSession failed for ' + chatId + ': ' + describeError(error));
            this.trace(chatId, { stage: 'turn', ok: false, reason: 'ensure-failed: ' + reason });
            return { kind: 'rejected', reason };
        }
        if (this.stopping || this.deps.isStopping?.() === true)
            return { kind: 'rejected', reason: 'stopping' };
        const runtime = this.chat(chatId);
        const running = runtime.active || session.agent.status === 'running';
        if (running && this.canSteer(chatId, input)) {
            try {
                session.agent.steer(this.userMessage(raw, false));
            }
            catch (error) {
                this.log('warn', 'steer failed for ' + chatId + ': ' + describeError(error));
                return { kind: 'rejected', reason: 'steer-failed' };
            }
            this.trace(chatId, { stage: 'turn', ok: true, reason: 'steered', data: { role: input.role } });
            const notice = resolveNoticeText(this.cfg.notices.steerAccepted, STEER_ACCEPTED_NOTICE);
            if (notice !== null)
                this.notify(chatId, notice);
            return { kind: 'steered' };
        }
        try {
            await this.followUp(chatId, session, input, raw, final);
        }
        catch (error) {
            this.log('warn', 'followup failed for ' + chatId + ': ' + describeError(error));
            this.trace(chatId, { stage: 'turn', ok: false, reason: 'followup-failed: ' + describeError(error) });
            return { kind: 'rejected', reason: 'followup-failed' };
        }
        if (running) {
            this.trace(chatId, { stage: 'turn', ok: true, reason: 'queued', data: { role: input.role } });
            const notice = resolveNoticeText(this.cfg.notices.queue, QUEUE_NOTICE_TEXT);
            if (notice !== null && !runtime.queueNoticeSent) {
                runtime.queueNoticeSent = true;
                this.notify(chatId, notice);
            }
            return { kind: 'queued' };
        }
        this.trace(chatId, { stage: 'turn', ok: true, reason: 'dispatched', data: { role: input.role } });
        return { kind: 'dispatched' };
    }
    /** /stop：取消生成并清排队/中间消息/超时补发/等待；不 dispose agent。 */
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
            this.trace(chatId, { stage: 'turn', ok: true, reason: 'stopped' });
        }
        if (runtime !== undefined) {
            runtime.pending = [];
            runtime.qqPending = false;
            runtime.queueNoticeSent = false;
            runtime.active = false;
            runtime.role = undefined;
        }
        this.interim.reset(chatId);
        this.deferred.cancelChat(chatId);
        this.interactions.cancelChat(chatId, 'stopped');
        this.deps.registry.noteActivity(chatId);
        this.log('info', '/stop handled for ' + chatId + (running ? ' (agent cancel requested)' : ' (idle)'));
    }
    /** /retry：重跑上一条非旁观/非插话消息（admin 档位、保留昵称、不重复写尾巴）；忙时拒绝。 */
    async retry(chatId) {
        if (this.stopping || this.deps.isStopping?.() === true)
            return { kind: 'rejected', reason: 'stopping' };
        const last = this.runtimes.get(chatId)?.lastText;
        if (last === undefined || last.trim() === '')
            return undefined;
        if (this.isBusy(chatId))
            return { kind: 'rejected', reason: 'busy' };
        const nickname = this.deps.registry.getSession(chatId)?.lastNickname;
        return this.dispatch(chatId, { text: last, role: 'admin', userMessage: true, recordTail: false, ...(nickname !== undefined && nickname !== '' ? { nickname } : {}) });
    }
    /** 会话被 /new、/session、退休或外部 dispose：清该 chat 运行态/中间消息/等待（deferred 条目按 sessionId 保留给会话本身）。 */
    onChatRemoved(chatId) {
        const runtime = this.runtimes.get(chatId);
        if (runtime !== undefined) {
            runtime.pending = [];
            runtime.active = false;
            runtime.role = undefined;
            runtime.qqPending = false;
            this.runtimes.delete(chatId);
        }
        this.interim.drop(chatId);
        this.interactions.cancelChat(chatId, 'chat-removed');
        this.log('debug', 'turn runtime cleared for removed chat ' + chatId);
    }
    chat(chatId) {
        let runtime = this.runtimes.get(chatId);
        if (runtime === undefined) {
            runtime = { active: false, qqThisTurn: false, qqPending: false, voice: false, pending: [], lastQqAt: 0, queueNoticeSent: false, hasAssistantText: false };
            this.runtimes.set(chatId, runtime);
        }
        return runtime;
    }
    /** 自动插话资格：steer 模式 + 纯文字用户消息 + 非受限 + autoSteerPolicy；/steer 命令由 actions 直接调 agent.steer。 */
    canSteer(chatId, input) {
        if (this.cfg.newMessagePolicy !== 'steer')
            return false;
        const steerable = input.steerable ?? (input.bystander !== true && input.voiceTurn !== true && input.userMessage !== false);
        if (!steerable || input.voiceTurn === true || input.userMessage === false || input.bystander === true)
            return false;
        const target = parseTarget(chatId);
        if (target === undefined)
            return false;
        if (target.kind === 'group' && input.role !== 'admin' && this.cfg.restrictedMemberPrefix)
            return false;
        return this.cfg.autoSteerPolicy === 'all' || input.role === 'admin';
    }
    async followUp(chatId, session, input, raw, final) {
        const runtime = this.chat(chatId);
        const target = parseTarget(chatId);
        const qq = input.bystander !== true;
        if (qq) {
            runtime.qqPending = true;
            runtime.lastQqAt = this.now();
            runtime.lastText = raw;
        }
        if (input.nickname !== undefined && input.nickname !== '')
            session.lastNickname = input.nickname;
        this.deps.registry.noteActivity(chatId);
        let firstEver = false;
        if (qq && input.userMessage !== false && input.claimUserSource !== false) {
            try {
                firstEver = (await this.deps.titles?.claimFirstUser(session)) === true;
            }
            catch (error) {
                this.log('warn', 'firstMessageAsUser claim failed: ' + describeError(error));
            }
        }
        this.interim.onNewUserTurn(chatId);
        if (input.bystander !== true)
            this.interim.clearLoop(chatId);
        runtime.pending.push({ role: input.role, qq, voice: input.voiceTurn === true });
        if (input.bystander !== true && input.recordTail !== false && this.cfg.chatTailsEnabled && this.deps.tails !== undefined) {
            const from = target?.kind === 'group' && input.senderId !== undefined && input.senderId !== ''
                ? (input.nickname !== undefined && input.nickname.trim() !== '' ? input.nickname.trim() + ':' + input.senderId : input.senderId) : undefined;
            this.deps.tails.push(chatId, 'user', raw, from);
        }
        try {
            session.agent.followup(this.userMessage(final, firstEver));
        }
        catch (error) {
            runtime.pending.pop();
            throw error;
        }
        if (input.reactionMessageId !== undefined && input.reactionMessageId !== '') {
            try {
                this.deps.onReaction?.(chatId, input.reactionMessageId);
            }
            catch (error) {
                this.log('debug', 'reaction hook failed: ' + describeError(error));
            }
        }
        this.log('info', 'followup from ' + chatId + ': ' + final.slice(0, 120));
        if (input.bystander !== true && this.deps.titles !== undefined) {
            try {
                this.deps.titles.syncTitle(session.agent.session);
            }
            catch (error) {
                this.log('warn', 'title sync failed: ' + describeError(error));
            }
        }
    }
    userMessage(text, firstEver) { return createUserMessage({ content: [{ type: 'text', text }], source: { kind: firstEver ? 'user' : 'plugin:bot' } }); }
    prefixGoal(chatId, text) { const goal = this.deps.registry.getSettings(chatId).goal; return (goal !== undefined && goal.trim() !== '' ? '【当前目标】' + goal + '\n' + text : text).trim(); }
    hostTurnRole(chatId) {
        const target = parseTarget(chatId);
        return target === undefined || target.kind !== 'private' ? 'member' : this.deps.policy.isAdmin(target.id) ? 'admin' : 'member';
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
        if (event.type === 'turn/start')
            this.onTurnStart(chatId, chat, data);
        else if (event.type === 'assistant/message')
            this.onAssistantMessage(chatId, chat, data);
        else if (event.type === 'turn/end')
            this.onTurnEnd(chatId, chat, data);
    }
    onTurnStart(chatId, chat, data) {
        const runtime = this.chat(chatId);
        const meta = runtime.pending.shift();
        runtime.active = true;
        runtime.role = meta?.role ?? this.hostTurnRole(chatId);
        runtime.qqThisTurn = runtime.qqPending;
        runtime.qqPending = false;
        runtime.voice = meta?.voice ?? false;
        runtime.queueNoticeSent = false;
        runtime.hasAssistantText = false;
        chat.activeTurnRole = runtime.role;
        this.deps.registry.noteActivity(chatId);
        this.interim.onTurnStart(chatId);
        this.deferred.onTurnStart(chatId, String(chat.sessionId));
        this.log('info', 'turn/start for ' + chatId + ' (role=' + runtime.role + ', qq=' + String(runtime.qqThisTurn) + ', voice=' + String(runtime.voice) + ', turn=' + String(data.turn ?? '?') + ')');
        this.trace(chatId, { stage: 'agent', ok: true, reason: 'turn-start', data: { role: runtime.role, qq: runtime.qqThisTurn, voice: runtime.voice } });
    }
    onAssistantMessage(chatId, chat, data) {
        const message = data.message ?? { content: [] };
        const content = message.content ?? [];
        const text = content.filter(block => block.type === 'text').map(block => block.text ?? '').join('');
        if (text.trim() !== '')
            this.chat(chatId).hasAssistantText = true;
        if (this.cfg.chatTailsEnabled && this.deps.tails !== undefined) {
            if (text !== '' && !isSilenceText(text))
                this.deps.tails.push(chatId, 'assistant', text);
        }
        try {
            this.deps.relayCards?.(chatId, content);
        }
        catch (error) {
            this.log('debug', 'card relay hook failed: ' + describeError(error));
        }
        if (this.deferred.onAssistantMessage(chatId, String(chat.sessionId), message))
            return;
        this.interim.onAssistantMessage(chatId, message);
    }
    onTurnEnd(chatId, chat, data) {
        const runtime = this.chat(chatId);
        const reason = data.reason ?? {};
        const errorMessage = reason.kind === 'error' ? (reason.error?.message ?? '未知错误') : undefined;
        const ref = errorMessage !== undefined ? this.deps.refForError?.(chatId, errorMessage) : undefined;
        const deferredTracked = this.deferred.onTurnEnd(chatId, String(chat.sessionId), reason, ref);
        this.interim.onTurnEnd(chatId);
        if (reason.kind === 'error') {
            if (errorMessage !== undefined) {
                if ((this.cfg.sendErrorNotice || deferredTracked) && COLLISION_RE.test(errorMessage)) {
                    void this.deps.registry.healSessionCollision(chatId).catch(error => { this.log('warn', 'heal session collision failed: ' + describeError(error)); });
                }
                if (!deferredTracked && this.cfg.sendErrorNotice) {
                    const refSuffix = ref !== undefined && ref !== '' ? '\n（参考号 ' + ref + '，可凭此号在 qq-trace.jsonl 中检索本次故障全过程）' : '';
                    this.notify(chatId, ERROR_NOTICE_PREFIX + errorMessage + refSuffix, true);
                }
            }
        }
        else if (reason.kind === 'blocked' && !deferredTracked && this.cfg.sendErrorNotice) {
            this.notify(chatId, BLOCKED_NOTICE_TEXT, true);
        }
        this.trace(chatId, { stage: 'agent', ok: reason.kind !== 'error', reason: 'turn-end', data: { kind: reason.kind } });
        if (reason.kind === 'completed' && !runtime.hasAssistantText) {
            this.log('warn', '空正文告警（empty reply）：回合已完成但整轮没有任何助手文本，可能只调用了工具或正文块为空: ' + chatId);
            this.trace(chatId, { stage: 'agent', ok: false, reason: 'empty-reply', data: { role: runtime.role } });
        }
        runtime.active = false;
        runtime.role = undefined;
        runtime.queueNoticeSent = false;
        runtime.hasAssistantText = false;
        chat.activeTurnRole = 'member';
        this.deps.registry.noteActivity(chatId);
        this.deps.registry.saveMappingDebounced();
        if (this.deps.flushSession !== undefined) {
            void this.deps.flushSession(chat.agent.session).catch(error => { this.log('warn', 'session flush failed: ' + describeError(error)); });
        }
        this.log('info', 'turn/end for ' + chatId + ': ' + String(reason.kind ?? 'unknown'));
    }
    /** 语音轮或 hostTurnSilent 下的非 QQ 发起轮：回合回复（interim/终稿/小结）不推 QQ，返回空让 interim 走“未发送”。 */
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
    /** 提示/回执（不走 turnReply 门禁；queuable=true 时断线可进了出站离线队列）。 */
    notify(chatId, text, queuable = false) {
        void this.deps.outbound.sendText(chatId, text, { bubbles: false, queuable }).catch(error => {
            this.log('debug', 'notice send failed: ' + describeError(error));
            this.trace(chatId, { stage: 'notice', ok: false, reason: 'notice-failed: ' + describeError(error) });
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
