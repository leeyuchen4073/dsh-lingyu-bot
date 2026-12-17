import { join } from 'node:path';
import { reverseListenAddress } from './config.js';
import { ChatHistory, ChatRegistry, ChatTails, ChatTitles, DEFAULT_COMMAND_CATALOG, DEFAULT_SLASH_COMMANDS, InboundPipeline, OutboundPipeline, PromptLoader, REPLY_MIDS_FILE, ReplyMidLedger, SESSION_OCCUPIED_NOTICE, TurnRunner, buildPromptSection, describeError, replyMidLedger, } from './chat/index.js';
import { parseTarget } from './onebot/types.js';
import { MediaStore } from './media/index.js';
import { FailureRefRegistry, isFailureRef } from './shared/ref.js';
import { TRACE_REASONS, currentTrace, newTraceId, runWithTrace } from './host/trace.js';
import { currentRecord, runWithRecord } from './host/record.js';
import { INTERCEPTED_MESSAGE_ID, currentInjectRound, isWriteAction, outboundTextOf } from './host/inject.js';
import { collectConfigSecrets, exportDiagnostics, healthReport, redactSnapshot } from './host/health.js';
const TYPING_PULSE_MS = 5_000;
function sendParams(chatId, segments) {
    const ref = parseTarget(chatId);
    if (ref === undefined)
        return { message: segments };
    return ref.kind === 'group' ? { group_id: ref.id, message: segments } : { user_id: ref.id, message: segments };
}
function sentMessageIdOf(data) {
    const value = data;
    const id = value?.message_id ?? value?.data?.message_id;
    return id === undefined || id === null ? undefined : String(id);
}
function forwardParams(chatId, nodes) {
    const ref = parseTarget(chatId);
    const messages = nodes.map(node => ({
        type: 'node',
        data: 'id' in node
            ? { id: node.id }
            : { name: node.name, content: [{ type: 'text', data: { text: node.content } }] },
    }));
    return ref?.kind === 'group' ? { group_id: ref.id, messages } : { user_id: ref?.id ?? '', messages };
}
export class ChatBridge {
    deps;
    log;
    prompts;
    tails;
    history;
    titles;
    botNickname = '';
    registry;
    replyMids;
    transport;
    outbound;
    turn;
    inbound;
    traceSink;
    recorder;
    failureRefs = new FailureRefRegistry();
    traceByChat = new Map();
    injectRoundByChat = new Map();
    scopeCleanups = new Map();
    typing = new Map();
    actions;
    inject;
    sessionOff;
    stopping = false;
    started;
    constructor(deps) {
        this.deps = deps;
        this.log = deps.log;
        this.traceSink = deps.traceSink;
        this.recorder = deps.recorder;
        this.replyMids = deps.ledger ?? replyMidLedger;
        this.prompts = new PromptLoader({ log: this.log });
        this.tails = new ChatTails({ stateDir: deps.config.stateDir, log: this.log, maxMessages: deps.config.chatTailsMaxMessages });
        this.history = new ChatHistory({ dir: deps.historyDir ?? '', log: this.log });
        const titleService = {
            get: session => this.deps.sessionTitle?.get(session),
            refresh: session => this.deps.sessionTitle?.refresh(session) ?? Promise.resolve(),
        };
        this.titles = new ChatTitles({
            stateDir: deps.config.stateDir, log: this.log, titleSyncEnabled: deps.config.titleSyncEnabled,
            firstMessageAsUser: deps.config.firstMessageAsUser, service: titleService,
        });
        this.registry = new ChatRegistry({
            agents: deps.agents, events: deps.agentEvents, sessions: deps.sessions, sessionPersistence: deps.sessionPersistence,
            agentPresets: deps.agentPresets, workspaceRegistry: deps.workspaceRegistry, defaultModel: deps.defaultModel,
            policy: deps.policy, config: deps.config, log: this.log, isStopping: () => this.stopping,
            onChatRemoved: session => this.onChatRemoved(session), onOccupied: chatId => this.onOccupied(chatId),
            isTurnBusy: chatId => this.turn.isBusy(chatId),
            installChannelScope: (agentCtx, chatId) => this.installChannelScope(agentCtx, chatId),
            ...(deps.registryTiming !== undefined ? { timing: deps.registryTiming } : {}),
        });
        this.transport = {
            sendMessage: async (chatId, segments) => {
                if (this.inject?.intercepting !== true)
                    return this.deps.connection.sendMessage(chatId, segments);
                return sentMessageIdOf(await this.call('send_msg', sendParams(chatId, segments), chatId));
            },
            sendForward: async (chatId, nodes) => {
                if (this.inject?.intercepting !== true)
                    return this.deps.connection.sendForward(chatId, nodes);
                const ref = parseTarget(chatId);
                const action = ref?.kind === 'group' ? 'send_forward_msg' : 'send_private_forward_msg';
                return sentMessageIdOf(await this.call(action, forwardParams(chatId, nodes), chatId));
            },
        };
        this.outbound = new OutboundPipeline({
            config: deps.config, connected: () => deps.connection.connected, transport: this.transport, log: this.log,
            nicknameFor: chatId => this.registry.getSession(chatId)?.lastNickname ?? '',
            isStopping: () => this.stopping, trace: (chatId, event) => this.routeTrace(chatId, event), replyMids: this.replyMids, history: this.history,
            selfName: () => this.botNickname,
            skipSentRecord: messageId => messageId === String(INTERCEPTED_MESSAGE_ID),
        });
        this.turn = new TurnRunner({
            config: deps.config, registry: this.registry, outbound: this.outbound, policy: deps.policy,
            sessionEvents: deps.sessionEvents, log: this.log, titles: this.titles, tails: this.tails,
            trace: (chatId, event) => this.routeTrace(chatId, event),
            ...(deps.sessions !== undefined ? { flushSession: (session) => deps.sessions.flush(session) } : {}),
            deleteMessage: (chatId, messageId) => this.call('delete_msg', { message_id: messageId }, chatId),
            relayCards: (chatId, content) => this.actions?.relayCards(chatId, content),
            refForError: (chatId, message) => this.mintMessageFailure('agent', '模型回合出错: ' + message, chatId),
            onReaction: (chatId, messageId) => this.onReaction(chatId, messageId),
            isStopping: () => this.stopping,
        });
        const catalog = {
            resolve: name => this.actions?.commandCatalog.resolve(name) ?? DEFAULT_COMMAND_CATALOG.resolve(name),
        };
        this.inbound = new InboundPipeline({
            config: deps.config, policy: deps.policy, turn: this.turn, media: deps.media, transcriber: deps.transcriber,
            call: (action, params) => this.call(action, params), selfId: () => deps.connection.selfId,
            registry: this.registry, ledger: this.replyMids, commandCatalog: catalog, history: this.history,
            sendText: (chatId, text, options) => this.outbound.sendText(chatId, text, options),
            onCommand: command => this.handleCommand(command),
            interceptQuestionAnswer: (chatId, text, sender) => this.actions?.interceptQuestionAnswer(chatId, text, sender) ?? Promise.resolve(false),
            interceptApprovalAnswer: (chatId, text, sender) => this.actions?.interceptApprovalAnswer(chatId, text, sender) ?? Promise.resolve(false),
            trace: (chatId, event) => this.routeTrace(chatId, event), log: this.log,
        });
    }
    /** 设置热应用：刷新回合/入站/尾巴/标题快照（policy 由 index 刷新；config 对象已原地更新）。 */
    applyConfig(config) {
        this.turn.applyConfig(config);
        this.inbound.applyConfig(config);
        this.tails.applyConfig(config.chatTailsMaxMessages);
        this.titles.applyConfig({ titleSyncEnabled: config.titleSyncEnabled === true, firstMessageAsUser: config.firstMessageAsUser !== false });
        const scopeChanged = this.actions?.applyConfig?.(config)?.scopeChanged === true;
        if (scopeChanged)
            this.registry.refreshScopes();
    }
    /** 设置热应用：替换 trace 落盘（开关/等级/目录变了就换一个实例）。 */
    setTraceSink(sink) { this.traceSink = sink; }
    /** 设置热应用：替换入站录制器。 */
    setRecorder(recorder) { this.recorder = recorder; }
    /** index 构造完 actions 后回填（命令、scope 贡献、问答/卡片）。 */
    attachActions(actions) { this.actions = actions; }
    /** index 构造完注入通道后回填（dry-run 守卫与轮次跟踪）。 */
    attachInject(inject) { this.inject = inject; }
    /** 交给 actions 构造用的服务面（只暴露公开接口与桥内调用口）。 */
    services() {
        return {
            config: this.deps.config, log: this.log, policy: this.deps.policy, connection: this.deps.connection,
            media: this.deps.media, transcriber: this.deps.transcriber, registry: this.registry, outbound: this.outbound,
            turn: this.turn, inbound: this.inbound, titles: this.titles, tails: this.tails, replyMids: this.replyMids,
            transport: this.transport, history: this.history, call: (action, params, chatId) => this.call(action, params, chatId),
            diagnostics: () => this.diagnostics(),
            ...(this.deps.sessionPersistence !== undefined ? { sessionPersistence: this.deps.sessionPersistence } : {}),
            ...(this.deps.workspaceRegistry !== undefined ? { workspaceRegistry: this.deps.workspaceRegistry } : {}),
            ...(this.deps.agentPresets !== undefined ? { agentPresets: this.deps.agentPresets } : {}),
            ...(this.deps.defaultModel !== undefined ? { defaultModel: this.deps.defaultModel } : {}),
        };
    }
    /** 经注入守卫的 OneBot 调用：写动作在注入干跑轮次被拦截；其余直连。 */
    call(action, params, chatId) {
        const inject = this.inject;
        if (inject === undefined || !inject.intercepting || !isWriteAction(action))
            return this.deps.connection.callApi(action, params);
        const alsRound = currentInjectRound();
        if (alsRound !== undefined)
            return inject.intercept(alsRound, action, params);
        if (chatId !== undefined) {
            const round = inject.activeRoundFor(chatId);
            if (round !== undefined && this.injectRoundByChat.get(chatId) === round.traceId)
                return inject.intercept(round, action, params);
        }
        if (params.message_id === INTERCEPTED_MESSAGE_ID)
            return inject.intercept(undefined, action, params);
        return this.deps.connection.callApi(action, params);
    }
    /** 命令层失败取参考号（stage=command；回合错误走 turn refForError 的 stage=agent）。 */
    refForError(chatId, detail) {
        return this.mintMessageFailure('command', detail, chatId);
    }
    /** /doctor、健康报告与诊断包取数（连接统计、写闸门、录制/注入/追踪、故障参考号）。 */
    healthDeps() {
        const config = this.deps.config;
        const stats = this.deps.connection.stats?.();
        const recorder = this.recorder;
        const inject = this.inject;
        const trace = this.traceSink;
        const reverse = reverseListenAddress(config.reverseUrl);
        return {
            stateDir: config.stateDir,
            connection: { connected: this.deps.connection.connected, selfId: this.deps.connection.selfId },
            transport: { mode: stats?.mode ?? config.mode, host: reverse.host, port: reverse.port },
            retryState: stats !== undefined
                ? { reverseRetryAttempts: stats.reverseRetryAttempts, reconnectAttempts: stats.reconnectAttempts, selfHealing: stats.selfHealing }
                : {},
            dedup: { windowSeconds: config.dedupWindowSeconds },
            writeGate: this.outbound.writeGateStats(),
            ...(recorder !== undefined ? { recorder: { enabled: true, redact: recorder.redact, written: recorder.getStats().written } } : {}),
            ...(inject !== undefined
                ? {
                    inject: {
                        enabled: true, dryRun: inject.intercepting, consumed: inject.getStats().consumed,
                        intercepted: inject.getStats().intercepted, skippedHistory: inject.getStats().skippedHistory,
                    },
                }
                : {}),
            ...(trace !== undefined ? { trace } : {}),
            retiredSessions: [...this.registry.retiredSessionIds],
            configSnapshot: redactSnapshot(config),
            secrets: collectConfigSecrets(config),
            failureRefs: () => this.failureRefs.recent(),
            log: (level, message) => this.log(level, message),
        };
    }
    /** 给 actions 的 /doctor 端口：健康报告、诊断包、参考号校验。 */
    healthPort() {
        return {
            report: () => healthReport(this.healthDeps()),
            exportDiagnostics: triggerRef => exportDiagnostics({
                ...this.healthDeps(), ...(triggerRef !== undefined && triggerRef !== '' ? { triggerRef } : {}),
            }),
            isFailureRef: value => isFailureRef(value),
        };
    }
    /** 当前有活跃回合的 QQ 会话（只看 TurnRunner 运行态；空闲会话/仅 agent 状态不算），供设置保存/重启前检查。 */
    activeTurns() {
        const out = [];
        for (const chatId of this.registry.chats.keys())
            if (this.turn.activeTurnRole(chatId) !== undefined)
                out.push(chatId);
        return out;
    }
    /** 主动搭话用：有会话映射的 chat 列表（含空闲淘汰、等消息 resume 的）。 */
    chatIds() { return [...new Set([...this.registry.chats.keys(), ...this.registry.mappedChatIds()])]; }
    /** 主动搭话用：该 chat 是否忙（运行中回合或 agent running，含网页发起的轮）。 */
    chatBusy(chatId) { return this.turn.isBusy(chatId); }
    /** 主动开口用：该 chat 最后一条真实 QQ 消息的时间（毫秒，持久化在 chat-sessions.json）；还没收到过返回 undefined。 */
    lastMessageAtOf(chatId) { return this.registry.getSettings(chatId).lastUserMessageAt; }
    /** 设置页「不想说话」只读项：每个有会话映射的 chat 一项（私聊在前、群聊在后），自带截止时间。 */
    silentChatList() {
        const now = Date.now();
        const ids = new Set([
            ...this.registry.chats.keys(), ...this.registry.mappedChatIds(), ...this.registry.silenceWindows().map(window => window.chatId),
        ]);
        const list = [];
        for (const chatId of ids) {
            if (!chatId.startsWith('private:') && !chatId.startsWith('group:'))
                continue;
            const until = this.registry.getSettings(chatId).silentUntil;
            list.push({ chatId, until: typeof until === 'number' && until > now ? until : 0 });
        }
        list.sort((a, b) => Number(b.chatId.startsWith('private:')) - Number(a.chatId.startsWith('private:')) || a.chatId.localeCompare(b.chatId));
        return list;
    }
    /** 主动搭话注入：直接给该 chat 起一轮（不走 QQ 信封、不当真实用户消息）；返回是否投出。 */
    async injectInitiative(chatId, text) {
        if (this.stopping)
            return false;
        try {
            const result = await this.turn.dispatch(chatId, { text, role: 'admin', userMessage: false, steerable: false, claimUserSource: false });
            this.log(result.kind === 'rejected' ? 'warn' : 'info', '主动开口 ' + chatId + ': ' + result.kind + (result.reason !== undefined ? ' (' + result.reason + ')' : ''));
            return result.kind !== 'rejected';
        }
        catch (error) {
            this.log('warn', '主动开口失败 (' + chatId + '): ' + describeError(error));
            return false;
        }
    }
    diagnostics() {
        const config = this.deps.config;
        const stats = this.deps.connection.stats?.();
        const reverse = reverseListenAddress(config.reverseUrl);
        return {
            connection: {
                connected: this.deps.connection.connected, selfId: this.deps.connection.selfId,
                mode: stats?.mode ?? config.mode, host: reverse.host, port: reverse.port,
                ...(stats !== undefined ? { reverseRetryAttempts: stats.reverseRetryAttempts, reconnectAttempts: stats.reconnectAttempts, selfHealing: stats.selfHealing } : {}),
            },
            writeGate: this.outbound.writeGateStats(), retiredSessions: [...this.registry.retiredSessionIds],
            pendingSends: this.outbound.pendingCount(), chats: this.registry.chats.size,
        };
    }
    /** 启动：挂连接事件与输入状态监听 → 回复账本/标题 → 回合块（对账活 agent、订阅 session/event、恢复 deferred、预热尾巴）。 */
    start() {
        this.started ??= this.doStart();
        return this.started;
    }
    async doStart() {
        const startedAt = Date.now();
        this.stopping = false;
        await this.deps.hostReady?.();
        const { connection, config } = this.deps;
        if (connection.selfId === '')
            connection.selfId = config.botQQ;
        connection.onEvent = event => { void this.handleInbound(event); };
        connection.onStatus = status => this.handleStatus(status);
        if (connection.connected)
            void this.fetchBotNickname();
        connection.onFailure = (stage, detail) => this.registerConnectionFailure(stage, detail);
        this.sessionOff = this.deps.sessionEvents.on('session/event', (session, event) => this.onSessionEvent(session, event));
        if (config.stateDir !== '')
            this.replyMids.attach(join(config.stateDir, REPLY_MIDS_FILE));
        await this.titles.load();
        await this.history.prune().catch(error => this.log('warn', '历史记录清理失败: ' + describeError(error)));
        await this.turn.start();
        this.log('info', 'bridge ready (' + this.registry.chats.size + ' resumed chat(s))');
        this.emitTrace('startup', true, 'bridge 就绪', undefined, Date.now() - startedAt, { chats: this.registry.chats.size });
    }
    /** 停止：不 dispose agent（只摘渠道、存映射）；注入由 index 先停；尾部 flush trace/录制。 */
    async stop() {
        if (this.stopping) {
            await this.history.flush().catch(() => undefined);
            return;
        }
        this.stopping = true;
        if (this.sessionOff !== undefined) {
            try {
                this.sessionOff();
            }
            catch { /* 退订失败不影响停止 */ }
            this.sessionOff = undefined;
        }
        for (const chatId of [...this.typing.keys()])
            this.stopTyping(chatId, true);
        for (const cleanup of [...this.scopeCleanups.values()]) {
            try {
                cleanup();
            }
            catch (error) {
                this.log('warn', 'channel scope cleanup failed: ' + describeError(error));
            }
        }
        this.scopeCleanups.clear();
        try {
            await this.inbound.stop();
        }
        catch (error) {
            this.log('warn', 'inbound stop failed: ' + describeError(error));
        }
        try {
            await this.turn.stopAll();
        }
        catch (error) {
            this.log('warn', 'turn stop failed: ' + describeError(error));
        }
        try {
            await this.registry.stop();
        }
        catch (error) {
            this.log('warn', 'registry stop failed: ' + describeError(error));
        }
        try {
            await this.tails.stop();
        }
        catch (error) {
            this.log('debug', 'tails stop failed: ' + describeError(error));
        }
        try {
            await this.titles.stop();
        }
        catch (error) {
            this.log('debug', 'titles stop failed: ' + describeError(error));
        }
        try {
            await this.outbound.stop();
        }
        catch (error) {
            this.log('warn', 'outbound stop failed: ' + describeError(error));
        }
        await this.history.flush().catch(error => this.log('debug', 'history flush failed: ' + describeError(error)));
        try {
            this.replyMids.stop();
        }
        catch (error) {
            this.log('debug', 'reply-mid stop failed: ' + describeError(error));
        }
        try {
            await this.traceSink?.flush();
        }
        catch (error) {
            this.log('debug', 'trace flush failed: ' + describeError(error));
        }
        try {
            await this.recorder?.flush();
        }
        catch (error) {
            this.log('debug', 'recorder flush failed: ' + describeError(error));
        }
    }
    /** 连接事件入口（index / 注入通道共用；注入帧不录制；trace 包裹入站事件）。 */
    async handleInbound(event, opts = {}) {
        const sink = this.traceSink;
        const traceId = currentInjectRound()?.traceId ?? newTraceId(sink?.now() ?? Date.now());
        if (this.stopping) {
            if (sink?.enabled === true)
                sink.emit({ traceId, stage: 'inbound', ok: false, reason: TRACE_REASONS.inboundStopping, chatId: event.target });
            this.log('debug', '插件停止中，入站消息丢弃');
            return;
        }
        if (event.type === 'message' && opts.injected !== true && this.deps.policy.admit(event.target, event.userId).allowed) {
            this.registry.getSettings(event.target).lastUserMessageAt = Date.now();
            this.registry.saveMappingDebounced();
        }
        const messageId = event.type === 'message' && event.messageId !== '' ? event.messageId : undefined;
        const scope = sink !== undefined && sink.enabled ? sink.scope(traceId, event.target, messageId) : undefined;
        const recordSession = opts.injected === true ? undefined : this.recorder?.begin(event);
        const run = async () => {
            if (sink?.enabled === true) {
                const messageType = event.type === 'notice' ? 'notice' : event.target.startsWith('group:') ? 'group' : 'private';
                sink.emit({
                    traceId, stage: 'inbound', ok: true, reason: TRACE_REASONS.inboundReceived, chatId: event.target,
                    ...(messageId !== undefined ? { messageId } : {}), data: { messageType },
                });
            }
            try {
                await this.inbound.handleEvent(event, opts);
            }
            catch (error) {
                this.log('error', '入站处理失败: ' + describeError(error));
            }
        };
        try {
            await runWithRecord(recordSession, () => runWithTrace(scope, run));
        }
        finally {
            recordSession?.end();
        }
    }
    /** 重连/启动回补（水位与防重都在 inbound）。 */
    async replayMissed() {
        try {
            return await this.inbound.replayMissed();
        }
        catch (error) {
            this.log('warn', '启动期回补失败: ' + describeError(error));
            return 0;
        }
    }
    /**
     * 宿主删除会话后的清理：registry 用 sessionPersistence.stat 确认日志已不在才清映射/绑定/可切回/退休，
     * 再对被清绑定的 chat 清 chat-tails（覆盖活绑定与 mapping-only）。不改 reply-mid/seen/去重/workspace。
     */
    async handleSessionRemoved(sessionId) {
        const empty = { cleaned: false, currentChats: [] };
        if (typeof sessionId !== 'string' || sessionId.trim() === '')
            return empty;
        if (this.stopping) {
            this.log('debug', '插件停止中，忽略会话删除事件: ' + sessionId);
            return empty;
        }
        let result;
        try {
            result = await this.registry.forgetRemovedSession(sessionId);
        }
        catch (error) {
            this.log('warn', '会话删除清理失败 (' + sessionId + '): ' + describeError(error));
            return empty;
        }
        for (const chatId of result.currentChats) {
            try {
                await this.tails.read(chatId); // 确保缓存已加载（启动预热可能未完成），drop 才落得下
                this.tails.drop(chatId);
            }
            catch (error) {
                this.log('warn', 'chat-tails 清理失败 (' + chatId + '): ' + describeError(error));
            }
        }
        if (result.changed) {
            this.log('info', '已清理被删除会话的插件状态: ' + sessionId + (result.currentChats.length > 0 ? '（chats: ' + result.currentChats.join(', ') + '）' : ''));
        }
        else {
            this.log('debug', '会话删除事件无需清理: ' + sessionId);
        }
        return { cleaned: result.changed, currentChats: result.currentChats };
    }
    /** 模块 trace 汇聚：录制决策、转发 host、维护 dispatch→注入轮次绑定。 */
    routeTrace(chatId, event) {
        const record = currentRecord();
        if (record !== undefined) {
            record.note({ stage: event.stage, ...(event.ok !== undefined ? { ok: event.ok } : {}), ...(event.reason !== undefined ? { reason: event.reason } : {}) });
        }
        const scope = currentTrace();
        if (scope !== undefined && event.stage === 'dispatch')
            this.traceByChat.set(chatId, scope.traceId);
        const sink = this.traceSink;
        if (sink !== undefined && sink.enabled) {
            sink.emit({
                traceId: scope?.traceId ?? this.traceByChat.get(chatId) ?? currentInjectRound()?.traceId ?? newTraceId(sink.now()),
                chatId, stage: event.stage,
                ...(event.ok !== undefined ? { ok: event.ok } : {}), ...(event.reason !== undefined ? { reason: event.reason } : {}),
                ...(event.data !== undefined ? { data: event.data } : {}),
            });
        }
        if (event.stage === 'dispatch' && event.ok !== false) {
            const round = currentInjectRound();
            if (round !== undefined) {
                this.injectRoundByChat.set(chatId, round.traceId);
                this.inject?.noteDispatch(chatId, round);
            }
            else {
                this.injectRoundByChat.delete(chatId);
                this.inject?.noteDispatch(chatId, undefined);
            }
        }
    }
    handleStatus(status) {
        this.emitTrace('connection', status.connected, status.connected ? 'OneBot 已连接' : 'OneBot 已断开', undefined, undefined, { mode: status.mode });
        this.log(status.connected ? 'info' : 'warn', 'OneBot ' + (status.connected ? 'connected' : 'disconnected'));
        if (!status.connected || this.stopping)
            return;
        void this.outbound.drainPendingSends().catch(error => this.log('warn', '离线队列补发失败: ' + describeError(error)));
        void this.replayMissed();
        void this.fetchBotNickname();
    }
    async fetchBotNickname() {
        try {
            const data = await this.deps.connection.callApi('get_login_info', {});
            const nickname = typeof data?.nickname === 'string' ? data.nickname.trim() : '';
            if (nickname !== '')
                this.botNickname = nickname;
        }
        catch (error) {
            this.log('debug', '取机器人昵称失败: ' + describeError(error));
        }
    }
    /** 宿主 session/event：私聊回合开始/结束驱动输入状态（不随 trace 开关变化）。 */
    onSessionEvent(session, event) {
        if (this.stopping)
            return;
        const type = String(event.type ?? '');
        if (type !== 'turn/start' && type !== 'turn/end')
            return;
        const chatId = this.registry.chatForSession(String(session.id));
        if (chatId === undefined)
            return;
        if (type === 'turn/start')
            this.startTyping(chatId);
        else
            this.stopTyping(chatId);
    }
    async handleCommand(command) {
        if (this.actions === undefined)
            return true;
        return (await this.actions.onCommand(command)) !== false;
    }
    onChatRemoved(session) {
        this.stopTyping(session.chatId);
        try {
            this.turn.onChatRemoved(session.chatId);
        }
        catch (error) {
            this.log('warn', 'turn runtime cleanup failed: ' + describeError(error));
        }
        try {
            this.actions?.forgetChat(session.chatId);
        }
        catch (error) {
            this.log('debug', 'actions chat cleanup failed: ' + describeError(error));
        }
        try {
            this.inject?.clearChat(session.chatId);
        }
        catch { /* 注入轮次清理失败不影响会话移除 */ }
        this.injectRoundByChat.delete(session.chatId);
        this.traceByChat.delete(session.chatId);
    }
    onOccupied(chatId) {
        void this.outbound.sendText(chatId, SESSION_OCCUPIED_NOTICE, { bubbles: false, queuable: true }).catch(error => {
            this.log('debug', '占用提示发送失败: ' + describeError(error));
        });
    }
    onReaction(chatId, messageId) {
        const config = this.deps.config;
        if (config.reactionOnMention !== true)
            return;
        const id = Number(messageId);
        if (!Number.isFinite(id))
            return;
        void this.call('set_msg_emoji_like', { message_id: id, emoji_id: String(config.reactionEmoji ?? 178) }, chatId).catch(error => {
            this.log('debug', '表情回执失败（set_msg_emoji_like 不受支持或连接不可用）: ' + describeError(error));
        });
    }
    emitTrace(stage, ok, reason, chatId, ms, data) {
        const sink = this.traceSink;
        if (sink === undefined || !sink.enabled)
            return;
        sink.emit({
            traceId: newTraceId(sink.now()), stage, ok, reason,
            ...(chatId !== undefined ? { chatId } : {}),
            ...(ms !== undefined ? { ms } : {}),
            ...(data !== undefined ? { data } : {}),
        });
    }
    /** 连接失败：发参考号、记最近故障、落 trace 与日志；返回裸参考号（连接层自己拼日志后缀）。 */
    registerConnectionFailure(stage, detail) {
        const ref = this.failureRefs.mint('conn');
        this.failureRefs.record({ ref, kind: 'conn', ts: Date.now(), stage, detail });
        const sink = this.traceSink;
        if (sink !== undefined && sink.enabled) {
            sink.emit({ traceId: newTraceId(sink.now()), stage: 'connection', ok: false, reason: detail, data: { ref, refKind: 'conn' } });
        }
        this.log('error', '故障参考号 ' + ref + ' [' + stage + ']: ' + detail);
        return ref;
    }
    /** 回合/命令失败：带 chat 的 traceId 落 trace，记入最近故障；返回参考号。 */
    mintMessageFailure(stage, detail, chatId) {
        const ref = this.failureRefs.mint('msg');
        const traceId = this.traceByChat.get(chatId);
        this.failureRefs.record({ ref, kind: 'msg', ts: Date.now(), stage, detail, ...(traceId !== undefined ? { traceId } : {}) });
        const sink = this.traceSink;
        if (sink !== undefined && sink.enabled) {
            sink.emit({
                traceId: traceId ?? newTraceId(sink.now()), stage, ok: false, reason: detail, chatId,
                data: { ref, refKind: 'msg' },
            });
        }
        this.log('error', '故障参考号 ' + ref + ' [' + stage + ']: ' + detail);
        return ref;
    }
    startTyping(chatId) {
        if (this.stopping)
            return;
        const ref = parseTarget(chatId);
        if (ref?.kind !== 'private')
            return;
        this.stopTyping(chatId, false);
        const pulse = () => {
            if (this.stopping || !this.deps.connection.connected)
                return;
            void this.call('set_input_status', { user_id: Number(ref.id), event_type: 1 }, chatId).catch(() => undefined);
        };
        pulse();
        const timer = setInterval(pulse, TYPING_PULSE_MS);
        timer.unref?.();
        this.typing.set(chatId, timer);
    }
    stopTyping(chatId, force = false) {
        const timer = this.typing.get(chatId);
        if (timer !== undefined) {
            clearInterval(timer);
            this.typing.delete(chatId);
        }
        if (timer === undefined && !force)
            return;
        const ref = parseTarget(chatId);
        if (ref?.kind !== 'private' || !this.deps.connection.connected)
            return;
        void this.call('set_input_status', { user_id: Number(ref.id), event_type: 0 }, chatId).catch(() => undefined);
    }
    /** agent scope：平台提示词 section + actions 贡献（工具/提问/审批/卡片）；重装前先摘旧贡献。 */
    installChannelScope(agentCtx, chatId) {
        const previous = this.scopeCleanups.get(agentCtx);
        if (previous !== undefined) {
            try {
                previous();
            }
            catch (error) {
                this.log('debug', 'previous channel scope cleanup failed: ' + describeError(error));
            }
        }
        const disposers = [];
        try {
            const buildSection = () => buildPromptSection(chatId, this.deps.config, this.prompts, { commands: this.actions?.commands ?? DEFAULT_SLASH_COMMANDS });
            let latest = buildSection();
            disposers.push(agentCtx.systemPrompt.section({
                name: latest.name,
                order: latest.order,
                text: () => {
                    try {
                        latest = buildSection();
                    }
                    catch (error) {
                        this.log('warn', 'channel prompt section rebuild failed, reusing previous text: ' + describeError(error));
                    }
                    return latest.text;
                },
            }));
            const actionCleanup = this.actions?.installAgentScope(agentCtx, chatId);
            if (actionCleanup !== undefined)
                disposers.push(actionCleanup);
        }
        catch (error) {
            for (const dispose of disposers.splice(0)) {
                try {
                    void dispose();
                }
                catch { /* 清理失败不掩盖原始错误 */ }
            }
            throw error;
        }
        const cleanup = () => {
            if (this.scopeCleanups.get(agentCtx) === cleanup)
                this.scopeCleanups.delete(agentCtx);
            for (const dispose of disposers.splice(0)) {
                try {
                    void dispose();
                }
                catch (error) {
                    this.log('warn', 'channel scope cleanup failed: ' + describeError(error));
                }
            }
        };
        this.scopeCleanups.set(agentCtx, cleanup);
        return cleanup;
    }
}
/**
 * 离线回放用的隔离管线：假 agent / 假连接（写操作计数并 dry-run），真实 inbound→turn→outbound；
 * 不接 actions（命令只记已处理）、不落录制；trace 走传入 sink。
 */
