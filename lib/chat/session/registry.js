import { installModelSelection } from '@deepseek-ai/dsh-agent';
import { SessionId as makeSessionId } from '@deepseek-ai/dsh-session';
import { constants, copyFile } from 'node:fs/promises';
import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { atomicWriteJson, DebouncedTask, readJsonFile, SerialQueue } from '../../shared/store.js';
import { chatTargetOfSessionId, describeError, sessionIdForChat } from './chat.js';
export const MAPPING_FILE = 'chat-sessions.json';
export const RETIRED_FILE = 'retired-sessions.json';
export const SWITCHABLE_FILE = 'switchable-sessions.json';
export const SWITCHABLE_CAP = 20;
export const OCCUPIED_NOTICE_INTERVAL_MS = 5 * 60_000;
export const DEFAULT_ACQUIRE_TIMEOUT_MS = 10_000;
export const DEFAULT_ACQUIRE_INTERVAL_MS = 500;
export const DEFAULT_MAPPING_SAVE_DEBOUNCE_MS = 2_000;
/** 占用超时提示；bridge 的 onOccupied 回调把它交给出站。 */
export const SESSION_OCCUPIED_NOTICE = '当前会话正被另一个实例占用，为避免丢失上下文未新建会话；稍后会自动重试，若持续占用请重启 DSH 宿主后再试。';
export class ChatSessionError extends Error {
    code;
    chatId;
    sessionId;
    constructor(code, chatId, sessionId, cause) {
        super('chat session ' + code + ' for ' + chatId + (sessionId !== undefined && sessionId !== '' ? ' @ ' + sessionId : '') + (cause !== undefined ? ': ' + describeError(cause) : ''), { cause });
        this.code = code;
        this.chatId = chatId;
        this.sessionId = sessionId;
        this.name = 'ChatSessionError';
    }
}
/** 类名 + name + message 一起认（宿主版本可能只改文案或只改类名）。 */
function errorSignature(error) {
    if (!(error instanceof Error))
        return String(error ?? '');
    return [error.name, error.constructor?.name ?? '', error.message].filter(part => part !== '').join(' ');
}
export function isWriteLockError(error) {
    return /already owned by an active write handle|SessionAlreadyOwned|WriteHandleOwned/i.test(errorSignature(error));
}
/** 会话不存在/从未落盘；与「日志仍在磁盘但读取失败」分开（后者不能 retire）。 */
export function isSessionMissingError(error) {
    return /not persisted|session not found|no such session|ENOENT|does not exist|failed to open|SessionNotFound|SessionMissing/i.test(errorSignature(error));
}
/** 会话自己记录的预设：最新一条 agent-preset/selected，其次创建 header。 */
export function resolveRecordedPreset(inspection) {
    for (let index = inspection.events.length - 1; index >= 0; index -= 1) {
        const event = inspection.events[index];
        if (event?.type === 'agent-preset/selected' && typeof event.data?.agentPreset === 'string')
            return event.data.agentPreset;
    }
    return inspection.meta.agentPreset;
}
function statePath(dir, file) {
    if (dir === '')
        return '';
    return dir.endsWith('/') || dir.endsWith('\\') ? dir + file : dir + '/' + file;
}
/** 无持久设置写裸字符串；有则写对象（过期静音窗不落盘）。 */
function persistEntry(sessionId, s, now) {
    const ws = s?.workspacePath !== undefined && s.workspacePath !== '' ? s.workspacePath : undefined;
    const silent = s?.silentUntil !== undefined && s.silentUntil > now ? s.silentUntil : undefined;
    const lastUserMessageAt = s?.lastUserMessageAt !== undefined && s.lastUserMessageAt > 0 ? s.lastUserMessageAt : undefined;
    if (s === undefined || (s.interimOverride === undefined && s.goal === undefined && ws === undefined && silent === undefined && lastUserMessageAt === undefined))
        return sessionId;
    return {
        session: sessionId,
        ...(lastUserMessageAt !== undefined ? { lastUserMessageAt } : {}),
        ...(s.interimOverride !== undefined ? { interimOverride: s.interimOverride } : {}),
        ...(s.goal !== undefined ? { goal: s.goal } : {}),
        ...(ws !== undefined ? { workspacePath: ws } : {}),
        ...(silent !== undefined ? { silentUntil: silent } : {}),
    };
}
export class ChatRegistry {
    chats = new Map();
    bySession = new Map();
    policy;
    /** 永久退休/损坏 + 软退休（可切回）的会话 id；副本在 retired-sessions.json。 */
    retiredSessionIds = new Set();
    deps;
    now;
    timing;
    chatSettings = new Map();
    /** 持久映射：活绑定、等待恢复、占用保留、空闲淘汰；设置另放 chatSettings。 */
    mapping = new Map();
    handles = new Map();
    scopes = new Map();
    scopeRefreshNeeded = new Set();
    brokenSessions = new Set();
    switchableByChat = new Map();
    locks = new Map();
    pending = new Map();
    waiters = new Map();
    occupiedAt = new Map();
    queue = new SerialQueue();
    saver;
    warnedCwds = new Set();
    eventsOff = [];
    fallbackWarned = false;
    stopping = false;
    started;
    subscribed = false;
    pruning;
    constructor(deps) {
        this.deps = deps;
        this.policy = deps.policy;
        this.now = deps.now ?? (() => Date.now());
        this.timing = {
            acquireTimeoutMs: deps.timing?.acquireTimeoutMs ?? DEFAULT_ACQUIRE_TIMEOUT_MS,
            acquireIntervalMs: deps.timing?.acquireIntervalMs ?? DEFAULT_ACQUIRE_INTERVAL_MS,
            occupiedNoticeIntervalMs: deps.timing?.occupiedNoticeIntervalMs ?? OCCUPIED_NOTICE_INTERVAL_MS,
            mappingSaveDebounceMs: deps.timing?.mappingSaveDebounceMs ?? DEFAULT_MAPPING_SAVE_DEBOUNCE_MS,
        };
        this.saver = new DebouncedTask(this.timing.mappingSaveDebounceMs, () => this.saveMapping(), { unref: true });
    }
    log(level, message) {
        try {
            this.deps.log?.(level, message);
        }
        catch { /* 日志回调失败不能打断会话生命周期 */ }
    }
    isStopping() {
        if (this.stopping)
            return true;
        try {
            return this.deps.isStopping?.() === true;
        }
        catch {
            return false;
        }
    }
    // ------------------------------------------------------------------ start / stop
    /** 启动对账：读 retired/switchable/mapping → 主动用 agents.get/list 对一遍活 agent，缺的 resume 一次。幂等。 */
    start() {
        return (this.started ??= this.doStart());
    }
    async doStart() {
        if (this.isStopping())
            return;
        this.subscribe();
        await Promise.all([this.loadRetired(), this.loadSwitchable(), this.loadMapping()]);
        await this.pruneMissingSessions();
        await this.reconcileLiveAgents();
    }
    /** 清掉已不在磁盘（被宿主删除/归档）的退休与可切回记录；stat 失败或无持久层时保守不动。 */
    pruneMissingSessions() {
        this.pruning ??= this.doPruneMissingSessions().finally(() => { this.pruning = undefined; });
        return this.pruning;
    }
    async doPruneMissingSessions() {
        if (this.isStopping() || this.deps.sessionPersistence === undefined)
            return;
        const ids = new Set([...this.retiredSessionIds, ...this.brokenSessions]);
        for (const list of this.switchableByChat.values())
            for (const entry of list)
                ids.add(entry.id);
        if (ids.size === 0)
            return;
        const active = new Set();
        for (const session of this.chats.values())
            active.add(String(session.sessionId));
        const gone = new Set();
        for (const id of ids) {
            if (active.has(id) || this.liveAgent(id) !== undefined)
                continue;
            if (await this.sessionLogState(id) === 'absent')
                gone.add(id);
        }
        if (gone.size === 0)
            return;
        let retiredChanged = false;
        let switchableChanged = false;
        for (const id of gone) {
            if (this.retiredSessionIds.delete(id))
                retiredChanged = true;
            if (this.brokenSessions.delete(id))
                retiredChanged = true;
        }
        for (const [chatId, list] of [...this.switchableByChat]) {
            const next = list.filter(entry => !gone.has(entry.id));
            if (next.length === list.length)
                continue;
            switchableChanged = true;
            if (next.length === 0)
                this.switchableByChat.delete(chatId);
            else
                this.switchableByChat.set(chatId, next);
        }
        let mappingChanged = false;
        for (const [chatId, mapped] of [...this.mapping]) {
            if (!gone.has(mapped))
                continue;
            this.mapping.delete(chatId);
            mappingChanged = true;
        }
        if (retiredChanged)
            await this.saveRetired();
        if (switchableChanged)
            await this.saveSwitchable();
        if (mappingChanged)
            await this.saveMapping();
        this.log('info', 'pruned missing sessions: ' + [...gone].join(', '));
    }
    /** 停插件：保存映射 → 摘渠道 → 清内存绑定；不 dispose agent（新实例靠 get/list 对账接管）。 */
    async stop() {
        if (this.stopping) {
            await this.queue.idle();
            return;
        }
        this.stopping = true;
        for (const off of this.eventsOff.splice(0)) {
            try {
                off();
            }
            catch { /* 取消订阅失败不影响停止 */ }
        }
        this.wakeAllWaiters();
        this.saver.cancel();
        await this.saveMapping();
        for (const chatId of [...this.chats.keys()]) {
            const session = this.chats.get(chatId);
            if (session !== undefined)
                this.notifyRemoved(session);
            this.detachScope(chatId);
        }
        this.chats.clear();
        this.bySession.clear();
        this.handles.clear();
        this.scopes.clear();
        this.scopeRefreshNeeded.clear();
        this.pending.clear();
        await this.queue.idle();
    }
    // ------------------------------------------------------------------ host events
    subscribe() {
        if (this.subscribed)
            return;
        this.subscribed = true;
        const events = this.deps.events;
        if (events === undefined)
            return;
        try {
            this.eventsOff.push(events.on('agent/created', payload => this.wake(String(payload.agent.session.id))));
            this.eventsOff.push(events.on('agent/disposed', payload => this.onAgentDisposed(payload.agent)));
            this.eventsOff.push(events.on('agent/status', payload => this.onAgentStatus(payload.agent, payload.status)));
        }
        catch (error) {
            this.log('warn', 'agent event subscription failed: ' + describeError(error));
        }
    }
    onAgentDisposed(agent) {
        const sessionId = String(agent.session.id);
        this.wake(sessionId);
        const chatId = this.bySession.get(sessionId);
        const session = chatId === undefined ? undefined : this.chats.get(chatId);
        if (chatId === undefined || session === undefined || session.agent !== agent)
            return;
        this.dropBinding(chatId);
        this.log('info', 'session agent disposed for ' + chatId + ' (' + sessionId + '); mapping kept');
    }
    onAgentStatus(agent, status) {
        if (this.isStopping())
            return;
        const chatId = this.bySession.get(String(agent.session.id));
        const session = chatId === undefined ? undefined : this.chats.get(chatId);
        if (chatId === undefined || session === undefined || session.agent !== agent)
            return;
        if (status === 'idle') {
            if (this.scopeRefreshNeeded.delete(chatId))
                this.reinstallScope(chatId, session);
            else
                this.ensureScope(chatId, session);
        }
    }
    wake(sessionId) {
        const set = this.waiters.get(sessionId);
        if (set !== undefined)
            for (const done of [...set])
                done();
    }
    wakeAllWaiters() {
        for (const set of [...this.waiters.values()])
            for (const done of [...set])
                done();
    }
    /** 等 agent/created 或超时；只按 sessionId 唤醒（别的会话建 agent 不打断等待）。 */
    waitForAgentEvent(sessionId, ms) {
        if (ms <= 0)
            return Promise.resolve();
        return new Promise(resolvePromise => {
            let set = this.waiters.get(sessionId);
            if (set === undefined) {
                set = new Set();
                this.waiters.set(sessionId, set);
            }
            let settled = false;
            let timer;
            const done = () => {
                if (settled)
                    return;
                settled = true;
                if (timer !== undefined)
                    clearTimeout(timer);
                set?.delete(done);
                if (set?.size === 0)
                    this.waiters.delete(sessionId);
                resolvePromise();
            };
            set.add(done);
            timer = setTimeout(done, ms);
            timer.unref?.();
        });
    }
    // ------------------------------------------------------------------ queries
    getSession(chatId) { return this.chats.get(chatId); }
    chatForSession(sessionId) { return this.bySession.get(sessionId); }
    /** 回合忙闲：agent 在跑，或回合层报忙；与映射写锁无关。 */
    isBusy(chatId) {
        const session = this.chats.get(chatId);
        if (session === undefined)
            return false;
        if (session.agent.status === 'running')
            return true;
        try {
            return this.deps.isTurnBusy?.(chatId) === true;
        }
        catch {
            return false;
        }
    }
    noteActivity(chatId) {
        const session = this.chats.get(chatId);
        if (session !== undefined)
            session.lastActivityAt = this.now();
    }
    /** actions 工具门控：有 QQ 绑定按当前回合档位；无绑定（宿主/网页会话）按管理员档放开。 */
    toolAccessForSession(sessionId) {
        const unknown = { role: undefined, admin: true, allTools: true, memberTier: false };
        const chatId = sessionId === undefined ? undefined : this.bySession.get(sessionId);
        const session = chatId === undefined ? undefined : this.chats.get(chatId);
        return session !== undefined && String(session.sessionId) === sessionId ? this.policy.toolAccess(session.activeTurnRole) : unknown;
    }
    // ------------------------------------------------------------------ settings / cwd / preset
    getSettings(chatId) {
        let settings = this.chatSettings.get(chatId);
        if (settings === undefined) {
            settings = {};
            this.chatSettings.set(chatId, settings);
        }
        return settings;
    }
    silenceWindows() {
        const now = this.now();
        const windows = [];
        for (const [chatId, settings] of this.chatSettings)
            if (settings.silentUntil !== undefined && settings.silentUntil > now)
                windows.push({ chatId, until: settings.silentUntil });
        return windows;
    }
    /** /workspace 在 chat 未 live 时切换：映射里的旧会话按「退休 + 可切回」处理，避免下条消息 resume 回旧工作区。 */
    noteWorkspaceOverride(chatId) {
        if (this.chats.has(chatId))
            return;
        const mapped = this.mapping.get(chatId);
        if (mapped === undefined)
            return;
        this.retiredSessionIds.add(mapped);
        this.recordSwitchable(chatId, mapped);
        void this.saveRetired();
        this.mapping.delete(chatId);
        void this.saveMapping();
    }
    async sessionIdFromMapping(chatId) { return this.mapping.get(chatId); }
    /** 已有会话映射的 chat（含被空闲淘汰、下条消息会 resume 的）。 */
    mappedChatIds() { return [...this.mapping.keys()]; }
    configuredPreset(chatId) {
        const group = this.deps.config.agentPresetGroup ?? '';
        const base = this.deps.config.agentPreset ?? '';
        const preset = String(chatId).startsWith('group:') && group !== '' ? group : base;
        return preset === '' ? undefined : preset;
    }
    async resolvePresetId(chatId) {
        const override = this.getSettings(chatId).presetOverride;
        if (override !== undefined && override !== '')
            return override;
        const presets = this.deps.agentPresets;
        if (presets === undefined)
            return undefined;
        try {
            return (await presets.resolve(this.configuredPreset(chatId) ?? presets.defaultId)).id;
        }
        catch (error) {
            this.log('warn', 'agent preset resolve failed: ' + describeError(error));
            return undefined;
        }
    }
    usableCwd(raw, what) {
        if (raw === undefined || raw === '')
            return undefined;
        const resolved = resolve(raw);
        try {
            if (statSync(resolved).isDirectory())
                return resolved;
        }
        catch { /* 不存在：告警一次并回退默认目录 */ }
        if (!this.warnedCwds.has(resolved)) {
            this.warnedCwds.add(resolved);
            this.log('warn', what + ' 目录不存在或不是目录：' + resolved + '；先退回默认工作目录');
        }
        return undefined;
    }
    effectiveCwd(chatId) {
        const override = chatId === undefined ? undefined : this.usableCwd(this.getSettings(chatId).workspacePath, 'per-chat /workspace');
        const group = chatId !== undefined && String(chatId).startsWith('group:') ? this.usableCwd(this.deps.config.groupWorkspacePath, 'groupWorkspacePath') : undefined;
        return override ?? group ?? this.usableCwd(this.deps.config.workspacePath, 'workspacePath') ?? process.cwd();
    }
    // ------------------------------------------------------------------ ensureSession / 获取绑定
    /** per-chat 映射写锁：同 chat 的 create/resume/switch/reset/heal/evict 串行；其它 chat 不受影响。 */
    enqueueMapping(chatId, run) {
        const prev = this.locks.get(chatId) ?? Promise.resolve();
        const next = prev.then(run, run);
        const tail = next.then(() => undefined, () => undefined);
        this.locks.set(chatId, tail);
        void tail.finally(() => { if (this.locks.get(chatId) === tail)
            this.locks.delete(chatId); });
        return next;
    }
    /** 拿一个 chat 的会话绑定（活 agent → resume 短重试 → 新建）；同 chat 并发合并，等待 per-chat 不堵其它 chat。 */
    async ensureSession(chatId, nickname = '') {
        await this.start();
        if (this.isStopping())
            throw new ChatSessionError('stopped', chatId);
        const existing = this.chats.get(chatId);
        if (existing !== undefined) {
            if (this.bindingIsLive(existing))
                return this.touch(existing, nickname);
            this.log('warn', 'binding for ' + chatId + ' is stale; rebinding');
            this.dropBinding(chatId);
        }
        const pending = this.pending.get(chatId);
        if (pending !== undefined)
            return pending;
        const acquiring = this.enqueueMapping(chatId, () => this.acquireSession(chatId, nickname));
        this.pending.set(chatId, acquiring);
        const clear = () => { if (this.pending.get(chatId) === acquiring)
            this.pending.delete(chatId); };
        void acquiring.then(clear, clear);
        return acquiring;
    }
    touch(session, nickname) {
        session.lastActivityAt = this.now();
        if (nickname !== '')
            session.lastNickname = nickname;
        this.ensureScope(session.chatId, session);
        return session;
    }
    async acquireSession(chatId, nickname) {
        if (this.isStopping())
            throw new ChatSessionError('stopped', chatId);
        const raced = this.chats.get(chatId);
        if (raced !== undefined) {
            if (this.bindingIsLive(raced))
                return this.touch(raced, nickname);
            this.dropBinding(chatId);
        }
        const mapped = this.mapping.get(chatId);
        if (mapped !== undefined) {
            if (this.isBlocked(mapped)) {
                this.mapping.delete(chatId);
                this.log('debug', 'mapping for ' + chatId + ' points to retired session ' + mapped + '; starting fresh');
            }
            else {
                const result = await this.acquireMapped(chatId, mapped, nickname);
                if (result !== 'missing')
                    return result;
            }
        }
        return this.createSessionForChat(chatId, nickname);
    }
    async acquireMapped(chatId, sessionId, nickname) {
        try {
            const obtained = await this.obtainForSession(chatId, sessionId, false);
            const binding = this.commitObtained(chatId, obtained, nickname);
            if (!obtained.adopted)
                this.log('info', 'resumed session ' + String(binding.sessionId) + ' for ' + chatId);
            return binding;
        }
        catch (error) {
            if (error instanceof ChatSessionError && error.code === 'missing') {
                this.mapping.delete(chatId);
                return 'missing';
            }
            throw error;
        }
    }
    /** 拿已有会话：活 agent 优先，查不到 resume；撞写锁等 agent/created 或短退避到预算耗尽。forSwitch 时 busy、不提示。 */
    async obtainForSession(chatId, sessionId, forSwitch) {
        const deadline = this.now() + this.timing.acquireTimeoutMs;
        let firstError;
        let attempts = 0;
        for (;;) {
            if (this.isStopping())
                throw new ChatSessionError('stopped', chatId, sessionId);
            const live = this.liveAgent(sessionId);
            if (live !== undefined) {
                if (forSwitch && live.status === 'running')
                    throw new ChatSessionError('busy', chatId, sessionId);
                return this.obtainLive(chatId, live);
            }
            attempts += 1;
            try {
                const obtained = await this.obtainByResume(chatId, sessionId);
                if (attempts > 1)
                    this.log('info', 'resume of ' + chatId + ' @ ' + sessionId + ' succeeded on retry ' + (attempts - 1));
                return obtained;
            }
            catch (error) {
                if (error instanceof ChatSessionError)
                    throw error;
                if (isWriteLockError(error)) {
                    firstError ??= error;
                    const remaining = deadline - this.now();
                    if (remaining <= 0) {
                        if (!forSwitch)
                            this.reportOccupied(chatId, sessionId);
                        this.log('warn', 'resume of ' + chatId + ' @ ' + sessionId + ' still write-locked after ' + this.timing.acquireTimeoutMs + 'ms; mapping kept (no retire, no temporary session): ' + describeError(firstError));
                        throw new ChatSessionError('occupied', chatId, sessionId, firstError);
                    }
                    this.log('debug', 'resume retry ' + chatId + ' @ ' + sessionId + ' (attempt ' + attempts + '): ' + describeError(error));
                    await this.waitForAgentEvent(sessionId, Math.min(this.timing.acquireIntervalMs, remaining));
                    continue;
                }
                const missing = isSessionMissingError(error);
                if (missing && !(await this.hasPersistedLog(sessionId))) {
                    this.log('info', 'mapped session ' + sessionId + ' for ' + chatId + ' is gone from disk (NOT retired)');
                    throw new ChatSessionError('missing', chatId, sessionId, error);
                }
                this.log('warn', 'resume failed for ' + chatId + ' @ ' + sessionId + (missing ? ' but the session log is still on disk' : '') + '; keeping the mapping for retry: ' + describeError(error));
                throw new ChatSessionError('resume-failed', chatId, sessionId, error);
            }
        }
    }
    async createSessionForChat(chatId, nickname) {
        if (this.isStopping())
            throw new ChatSessionError('stopped', chatId);
        await this.pruneMissingSessions();
        // 映射丢了但宿主还开着这本：派生 id 上找到空闲/运行中的活 agent 就直接接管
        const live = this.deps.config.startupResumeEnabled === false ? undefined : this.liveAgentForChat(chatId);
        if (live !== undefined && !this.isBlocked(String(live.session.id))) {
            const binding = this.commitObtained(chatId, this.obtainLive(chatId, live), nickname);
            this.log('info', 'adopted live session ' + String(binding.sessionId) + ' for ' + chatId + ' (mapping was missing)');
            return binding;
        }
        const forced = this.forcedSessionFor(chatId);
        if (forced !== '' && !this.isBlocked(forced)) {
            const resumed = await this.acquireMapped(chatId, forced, nickname);
            if (resumed !== 'missing')
                return resumed;
        }
        let candidate = forced !== '' && !this.isBlocked(forced) ? forced : sessionIdForChat(chatId);
        if (this.isBlocked(candidate))
            candidate = this.freshSessionId(chatId);
        else if (await this.hasPersistedLog(candidate)) {
            this.log('warn', 'bare session id ' + candidate + ' still has an on-disk log; retiring it and using a suffixed id');
            this.retireSession(candidate);
            candidate = this.freshSessionId(chatId);
        }
        let created;
        try {
            created = await this.createHandle(chatId, candidate);
        }
        catch (error) {
            if (this.isStopping())
                throw new ChatSessionError('stopped', chatId, candidate, error);
            // 建时撞上别的路径刚发布的同 id 活 agent（网页 auto-resume 抢跑）：直接接管，不退休
            const raced = this.liveAgent(candidate);
            if (raced !== undefined && !this.isBlocked(candidate)) {
                const binding = this.commitObtained(chatId, this.obtainLive(chatId, raced), nickname);
                this.log('info', 'agent create collided with a live agent for ' + chatId + '; adopted ' + String(binding.sessionId));
                return binding;
            }
            this.retireSession(candidate);
            const fallback = this.freshSessionId(chatId);
            this.log('warn', 'agent create failed (' + describeError(error) + '); retrying with ' + fallback);
            try {
                created = await this.createHandle(chatId, fallback);
            }
            catch (second) {
                this.log('error', 'agent create failed for ' + chatId + ': ' + describeError(second));
                throw new ChatSessionError('create-failed', chatId, undefined, second);
            }
        }
        let obtained;
        try {
            obtained = await this.finalizeObtained(chatId, created.handle, created.cleanup, true);
        }
        catch (error) {
            if (error instanceof ChatSessionError)
                throw error;
            this.log('warn', 'agent created for ' + chatId + ' but init failed; disposed orphan: ' + describeError(error));
            throw new ChatSessionError('create-failed', chatId, undefined, error);
        }
        const binding = this.commitObtained(chatId, obtained, nickname);
        this.log('info', 'agent created for ' + chatId + ' (session ' + String(binding.sessionId) + ')');
        return binding;
    }
    async createHandle(chatId, sessionId) {
        const ref = {};
        const meta = { cwd: this.effectiveCwd(chatId) };
        const presetId = await this.resolvePresetId(chatId);
        if (presetId !== undefined)
            meta.agentPreset = presetId;
        const handle = await this.deps.agents.create({ sessionId: makeSessionId(sessionId), meta, agentOptions: this.modelWiring(), setup: this.buildSetup(chatId, ref) });
        return { handle, cleanup: ref.cleanup };
    }
    async obtainByResume(chatId, sessionId) {
        const ref = {};
        const recorded = await this.recordedPresetFor(sessionId);
        const handle = await this.deps.agents.resume({ resumeSessionId: makeSessionId(sessionId), agentOptions: this.modelWiring(), setup: this.buildSetup(chatId, ref, recorded) });
        return this.finalizeObtained(chatId, handle, ref.cleanup, false);
    }
    /** 收尾：等 idle（失败清孤儿）、停止时只摘渠道；fresh 决定 firstMessageAsUser 资格。 */
    async finalizeObtained(chatId, handle, cleanup, fresh) {
        try {
            await handle.agent.whenIdle();
        }
        catch (error) {
            await this.discardObtained(handle, cleanup, true);
            throw error;
        }
        if (this.isStopping()) {
            await this.discardObtained(handle, cleanup, false);
            throw new ChatSessionError('stopped', chatId, String(handle.agent.session.id));
        }
        await this.attachToWorkspace(String(handle.agent.session.id), handle.agent.session.header?.cwd, chatId);
        if (!fresh)
            this.restoreWorkspaceOverride(chatId, handle.agent);
        return { agent: handle.agent, handle, cleanup, fresh, adopted: false };
    }
    async discardObtained(handle, cleanup, dispose) {
        try {
            cleanup?.();
        }
        catch { /* 摘渠道失败不掩盖原始错误 */ }
        if (!dispose)
            return;
        try {
            await handle.dispose();
        }
        catch { /* 原始错误优先 */ }
    }
    /** 活 agent 接管：空闲先装 scope；运行中只绑定（本回合不接管），等 agent/status=idle 再补装。 */
    obtainLive(chatId, agent) {
        const sessionId = String(agent.session.id);
        if (agent.status === 'running') {
            this.log('info', 'live agent ' + sessionId + ' for ' + chatId + ' is running; not taking over this turn (no channel scope), scope installed once idle');
            return { agent, cleanup: undefined, fresh: false, adopted: true };
        }
        let cleanup;
        try {
            cleanup = this.deps.installChannelScope(agent.ctx, chatId);
        }
        catch (error) {
            this.log('warn', 'adopt ' + sessionId + ' for ' + chatId + ' failed to install channel scope: ' + describeError(error));
        }
        if (cleanup !== undefined)
            this.log('info', 'adopted open session ' + sessionId + ' for ' + chatId + ' (channel scope installed)');
        return { agent, cleanup, fresh: false, adopted: true };
    }
    /** 设置热应用：按当前配置重装通道 scope（工具/监听/提示词）；运行中的会话等 idle 再装。 */
    refreshScopes() {
        if (this.isStopping())
            return;
        for (const [chatId, session] of this.chats) {
            if (session.agent.status === 'running') {
                this.scopeRefreshNeeded.add(chatId);
                continue;
            }
            this.reinstallScope(chatId, session);
        }
    }
    reinstallScope(chatId, session) {
        try {
            this.detachScope(chatId);
            this.scopes.set(chatId, this.deps.installChannelScope(session.agent.ctx, chatId));
            session.scopeInstalled = true;
        }
        catch (error) {
            session.scopeInstalled = false;
            this.log('warn', 'channel scope refresh failed for ' + chatId + ': ' + describeError(error));
        }
    }
    ensureScope(chatId, session) {
        if (session.scopeInstalled || this.isStopping() || session.agent.status === 'running')
            return session.scopeInstalled;
        try {
            this.scopes.set(chatId, this.deps.installChannelScope(session.agent.ctx, chatId));
            session.scopeInstalled = true;
            this.log('info', 'installed channel scope on live agent for ' + chatId + ' (' + String(session.sessionId) + ')');
        }
        catch (error) {
            this.log('warn', 'channel scope install failed for ' + chatId + ': ' + describeError(error));
        }
        return session.scopeInstalled;
    }
    commitObtained(chatId, obtained, nickname) {
        const agent = obtained.agent;
        const session = { chatId, sessionId: agent.session.id, agent, fresh: obtained.fresh, scopeInstalled: obtained.cleanup !== undefined, lastActivityAt: this.now(), lastNickname: nickname, activeTurnRole: 'member' };
        const previous = this.chats.get(chatId);
        if (previous !== undefined && previous.agent !== agent) {
            this.detachScope(chatId);
            this.bySession.delete(String(previous.sessionId));
        }
        this.chats.set(chatId, session);
        this.bySession.set(String(session.sessionId), chatId);
        if (obtained.handle !== undefined)
            this.handles.set(chatId, obtained.handle);
        else
            this.handles.delete(chatId);
        if (obtained.cleanup !== undefined)
            this.scopes.set(chatId, obtained.cleanup);
        else
            this.scopes.delete(chatId);
        this.mapping.set(chatId, String(session.sessionId));
        void this.saveMapping();
        return session;
    }
    // ------------------------------------------------------------------ live agent / binding helpers
    liveAgent(sessionId) {
        const agents = this.deps.agents;
        if (typeof agents.get !== 'function')
            return undefined;
        try {
            const agent = agents.get(makeSessionId(sessionId));
            return agent !== undefined && agent !== null && String(agent.session.id) === sessionId ? agent : undefined;
        }
        catch {
            return undefined;
        }
    }
    listLiveAgents() {
        const out = new Map();
        try {
            for (const agent of this.deps.agents.list?.() ?? [])
                out.set(String(agent.session.id), agent);
        }
        catch (error) {
            this.log('debug', 'agents.list failed: ' + describeError(error));
        }
        return out;
    }
    liveAgentForChat(chatId) {
        for (const agent of this.listLiveAgents().values())
            if (chatTargetOfSessionId(String(agent.session.id)) === chatId)
                return agent;
        return this.liveAgent(sessionIdForChat(chatId));
    }
    bindingIsLive(session) {
        const get = this.deps.agents.get;
        if (typeof get !== 'function')
            return true;
        try {
            return this.deps.agents.get?.(session.sessionId) === session.agent;
        }
        catch {
            return true;
        }
    }
    /** 摘掉绑定（不 dispose）：通知回合层 → 摘渠道 → 清索引。 */
    dropBinding(chatId) {
        const session = this.chats.get(chatId);
        if (session === undefined)
            return;
        this.notifyRemoved(session);
        this.detachScope(chatId);
        this.chats.delete(chatId);
        this.bySession.delete(String(session.sessionId));
        this.handles.delete(chatId);
    }
    async removeBinding(chatId, dispose) {
        const session = this.chats.get(chatId);
        if (session === undefined)
            return undefined;
        const handle = this.handles.get(chatId);
        this.dropBinding(chatId);
        if (dispose)
            await this.disposeHandle(handle, chatId);
        return session;
    }
    /** 退休当前会话（绑定优先，其次映射）：reset/switch 进可切回列表，heal 进损坏名单。 */
    async retireChat(chatId, opt) {
        const binding = await this.removeBinding(chatId, true);
        const sessionId = binding !== undefined ? String(binding.sessionId) : this.mapping.get(chatId);
        if (sessionId === undefined || sessionId === '')
            return undefined;
        if (opt.broken === true)
            this.brokenSessions.add(sessionId);
        this.retiredSessionIds.add(sessionId);
        if (opt.recordSwitchable)
            this.recordSwitchable(chatId, sessionId);
        await this.saveRetired();
        return sessionId;
    }
    notifyRemoved(session) {
        try {
            this.deps.onChatRemoved?.(session);
        }
        catch (error) {
            this.log('warn', 'onChatRemoved failed for ' + session.chatId + ': ' + describeError(error));
        }
    }
    detachScope(chatId) {
        this.scopeRefreshNeeded.delete(chatId);
        const cleanup = this.scopes.get(chatId);
        if (cleanup === undefined)
            return;
        this.scopes.delete(chatId);
        try {
            cleanup();
        }
        catch (error) {
            this.log('warn', 'channel scope cleanup failed for ' + chatId + ': ' + describeError(error));
        }
    }
    async disposeHandle(handle, chatId) {
        if (handle === undefined)
            return;
        try {
            await handle.dispose();
        }
        catch (error) {
            this.log('warn', 'agent dispose failed for ' + chatId + ': ' + describeError(error));
        }
    }
    // ------------------------------------------------------------------ switch / reset / heal / evict
    async switchSession(chatId, targetSessionId) {
        await this.start();
        const target = targetSessionId.trim();
        return this.enqueueMapping(chatId, () => this.switchLocked(chatId, target));
    }
    async switchLocked(chatId, target) {
        if (!(this.switchableByChat.get(chatId) ?? []).some(entry => entry.id === target))
            return { ok: false, reason: 'not-switchable', message: '目标会话不在该 chat 的可切回列表中' };
        if (this.brokenSessions.has(target))
            return { ok: false, reason: 'broken', message: '目标会话已损坏' };
        if (this.isBusy(chatId))
            return { ok: false, reason: 'busy', message: '当前会话正在生成' };
        if (this.isStopping())
            return { ok: false, reason: 'resume-failed', message: '插件正在停止，稍后再试' };
        const current = this.chats.get(chatId);
        if (current !== undefined && String(current.sessionId) === target) {
            // 已在目标上（陈旧可切回条目）：不重复接管
            this.unRetireSession(target);
            this.removeSwitchable(chatId, target);
            return { ok: true, sessionId: target };
        }
        let obtained;
        try {
            obtained = await this.obtainForSession(chatId, target, true);
        }
        catch (error) {
            if (error instanceof ChatSessionError) {
                if (error.code === 'missing') {
                    this.unRetireSession(target);
                    this.removeSwitchable(chatId, target);
                    this.log('warn', 'switch ' + chatId + ' -> ' + target + ': target gone from disk; removed from history');
                    return { ok: false, reason: 'missing', message: '目标会话已从磁盘消失，已从可切回列表清理' };
                }
                // 目标忙/被占用与「当前会话正在生成」分开：别让命令层劝用户 /stop（旧聊天没在跑）
                if (error.code === 'busy')
                    return { ok: false, reason: 'target-running', message: '目标会话正在生成，请稍后重试' };
                if (error.code === 'occupied')
                    return { ok: false, reason: 'occupied', message: '目标会话正被另一个实例占用，请稍后重试' };
            }
            this.log('warn', 'switch ' + chatId + ' -> ' + target + ' failed (target kept): ' + describeError(error));
            return { ok: false, reason: 'resume-failed', message: describeError(error) };
        }
        // 目标拿到再换下当前：目标失败时当前会话不受影响
        if (this.chats.has(chatId))
            await this.retireChat(chatId, { recordSwitchable: true });
        this.unRetireSession(target);
        this.removeSwitchable(chatId, target);
        this.commitObtained(chatId, obtained, '');
        void this.saveMapping();
        this.log('info', 'session switch for ' + chatId + ' -> ' + target);
        return { ok: true, sessionId: target };
    }
    /** /new：当前/映射会话退休进可切回列表，下条消息新建；持久设置保留（映射退化为设置载体）。 */
    async resetChat(chatId) {
        await this.start();
        await this.pruneMissingSessions();
        await this.enqueueMapping(chatId, async () => {
            if (this.isStopping())
                return;
            const old = await this.retireChat(chatId, { recordSwitchable: true });
            this.mapping.delete(chatId);
            void this.saveMapping();
            this.log('info', 'reset chat ' + chatId + (old !== undefined ? ' (old session ' + old + ' retired)' : ''));
        });
    }
    /** 会话 id 冲突（同 id 两本）：当前会话进损坏名单、绑定清掉，下次消息换新 id。 */
    async healSessionCollision(chatId) {
        await this.start();
        await this.enqueueMapping(chatId, async () => {
            if (!this.chats.has(chatId))
                return;
            const old = await this.retireChat(chatId, { recordSwitchable: false, broken: true });
            this.mapping.delete(chatId);
            void this.saveMapping();
            this.log('warn', 'healed session collision for ' + chatId + ' (old ' + String(old) + ' retired)');
        });
    }
    /**
     * 宿主永久删除会话后清理插件侧状态：先 stat 确认日志已不在（归档/普通离开日志仍在 → 不动；stat 抛错保守不动；
     * 未接持久层按已删除处理）。清理指向该会话的映射+绑定（摘渠道、通知 onChatRemoved、有 handle 则 dispose）、
     * 所有 chat 的可切回条目、retired/损坏名单；保留 chat settings 与其它状态文件；返回被清绑定的 chat 供清尾巴。
     */
    async forgetRemovedSession(sessionId) {
        if (typeof sessionId !== 'string' || sessionId === '')
            return { currentChats: [], changed: false };
        const persistence = this.deps.sessionPersistence;
        if (persistence !== undefined) {
            let stillPresent;
            try {
                stillPresent = (await persistence.stat(makeSessionId(sessionId))) !== undefined;
            }
            catch (error) {
                this.log('warn', 'forgetRemovedSession stat failed for ' + sessionId + '; keeping state: ' + describeError(error));
                return { currentChats: [], changed: false };
            }
            if (stillPresent) {
                this.log('debug', 'session ' + sessionId + ' still has a log on disk; not a permanent removal, keeping state');
                return { currentChats: [], changed: false };
            }
        }
        try {
            await this.start();
        }
        catch (error) {
            this.log('warn', 'forgetRemovedSession start failed; continuing with loaded state: ' + describeError(error));
        }
        const chatIds = new Set();
        for (const [chatId, mapped] of this.mapping)
            if (mapped === sessionId)
                chatIds.add(chatId);
        for (const [chatId, session] of this.chats)
            if (String(session.sessionId) === sessionId)
                chatIds.add(chatId);
        const indexed = this.bySession.get(sessionId);
        if (indexed !== undefined)
            chatIds.add(indexed);
        const currentChats = [];
        for (const chatId of chatIds) {
            let touched = false;
            await this.enqueueMapping(chatId, async () => {
                const bound = this.chats.get(chatId);
                if (bound !== undefined && String(bound.sessionId) === sessionId) {
                    await this.removeBinding(chatId, true);
                    touched = true;
                }
                if (this.mapping.get(chatId) === sessionId) {
                    this.mapping.delete(chatId);
                    touched = true;
                }
            });
            if (touched)
                currentChats.push(chatId);
        }
        let switchableChanged = false;
        for (const [chatId, list] of [...this.switchableByChat]) {
            const next = list.filter(entry => entry.id !== sessionId);
            if (next.length === list.length)
                continue;
            switchableChanged = true;
            if (next.length === 0)
                this.switchableByChat.delete(chatId);
            else
                this.switchableByChat.set(chatId, next);
        }
        let retiredChanged = false;
        if (this.retiredSessionIds.delete(sessionId))
            retiredChanged = true;
        if (this.brokenSessions.delete(sessionId))
            retiredChanged = true;
        if (currentChats.length > 0)
            await this.saveMapping();
        if (retiredChanged)
            await this.saveRetired();
        if (switchableChanged)
            await this.saveSwitchable();
        const changed = currentChats.length > 0 || retiredChanged || switchableChanged;
        if (changed)
            this.log('info', 'forgotten removed session ' + sessionId + (currentChats.length > 0 ? ' (chats: ' + currentChats.join(', ') + ')' : ''));
        return { currentChats, changed };
    }
    /** 空闲淘汰：flush → 摘渠道/释放本实例持有的 agent；映射保留，下条消息 resume 回原会话。 */
    async sweepIdleChats() {
        const days = this.deps.config.chatIdleEvictDays ?? 0;
        if (!(days > 0) || this.isStopping())
            return;
        const cutoff = this.now() - days * 86_400_000;
        for (const [chatId, session] of [...this.chats]) {
            if (session.lastActivityAt > cutoff || this.isBusy(chatId))
                continue;
            await this.enqueueMapping(chatId, async () => {
                if (this.chats.get(chatId) !== session || session.lastActivityAt > cutoff || this.isBusy(chatId) || this.isStopping())
                    return;
                if (this.deps.sessions !== undefined) {
                    try {
                        await this.deps.sessions.flush(session.agent.session);
                    }
                    catch (error) {
                        this.log('warn', 'idle-evict flush failed for ' + chatId + ': ' + describeError(error));
                        return;
                    }
                }
                await this.removeBinding(chatId, true);
                this.log('info', 'evicted idle chat ' + chatId + ' (session ' + String(session.sessionId) + ' kept resumable)');
            });
        }
    }
    // ------------------------------------------------------------------ startup reconcile
    /**
     * 热重载停→起期间事件会丢：主动用 agents.get/list 对账。映射里的活 agent 直接接管；查不到的 resume 一次不等锁
     * （消息到来时 acquire 再等短预算）；另认领宿主里活着但映射没对上的派生 id agent。
     */
    async reconcileLiveAgents() {
        if (this.isStopping() || this.deps.config.startupResumeEnabled === false)
            return;
        const listed = this.listLiveAgents();
        let changed = false;
        const adopt = async (chatId, agent, label) => {
            try {
                this.commitObtained(chatId, this.obtainLive(chatId, agent), '');
                changed = true;
                this.log('info', label + ' ' + String(agent.session.id) + ' for ' + chatId);
            }
            catch (error) {
                this.log('warn', 'reconcile ' + label + ' failed for ' + chatId + ': ' + describeError(error));
            }
        };
        await Promise.all([...this.mapping.entries()].map(([chatId, sessionId]) => this.enqueueMapping(chatId, async () => {
            if (this.isStopping() || this.chats.has(chatId) || this.mapping.get(chatId) !== sessionId || this.isBlocked(sessionId))
                return;
            const live = this.liveAgent(sessionId) ?? listed.get(sessionId);
            if (live !== undefined) {
                await adopt(chatId, live, 'adopted live session');
                return;
            }
            try {
                this.commitObtained(chatId, await this.obtainByResume(chatId, sessionId), '');
                changed = true;
                this.log('info', 'reconcile: resumed session ' + sessionId + ' for ' + chatId);
            }
            catch (error) {
                if (isWriteLockError(error))
                    this.log('info', 'startup resume ' + chatId + ' @ ' + sessionId + ' hit an active write handle; mapping kept, next message retries');
                else if (isSessionMissingError(error) && !(await this.hasPersistedLog(sessionId))) {
                    this.log('info', 'mapped session ' + sessionId + ' for ' + chatId + ' is gone from disk; first message starts fresh (NOT retired)');
                }
                else {
                    const extra = isSessionMissingError(error) ? ' but the session log is still on disk' : '';
                    this.log('warn', 'startup resume failed for ' + chatId + ' @ ' + sessionId + extra + '; keeping the mapping for retry: ' + describeError(error));
                }
            }
        })));
        for (const sessionId of listed.keys()) {
            if (this.isStopping() || this.bySession.has(sessionId) || this.isBlocked(sessionId))
                continue;
            const chatId = chatTargetOfSessionId(sessionId);
            if (chatId === undefined || this.chats.has(chatId))
                continue;
            const mapped = this.mapping.get(chatId);
            if (mapped !== undefined && mapped !== sessionId)
                continue;
            await this.enqueueMapping(chatId, async () => {
                if (this.chats.has(chatId) || this.isStopping())
                    return;
                const live = this.liveAgent(sessionId) ?? listed.get(sessionId);
                if (live !== undefined)
                    await adopt(chatId, live, 'adopted unmapped live session');
            });
        }
        if (changed)
            await this.saveMapping();
    }
    // ------------------------------------------------------------------ persistence
    stateDir() {
        const dir = this.deps.config.stateDir;
        if (typeof dir === 'string' && dir !== '')
            return dir;
        const media = this.deps.config.mediaDir;
        if (typeof media === 'string' && media !== '') {
            if (!this.fallbackWarned) {
                this.fallbackWarned = true;
                this.log('warn', 'stateDir 未配置，退回 mediaDir 存放状态: ' + media);
            }
            return media;
        }
        return '';
    }
    async readState(name) {
        const dir = this.stateDir();
        return dir === '' ? { ok: false, reason: 'missing' } : readJsonFile(statePath(dir, name));
    }
    async writeState(name, payload) {
        const dir = this.stateDir();
        if (dir === '')
            return;
        try {
            await this.queue.run(() => atomicWriteJson(statePath(dir, name), payload));
        }
        catch (error) {
            this.log('warn', name + ' save failed: ' + describeError(error));
        }
    }
    async loadMapping() {
        const result = await this.readState(MAPPING_FILE);
        if (!result.ok) {
            if (result.reason === 'invalid')
                await this.quarantineCorruptMapping(result.error);
            else if (result.reason === 'io')
                this.log('warn', 'mapping read failed; starting fresh: ' + describeError(result.error));
            return;
        }
        if (result.value === null || typeof result.value !== 'object' || Array.isArray(result.value)) {
            await this.quarantineCorruptMapping(new Error('mapping file is not a JSON object'));
            return;
        }
        const resumeDisabled = this.deps.config.startupResumeEnabled === false;
        if (resumeDisabled)
            this.log('info', 'startupResumeEnabled=false: 恢复设置但不开会话（首条消息从头开始）');
        for (const [chatId, raw] of Object.entries(result.value)) {
            const entry = typeof raw === 'string' ? { session: raw } : raw !== null && typeof raw === 'object' ? raw : undefined;
            if (entry === undefined || typeof entry.session !== 'string' || entry.session === '')
                continue;
            const settings = this.getSettings(chatId);
            if (typeof entry.interimOverride === 'boolean')
                settings.interimOverride = entry.interimOverride;
            if (typeof entry.goal === 'string' && entry.goal !== '')
                settings.goal = entry.goal;
            if (typeof entry.workspacePath === 'string' && entry.workspacePath !== '')
                settings.workspacePath = entry.workspacePath;
            if (typeof entry.silentUntil === 'number' && entry.silentUntil > this.now())
                settings.silentUntil = entry.silentUntil;
            if (typeof entry.lastUserMessageAt === 'number' && entry.lastUserMessageAt > 0)
                settings.lastUserMessageAt = entry.lastUserMessageAt;
            if (resumeDisabled)
                continue;
            const forced = this.forcedSessionFor(chatId);
            this.mapping.set(chatId, forced !== '' ? forced : entry.session);
        }
    }
    /** 强制会话 id 只作用于 id 里那个 QQ 的私聊（onebot-private-<QQ>-<id>）；别处照常走自动映射。 */
    forcedSessionFor(chatId) {
        if (this.deps.config.forceSessionEnabled !== true)
            return '';
        const forced = (this.deps.config.forceSessionId ?? '').trim();
        const matched = /^onebot-private-(\d+)(?:-|$)/.exec(forced);
        return matched !== null && chatId === 'private:' + matched[1] ? forced : '';
    }
    async quarantineCorruptMapping(error) {
        this.log('warn', 'mapping file is corrupt; quarantining to .bak and starting fresh: ' + describeError(error));
        const dir = this.stateDir();
        if (dir === '')
            return;
        const file = statePath(dir, MAPPING_FILE);
        try {
            await copyFile(file, file + '.bak', constants.COPYFILE_EXCL);
        }
        catch (copyError) {
            if (copyError?.code !== 'EEXIST')
                this.log('warn', 'mapping .bak copy failed: ' + describeError(copyError));
        }
    }
    buildMappingPayload() {
        const out = {};
        const now = this.now();
        const put = (chatId, sessionId) => { if (!this.isBlocked(sessionId))
            out[chatId] = persistEntry(sessionId, this.chatSettings.get(chatId), now); };
        for (const [chatId, sessionId] of this.mapping)
            put(chatId, sessionId);
        for (const [chatId, session] of this.chats)
            put(chatId, String(session.sessionId));
        for (const [chatId, settings] of this.chatSettings) {
            if (out[chatId] !== undefined)
                continue;
            const hasOverride = settings.interimOverride !== undefined || settings.goal !== undefined
                || (settings.workspacePath !== undefined && settings.workspacePath !== '') || (settings.silentUntil !== undefined && settings.silentUntil > now);
            if (!hasOverride)
                continue;
            const entry = persistEntry(sessionIdForChat(chatId), settings, now);
            if (typeof entry !== 'string')
                out[chatId] = entry;
        }
        return out;
    }
    async saveMapping() {
        if (this.stateDir() === '')
            return;
        await this.writeState(MAPPING_FILE, this.buildMappingPayload());
    }
    saveMappingDebounced() { this.saver.schedule(); }
    async loadRetired() {
        const result = await this.readState(RETIRED_FILE);
        if (!result.ok) {
            if (result.reason !== 'missing')
                this.log('warn', 'retired-sessions read failed; keeping the current set: ' + describeError(result.error));
            return;
        }
        if (!Array.isArray(result.value)) {
            this.log('warn', 'retired-sessions file is not a JSON array; ignoring');
            return;
        }
        this.retiredSessionIds.clear();
        for (const id of result.value)
            if (typeof id === 'string' && id !== '')
                this.retiredSessionIds.add(id);
    }
    async saveRetired() { await this.writeState(RETIRED_FILE, [...this.retiredSessionIds]); }
    async loadSwitchable() {
        const result = await this.readState(SWITCHABLE_FILE);
        if (!result.ok) {
            if (result.reason !== 'missing')
                this.log('warn', 'switchable-sessions read failed; keeping the current lists: ' + describeError(result.error));
            return;
        }
        if (result.value === null || typeof result.value !== 'object' || Array.isArray(result.value)) {
            this.log('warn', 'switchable-sessions file is not a JSON object; ignoring');
            return;
        }
        const loaded = new Map();
        for (const [chatId, list] of Object.entries(result.value)) {
            if (!Array.isArray(list))
                continue;
            const entries = list
                .filter((entry) => entry !== null && typeof entry === 'object'
                && typeof entry.id === 'string'
                && typeof entry.retiredAt === 'number')
                .sort((a, b) => a.retiredAt - b.retiredAt)
                .slice(-SWITCHABLE_CAP);
            if (entries.length > 0)
                loaded.set(chatId, entries);
        }
        this.switchableByChat = loaded;
    }
    async saveSwitchable() { await this.writeState(SWITCHABLE_FILE, Object.fromEntries(this.switchableByChat)); }
    // ------------------------------------------------------------------ preset / model / scope setup
    modelWiring() {
        const selection = this.deps.defaultModel?.();
        return selection === undefined ? {} : { provider: selection.provider, model: selection.model };
    }
    buildSetup(chatId, ref, recordedPreset) {
        return async (agentCtx) => {
            ref.cleanup = this.deps.installChannelScope(agentCtx, chatId);
            const presets = this.deps.agentPresets;
            if (presets !== undefined) {
                const configured = this.configuredPreset(chatId) ?? '';
                if (recordedPreset !== undefined && configured !== '' && configured !== recordedPreset)
                    this.log('warn', 'session records preset ' + recordedPreset + ' but config names ' + configured + '; resuming under the recorded preset');
                try {
                    await presets.mount(agentCtx, recordedPreset ?? this.getSettings(chatId).presetOverride ?? this.configuredPreset(chatId));
                }
                catch (error) {
                    this.log('warn', 'agent preset mount failed: ' + describeError(error));
                }
            }
            // dsh 0.2.1 需显式 selectionRef；0.2.2+ 单参自行接管 agent.model
            const install = installModelSelection;
            try {
                const selection = this.deps.defaultModel?.();
                if (install.length < 2)
                    install(agentCtx);
                else if (selection !== undefined)
                    install(agentCtx, { current: selection, assembled: undefined });
            }
            catch (error) {
                this.log('warn', 'model selection install failed: ' + describeError(error));
            }
        };
    }
    async sessionLogState(sessionId) {
        const persistence = this.deps.sessionPersistence;
        if (persistence === undefined)
            return 'unknown';
        try {
            return (await persistence.stat(makeSessionId(sessionId))) !== undefined ? 'present' : 'absent';
        }
        catch {
            return 'unknown';
        }
    }
    async hasPersistedLog(sessionId) {
        return await this.sessionLogState(sessionId) === 'present';
    }
    async recordedPresetFor(sessionId) {
        const persistence = this.deps.sessionPersistence;
        if (persistence === undefined)
            return undefined;
        let handle;
        try {
            handle = await persistence.open(makeSessionId(sessionId), 'read');
            return resolveRecordedPreset({ meta: { agentPreset: handle.header?.agentPreset }, events: (await handle.read()).events });
        }
        catch (error) {
            this.log('warn', 'preset record read failed for ' + sessionId + ' (falling back to config/default): ' + describeError(error));
            return undefined;
        }
        finally {
            if (handle !== undefined) {
                try {
                    await handle.close();
                }
                catch { /* 关闭失败不影响 resume */ }
            }
        }
    }
    async attachToWorkspace(sessionId, headerCwd, chatId) {
        const registry = this.deps.workspaceRegistry;
        if (registry === undefined || headerCwd === undefined || headerCwd === '')
            return;
        try {
            const workspace = await registry.resolveByPath(headerCwd);
            if (workspace !== undefined) {
                await workspace.attachSession(sessionId);
                return;
            }
            if (headerCwd !== this.effectiveCwd(chatId))
                return;
            await (await registry.create(headerCwd)).attachSession(sessionId);
        }
        catch (error) {
            this.log('warn', 'workspace attach failed for ' + sessionId + ': ' + describeError(error));
        }
    }
    restoreWorkspaceOverride(chatId, agent) {
        const cwd = agent.session.header?.cwd;
        const settings = this.getSettings(chatId);
        if (cwd === undefined || cwd === '' || (settings.workspacePath !== undefined && settings.workspacePath !== '') || cwd === this.effectiveCwd(chatId))
            return;
        settings.workspacePath = cwd;
        this.log('debug', 'workspace override restored for ' + chatId + ': ' + cwd);
    }
    // ------------------------------------------------------------------ retire bookkeeping / switchable / occupied
    freshSessionId(chatId) {
        const base = sessionIdForChat(chatId);
        for (let index = 0; index < 50; index += 1) {
            const candidate = base + '-' + Date.now().toString(36) + (index === 0 ? '' : index.toString(36));
            if (!this.isBlocked(candidate) && this.liveAgent(candidate) === undefined)
                return makeSessionId(candidate);
        }
        return makeSessionId(base + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8));
    }
    isBlocked(id) { return this.brokenSessions.has(id) || this.retiredSessionIds.has(id); }
    retireSession(id) {
        if (id === '')
            return;
        this.brokenSessions.add(id);
        this.retiredSessionIds.add(id);
        void this.saveRetired();
    }
    unRetireSession(id) {
        this.brokenSessions.delete(id);
        this.retiredSessionIds.delete(id);
        void this.saveRetired();
    }
    switchableSessions(chatId) { return [...(this.switchableByChat.get(chatId) ?? [])].sort((a, b) => a.retiredAt - b.retiredAt); }
    brokenSessionCount() { return this.brokenSessions.size; }
    /**
     * 清理一条 stale 的 switchable 条目：/session 列表预览读取失败（会话日志缺失/损坏）时由命令层调用。
     * 只从可切回列表摘除并落盘；不碰当前绑定/映射，保留 retired 封禁（防该 id 被重新 resume/建出来）。返回是否删了。
     */
    dropSwitchable(chatId, sessionId) {
        if (!(this.switchableByChat.get(chatId) ?? []).some(entry => entry.id === sessionId))
            return false;
        this.removeSwitchable(chatId, sessionId);
        return true;
    }
    recordSwitchable(chatId, sessionId) {
        const rest = (this.switchableByChat.get(chatId) ?? []).filter(entry => entry.id !== sessionId);
        this.switchableByChat.set(chatId, [...rest, { id: sessionId, retiredAt: this.now() }].slice(-SWITCHABLE_CAP));
        void this.saveSwitchable();
    }
    removeSwitchable(chatId, sessionId) {
        const next = (this.switchableByChat.get(chatId) ?? []).filter(entry => entry.id !== sessionId);
        if (next.length === 0)
            this.switchableByChat.delete(chatId);
        else
            this.switchableByChat.set(chatId, next);
        void this.saveSwitchable();
    }
    reportOccupied(chatId, sessionId) {
        const now = this.now();
        const last = this.occupiedAt.get(chatId);
        if (last !== undefined && now - last < this.timing.occupiedNoticeIntervalMs) {
            this.log('debug', 'occupied notice suppressed (rate-limited) for ' + chatId);
            return;
        }
        this.occupiedAt.set(chatId, now);
        this.log('warn', 'session for ' + chatId + ' @ ' + sessionId + ' still occupied; sending a rate-limited notice');
        try {
            const result = this.deps.onOccupied?.(chatId, sessionId);
            if (result !== undefined && typeof result.then === 'function')
                void Promise.resolve(result).catch(error => this.log('warn', 'occupied notice failed for ' + chatId + ': ' + describeError(error)));
        }
        catch (error) {
            this.log('warn', 'occupied notice failed for ' + chatId + ': ' + describeError(error));
        }
    }
}
