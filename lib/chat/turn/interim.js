/** 中间消息（interim）。 */
import { isSilenceText, stripBoundaryLeakage, textOfContentBlocks } from '../outbound/text.js';
import { describeError } from '../session/chat.js';
export const INTERIM_PENDING_FLUSH_MS = 400;
export const INTERIM_RECALL_SPACING_MS = 60;
export const DEFAULT_INTERIM_RECALL_MS = 90_000;
const SUMMARY_TITLE = '📋 本轮中间记录';
export class InterimTracker {
    deps;
    states = new Map();
    now;
    scheduleFn;
    cancelFn;
    constructor(deps) {
        this.deps = deps;
        this.now = deps.now ?? (() => Date.now());
        this.scheduleFn = deps.schedule ?? ((fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; });
        this.cancelFn = deps.cancel ?? (handle => clearTimeout(handle));
    }
    chat(chatId) {
        let state = this.states.get(chatId);
        if (state === undefined) {
            state = { state: 'idle', epoch: 0, loopPending: null, loopBuffer: [], inFlight: new Set(), recallTimers: new Map(), recalled: new Set() };
            this.states.set(chatId, state);
        }
        return state;
    }
    log(level, message) { this.deps.log?.(level, message); }
    live(chatId, state) { return this.states.get(chatId) === state; }
    beginTurn(state, clearLoop) {
        state.epoch += 1;
        this.clearFlush(state);
        state.flushedPending = undefined;
        state.state = 'idle';
        if (clearLoop) {
            state.loopPending = null;
            state.loopBuffer = [];
        }
    }
    onTurnStart(chatId) {
        const state = this.chat(chatId);
        state.recalled.clear();
        this.flushPending(chatId, state);
        this.beginTurn(state, true);
    }
    onNewUserTurn(chatId) {
        const state = this.chat(chatId);
        if (state.state !== 'idle')
            this.flushPending(chatId, state);
        this.beginTurn(state, true);
    }
    flushPending(chatId, state) {
        const pending = state.loopPending;
        if (pending === null)
            return;
        state.loopPending = null;
        void this.sendFinal(chatId, pending);
    }
    async sendFinal(chatId, text) {
        if (isSilenceText(text)) {
            this.log('info', 'silenced turn for ' + chatId);
            return;
        }
        try {
            await this.deps.sendReply(chatId, text, { queuable: true });
        }
        catch (error) {
            this.log('warn', 'final send failed: ' + describeError(error));
        }
    }
    clearLoop(chatId) {
        const state = this.chat(chatId);
        state.loopPending = null;
        state.loopBuffer = [];
    }
    takePendingText(chatId) {
        const state = this.chat(chatId);
        const pending = state.loopPending;
        state.loopPending = null;
        return pending;
    }
    inspect(chatId) {
        const state = this.chat(chatId);
        return { state: state.state, loopPending: state.loopPending, buffer: state.loopBuffer.map(entry => ({ ...entry })), recalled: [...state.recalled], pendingFlush: state.flushTimer !== undefined };
    }
    onAssistantMessage(chatId, message) {
        const state = this.chat(chatId);
        if (message.id !== undefined) {
            if (state.lastMessageId === message.id)
                return;
            state.lastMessageId = message.id;
        }
        const content = message.content ?? [];
        const text = textOfContentBlocks(content);
        if (text === '')
            return;
        if (isSilenceText(text)) {
            this.log('info', 'silenced turn for ' + chatId);
            return;
        }
        state.state = 'accumulating';
        state.flushedPending = undefined;
        if (this.deps.effectiveInterim(chatId)) {
            const prior = state.loopPending;
            if (prior !== null) {
                state.loopPending = null;
                this.clearFlush(state);
                this.sendInterim(chatId, state, prior);
            }
            if (content.some(block => block.type === 'tool-call'))
                this.sendInterim(chatId, state, text);
            else {
                state.loopPending = text;
                this.armFlush(chatId, state);
            }
        }
        else {
            const prior = state.loopPending;
            if (prior !== null && prior !== text)
                this.log('warn', 'instant 模式：上段正文被新段覆盖（' + prior.length + ' 字），只保留后者: ' + chatId);
            state.loopPending = text;
        }
    }
    onTurnEnd(chatId, onSettled) {
        const state = this.chat(chatId);
        const done = () => { try {
            onSettled?.();
        }
        catch { /* 结算回调失败不影响清理 */ } };
        if (state.state === 'settling') {
            done();
            return;
        }
        this.clearFlush(state);
        if (this.deps.effectiveInterim(chatId)) {
            state.state = 'settling';
            void this.settleLoop(chatId, state).finally(done);
            return;
        }
        state.state = 'idle';
        const final = state.loopPending;
        state.loopPending = null;
        if (final === null) {
            this.log('info', 'turn settled for ' + chatId);
            done();
            return;
        }
        void this.sendFinal(chatId, final).finally(() => { this.log('info', 'turn settled for ' + chatId); done(); });
    }
    reset(chatId) { this.beginTurn(this.chat(chatId), true); }
    drop(chatId) {
        const state = this.states.get(chatId);
        if (state === undefined)
            return;
        this.clearFlush(state);
        for (const timer of state.recallTimers.values())
            this.cancelFn(timer);
        state.recallTimers.clear();
        this.states.delete(chatId);
    }
    stopAll() {
        for (const chatId of [...this.states.keys()])
            this.drop(chatId);
    }
    armFlush(chatId, state) {
        this.clearFlush(state);
        const ms = this.deps.config.pendingFlushMs ?? INTERIM_PENDING_FLUSH_MS;
        state.flushTimer = this.scheduleFn(() => {
            state.flushTimer = undefined;
            const pending = state.loopPending;
            if (pending === null)
                return;
            state.loopPending = null;
            state.flushedPending = pending;
            this.sendInterim(chatId, state, pending);
        }, ms);
    }
    clearFlush(state) {
        if (state.flushTimer === undefined)
            return;
        this.cancelFn(state.flushTimer);
        state.flushTimer = undefined;
    }
    sendInterim(chatId, state, text) {
        const entry = { id: '', text, sentAt: 0 };
        state.loopBuffer.push(entry);
        const task = this.deps.sendReply(chatId, text).then(ids => {
            this.completeInterim(chatId, state, entry, ids);
        }, error => {
            const at = state.loopBuffer.indexOf(entry);
            if (at >= 0)
                state.loopBuffer.splice(at, 1);
            this.log('warn', 'interim send failed: ' + describeError(error));
        });
        state.inFlight.add(task);
        void task.then(() => { state.inFlight.delete(task); });
    }
    completeInterim(chatId, state, entry, ids) {
        if (!this.live(chatId, state))
            return;
        const sentAt = this.now();
        const messageIds = ids.filter(id => id !== 'forward' && id !== '');
        const index = state.loopBuffer.indexOf(entry);
        if (index >= 0)
            state.loopBuffer.splice(index, 1, ...messageIds.map((id, i) => ({ id, text: i === 0 ? entry.text : '', sentAt })));
        if (this.deps.config.interimRecall !== true || this.deps.recallMessage === undefined)
            return;
        const delay = this.deps.config.interimRecallMs ?? DEFAULT_INTERIM_RECALL_MS;
        for (const id of messageIds) {
            const timer = this.scheduleFn(() => {
                state.recallTimers.delete(id);
                void this.revoke(chatId, state, id);
            }, delay);
            state.recallTimers.set(id, timer);
        }
    }
    async revoke(chatId, state, id) {
        if (state.recalled.has(id) || this.deps.recallMessage === undefined)
            return;
        try {
            await this.deps.recallMessage(chatId, id);
            state.recalled.add(id);
        }
        catch (error) {
            this.log('debug', 'interim auto-recall failed for ' + id + ': ' + describeError(error));
        }
    }
    async sendSummary(chatId, trail) {
        const promptStyle = this.deps.config.promptStyle ?? 'tag';
        const body = trail
            .map(entry => stripBoundaryLeakage(entry.text, { promptStyle }).trim())
            .filter(text => text !== '')
            .map((text, index) => (index + 1) + '. ' + text)
            .join('\n\n');
        if (body === '')
            return false;
        const ids = await this.deps.sendReply(chatId, SUMMARY_TITLE + '\n\n' + body, { bubbles: false, queuable: true });
        return ids.length > 0;
    }
    clearRecallTimer(state, id) {
        const timer = state.recallTimers.get(id);
        if (timer === undefined)
            return;
        this.cancelFn(timer);
        state.recallTimers.delete(id);
    }
    async recallLoopMessages(chatId, state, trail) {
        if (this.deps.recallMessage === undefined)
            return;
        const spacing = this.deps.config.recallSpacingMs ?? INTERIM_RECALL_SPACING_MS;
        for (const entry of trail) {
            if (!this.live(chatId, state))
                return;
            if (entry.id === '' || state.recalled.has(entry.id))
                continue;
            this.clearRecallTimer(state, entry.id);
            try {
                await this.deps.recallMessage(chatId, entry.id);
                state.recalled.add(entry.id);
                if (spacing > 0)
                    await new Promise(resolve => { this.scheduleFn(() => resolve(), spacing); });
            }
            catch (error) {
                this.log('debug', 'loop recall delete_msg failed for ' + entry.id + ': ' + describeError(error));
            }
        }
    }
    clearTrailTimers(state, entries) {
        for (const entry of entries)
            this.clearRecallTimer(state, entry.id);
    }
    async settleLoop(chatId, state) {
        const epoch = state.epoch;
        const stale = () => state.epoch !== epoch || !this.live(chatId, state);
        try {
            await this.deps.chainTail(chatId);
        }
        catch { /* chainTail 失败不阻断结算 */ }
        if (stale())
            return;
        await Promise.all([...state.inFlight]);
        if (stale())
            return;
        const buf = state.loopBuffer;
        state.loopBuffer = [];
        let trail = buf;
        const flushed = state.flushedPending;
        state.flushedPending = undefined;
        let last = -1;
        for (let i = buf.length - 1; i >= 0; i -= 1) {
            if (buf[i].text !== '') {
                last = i;
                break;
            }
        }
        const live = state.loopPending ?? flushed;
        if (live != null && last >= 0 && buf[last].text === live) {
            this.clearTrailTimers(state, buf.slice(last));
            trail = buf.slice(0, last);
            if (state.loopPending !== null) {
                state.loopPending = null;
                this.log('debug', 'final already delivered live, skip re-send for ' + chatId);
            }
            else
                this.log('debug', 'final already delivered live (flush), skip re-send for ' + chatId);
        }
        if (this.deps.config.interimRecall === true && trail.length >= 1) {
            let summarized = false;
            try {
                summarized = await this.sendSummary(chatId, trail);
            }
            catch (error) {
                this.log('warn', 'interim summary send failed: ' + describeError(error));
            }
            if (summarized && !stale()) {
                try {
                    await this.recallLoopMessages(chatId, state, trail);
                }
                catch (error) {
                    this.log('warn', 'loop recall failed: ' + describeError(error));
                }
            }
        }
        if (stale())
            return;
        if (state.loopPending !== null) {
            const final = state.loopPending;
            state.loopPending = null;
            await this.sendFinal(chatId, final);
        }
        if (state.state === 'settling')
            state.state = 'idle';
        this.log('info', 'turn settled for ' + chatId);
    }
}