export function createReplayPipelineFactory(base) {
    const log = base.log ?? (() => undefined);
    return async (options) => {
        const config = {
            ...base.config, stateDir: options.stateDir, mediaDir: options.mediaDir,
            traceEnabled: true, recordInbound: false, injectEnabled: false, interimMessages: false, deferredTimeoutMs: 0,
            chatIdleEvictDays: 0, titleSyncEnabled: false, sendErrorNotice: false, firstMessageAsUser: false,
        };
        const trace = options.trace;
        let intercepted = 0;
        const replayWrite = (action, params, chatId) => {
            if (!isWriteAction(action))
                throw new Error('回放沙箱：OneBot 读调用不可用（' + action + '）');
            intercepted += 1;
            trace.emit({
                traceId: currentTrace()?.traceId ?? newTraceId(trace.now()), stage: 'replay', ok: true,
                ...(chatId !== undefined && chatId !== '' ? { chatId } : {}),
                reason: TRACE_REASONS.replayIntercepted + '：' + action, data: { action, text: outboundTextOf(params) },
            });
            return { status: 'dry-run', retcode: 0, data: { message_id: INTERCEPTED_MESSAGE_ID } };
        };
        const connection = {
            connected: true, selfId: config.botQQ, onEvent: () => undefined, onStatus: () => undefined,
            callApi: async (action, params = {}) => replayWrite(action, params),
            sendMessage: async (target, segments) => { replayWrite('send_msg', { message: segments }, String(target)); return String(INTERCEPTED_MESSAGE_ID); },
            sendForward: async (target, nodes) => {
                replayWrite(target.startsWith('group:') ? 'send_forward_msg' : 'send_private_forward_msg', { messages: nodes }, String(target));
                return String(INTERCEPTED_MESSAGE_ID);
            },
        };
        const agentCtx = {
            systemPrompt: { section: () => () => undefined }, tools: { register: () => () => undefined },
            on: () => () => undefined, get: () => undefined,
        };
        const agents = {
            create: async (opts) => {
                const sessionId = String(opts.sessionId);
                const agent = {
                    session: { id: sessionId, seq: 0, header: { cwd: config.workspacePath || process.cwd() } },
                    status: 'idle', ctx: agentCtx, followup: () => undefined, steer: () => undefined, cancel: () => undefined,
                    whenIdle: async () => undefined,
                };
                if (typeof opts.setup === 'function')
                    await opts.setup(agentCtx, agent);
                return { agent: agent, dispose: async () => undefined };
            },
            resume: async () => { throw new Error('回放沙箱：不恢复会话'); },
            get: () => undefined,
            list: () => [],
        };
        const bridge = new ChatBridge({
            config, log, policy: base.policy, connection,
            media: new MediaStore({
                dir: options.mediaDir, ttlHours: config.tempTtlHours, imageMaxSize: config.inboundImageMaxPx,
                maxBytes: config.inboundFileMaxBytes, allowPrivateHosts: config.allowPrivateHosts, fileRefRoots: config.fileRefRoots,
                allowCidrs: config.allowCidrs, log: (level, message) => log(level, message),
            }),
            transcriber: { enabled: false, transcribe: async () => '' },
            agents, agentEvents: { on: () => () => undefined },
            sessionEvents: { on: () => () => undefined },
            sessions: { flush: async () => undefined }, ledger: new ReplyMidLedger(), traceSink: trace, historyDir: '',
            registryTiming: { acquireTimeoutMs: 200, acquireIntervalMs: 20 },
        });
        await bridge.start();
        return {
            handleEvent: async (event) => { await bridge.handleInbound(event, { injected: true }); },
            stop: async () => { await bridge.stop(); },
            interceptedOutbound: () => intercepted,
        };
    };
}
