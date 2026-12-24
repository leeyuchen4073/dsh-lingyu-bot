import { defineTool } from '@deepseek-ai/dsh-tools';
import { describeError, resolveNoticeText } from '../chat/index.js';
import { CARD_TIMEOUT_NOTICE, normalizeTimeoutSeconds, parseAskQuestions, parseQuestionAnswer, QUESTION_TIMEOUT_MAX_SECONDS, QUESTION_TIMEOUT_SECONDS, renderQuestionCard } from './cards.js';
import { DEFAULT_NOTICE_TEXTS } from '../shared/notice-texts.js';
export const ASK_USER_TIMEOUT_SECONDS = QUESTION_TIMEOUT_SECONDS;
export const ASK_USER_TIMEOUT_MS = ASK_USER_TIMEOUT_SECONDS * 1000;
export const ANSWER_ACCEPTED_NOTICE = DEFAULT_NOTICE_TEXTS.answerAccepted;
export const LATE_ANSWER_WINDOW_MS = 15 * 60_000;
const LATE_ANSWER_MAX = 100;
export function resolveUserQuestions(ctx) {
    try {
        const host = ctx;
        if (host === undefined)
            return undefined;
        const service = typeof host.get === 'function' ? host.get('userQuestions') : host.userQuestions;
        return service === undefined || service === null ? undefined : service;
    }
    catch {
        return undefined;
    }
}
const PENDING_NOTICE = '没等到答案，暂挂起（不是跳过，不算同意）；对方之后回答会以 answer_to_pending_question 消息回来，可先做别的。';
const isOpen = (record) => record.status === 'pending' || record.status === 'waiting';
const questionsOf = (record) => (Array.isArray(record.payload?.questions) ? record.payload.questions : []);
function planReviewQuestion(raw) {
    if (!Array.isArray(raw) || raw.length !== 1)
        return undefined;
    const value = raw[0];
    if (typeof value !== 'object' || value === null)
        return undefined;
    const q = value;
    if (q.intent?.kind !== 'plan-review' || typeof q.intent.approve !== 'string')
        return undefined;
    if (typeof q.detail !== 'string' || q.detail.trim() === '' || typeof q.question !== 'string')
        return undefined;
    const options = (Array.isArray(q.options) ? q.options : [])
        .map(option => (typeof option === 'object' && option !== null ? option.label : undefined))
        .filter((label) => typeof label === 'string');
    if (options.length === 0)
        return undefined;
    return {
        callId: typeof q.intent.callId === 'string' ? q.intent.callId : '',
        question: {
            id: typeof q.id === 'string' && q.id !== '' ? q.id : 'plan-review', question: q.question,
            header: typeof q.header === 'string' ? q.header : '', options,
            multiSelect: false, detail: q.detail.trim(), approve: q.intent.approve,
        },
    };
}
function findAnswer(records, text, accept) {
    for (let i = records.length - 1; i >= 0; i -= 1) {
        const record = records[i];
        if (!accept(record))
            continue;
        const answers = parseQuestionAnswer(text, questionsOf(record));
        if (answers !== undefined)
            return { record, answers };
    }
    return undefined;
}
export function createQuestionRelay(deps) {
    const log = deps.log ?? (() => undefined);
    const now = deps.now ?? (() => Date.now());
    const isEnabled = () => deps.enabled !== false;
    const relayAllowed = (chatId) => deps.canRelay === undefined || deps.canRelay(chatId);
    const interactions = deps.interactions;
    const late = new Map();
    const handledLate = new Set();
    const rememberHandled = (id) => {
        handledLate.add(id);
        if (handledLate.size > LATE_ANSWER_MAX) {
            const oldest = handledLate.values().next();
            if (oldest.done !== true)
                handledLate.delete(oldest.value);
        }
    };
    function ensureRecord(chatId, call) {
        if (call.callId !== '') {
            const existing = interactions.forChat(chatId, 'question').find(record => isOpen(record) && record.callId === call.callId);
            if (existing !== undefined)
                return { record: existing, created: false };
        }
        for (const record of interactions.forChat(chatId, 'question'))
            if (isOpen(record))
                interactions.cancel(record.id, 'superseded');
        late.delete(chatId);
        const record = interactions.create({
            kind: 'question', chatId, ...(call.callId !== '' ? { callId: call.callId } : {}),
            payload: { questions: call.questions }, timeoutMs: call.timeoutMs ?? ASK_USER_TIMEOUT_MS,
        });
        return { record, created: true };
    }
    async function sendCardText(chatId, text, failMessage, onFail) {
        try {
            await deps.outbound.sendText(chatId, text, { bubbles: false });
        }
        catch (error) {
            onFail?.();
            log('warn', failMessage + ': ' + describeError(error));
        }
    }
    async function sendCard(chatId, call, fail) {
        await sendCardText(chatId, renderQuestionCard(call), '问题卡片发送失败 (' + chatId + ')', fail);
    }
    async function sendReceipt(chatId) {
        const notice = resolveNoticeText(deps.answerAccepted, ANSWER_ACCEPTED_NOTICE);
        if (notice !== null)
            await sendCardText(chatId, notice, '回答回执发送失败');
    }
    async function holdForegroundWait(service, agent, callId, signal) {
        if (signal === undefined || signal.aborted)
            return undefined;
        const attach = service;
        if (typeof attach.attachWait !== 'function')
            return undefined;
        const claim = new AbortController();
        try {
            const stream = attach.attachWait(agent, callId, claim.signal);
            const opening = await stream.next();
            const remainingMs = opening.value?.remainingMs;
            if (opening.done === true || typeof remainingMs !== 'number' || !(remainingMs > 0)) {
                claim.abort();
                return undefined;
            }
            const ended = (async () => {
                for (;;) {
                    const frame = await stream.next();
                    if (frame.done === true)
                        return;
                }
            })().catch(() => undefined);
            return { remainingMs, release: () => claim.abort(), ended };
        }
        catch {
            claim.abort();
            return undefined;
        }
    }
    async function awaitAnswer(recordId, signal, hold) {
        const waiting = interactions.wait(recordId, signal === undefined ? {} : { signal })
            .then(outcome => (outcome.status === 'resolved' ? outcome.result : undefined));
        if (hold === undefined)
            return waiting;
        let timer;
        const deadline = new Promise(resolve => {
            void hold.ended.then(() => resolve(undefined));
            timer = setTimeout(() => resolve(undefined), Math.max(0, hold.remainingMs));
            timer.unref?.();
        });
        try {
            return await Promise.race([waiting, deadline]);
        }
        finally {
            if (timer !== undefined)
                clearTimeout(timer);
        }
    }
    async function deliverHostAnswer(entry, answers) {
        try {
            const settled = await entry.service.answer(entry.agent, entry.callId, { answers });
            if (settled !== true) {
                log('info', '问题迟到答复：宿主没接受（callId=' + entry.callId + '）');
                return false;
            }
            return true;
        }
        catch (error) {
            log('info', '问题迟到答复提交失败: ' + describeError(error));
            return false;
        }
    }
    const notifyTimeout = async (chatId) => {
        await sendCardText(chatId, CARD_TIMEOUT_NOTICE, '超时提示发送失败');
    };
    const handOff = (chatId, callId) => {
        const records = interactions.forChat(chatId, 'question');
        for (let i = records.length - 1; i >= 0; i -= 1) {
            const record = records[i];
            if (record.status === 'timeout' && (callId === '' || record.callId === callId)) {
                rememberHandled(record.id);
                return;
            }
        }
    };
    return {
        get enabled() { return isEnabled(); },
        onQuestionCall(chatId, call) {
            if (!isEnabled() || !relayAllowed(chatId))
                return;
            if (call.callId === '') {
                void sendCard(chatId, call, () => undefined);
                return;
            }
            const { record, created } = ensureRecord(chatId, call);
            if (created)
                void sendCard(chatId, call, () => { interactions.cancel(record.id, 'card-send-failed'); });
        },
        async waitForCall(chatId, call, signal) {
            if (!isEnabled() || !relayAllowed(chatId))
                return undefined;
            const { record, created } = ensureRecord(chatId, call);
            if (created)
                await sendCard(chatId, call, () => { interactions.cancel(record.id, 'card-send-failed'); });
            const outcome = await interactions.wait(record.id, signal === undefined ? {} : { signal });
            if (outcome.status === 'resolved')
                return { answers: outcome.result };
            if (outcome.status === 'cancelled' && outcome.reason === 'card-send-failed')
                return undefined;
            return { pending: true, timeout: outcome.status === 'timeout' };
        },
        async onUserQuestionsRequest(raw, next, service) {
            if (!isEnabled())
                return next();
            const request = (raw ?? {});
            const chatId = deps.locateChat(request.agent);
            const signal = request.signal;
            if (request.wait?.timed !== true) {
                const plan = planReviewQuestion(request.questions);
                if (plan === undefined || chatId === undefined || !relayAllowed(chatId))
                    return next();
                const call = { callId: plan.callId, questions: [plan.question], timeoutMs: ASK_USER_TIMEOUT_MS };
                const { record, created } = ensureRecord(chatId, call);
                if (created)
                    await sendCard(chatId, call, () => { interactions.cancel(record.id, 'card-send-failed'); });
                const outcome = await interactions.wait(record.id, signal === undefined ? {} : { signal });
                if (outcome.status === 'resolved')
                    return { answers: outcome.result };
                if (signal?.aborted !== true) {
                    if (outcome.status === 'timeout') {
                        await notifyTimeout(chatId);
                        handOff(chatId, plan.callId);
                    }
                    interactions.cancel(record.id, outcome.status === 'timeout' ? 'timed-out' : 'cancelled');
                }
                return next();
            }
            const callId = typeof request.wait.callId === 'string' ? request.wait.callId : '';
            if (callId === '' || chatId === undefined || !relayAllowed(chatId))
                return next();
            const record = interactions.forChat(chatId, 'question').find(item => isOpen(item) && item.callId === callId);
            if (record === undefined)
                return next();
            const useService = service ?? deps.userQuestions;
            if (useService === undefined)
                return next();
            const aborted = () => signal?.aborted === true;
            if (aborted())
                return next();
            const questions = questionsOf(record);
            const hold = await holdForegroundWait(useService, request.agent, callId, signal);
            const answers = await awaitAnswer(record.id, signal, hold);
            hold?.release();
            if (answers !== undefined)
                return { answers };
            if (aborted())
                return next();
            if (!interactions.cancel(record.id, 'foreground-gave-up')) {
                const current = interactions.get(record.id);
                if (current?.status === 'resolved')
                    return { answers: current.result };
            }
            late.set(chatId, { callId, agent: request.agent, questions, service: useService });
            return next();
        },
        async interceptQuestionAnswer(chatId, text, sender) {
            if (sender.role !== 'admin' || !relayAllowed(chatId))
                return false;
            if (text.trim() === '')
                return false;
            const records = interactions.forChat(chatId, 'question');
            const openHit = findAnswer(records.filter(isOpen), text, () => true);
            if (openHit !== undefined) {
                interactions.resolve(openHit.record.id, openHit.answers);
                await sendReceipt(chatId);
                return true;
            }
            const hostPending = late.get(chatId);
            if (hostPending !== undefined) {
                const answers = parseQuestionAnswer(text, hostPending.questions);
                if (answers !== undefined) {
                    if (!(await deliverHostAnswer(hostPending, answers)))
                        return false;
                    late.delete(chatId);
                    await sendReceipt(chatId);
                    return true;
                }
            }
            if (deps.dispatchLateAnswer === undefined)
                return false;
            const lateHit = findAnswer(records, text, record => record.status === 'timeout' && !handledLate.has(record.id) && now() - record.updatedAt <= LATE_ANSWER_WINDOW_MS);
            if (lateHit === undefined)
                return false;
            rememberHandled(lateHit.record.id);
            await sendReceipt(chatId);
            try {
                await deps.dispatchLateAnswer(chatId, '（补答超时的提问）' + text);
            }
            catch (error) {
                log('warn', '补答超时的提问派发失败: ' + describeError(error));
            }
            return true;
        },
        notifyTimeout,
        handOff,
        forgetChat(chatId) { late.delete(chatId); },
    };
}
function validateTimeout(timeout) {
    const seconds = normalizeTimeoutSeconds(timeout);
    if (seconds !== undefined)
        return seconds;
    throw new Error('timeout 必须是 1–' + QUESTION_TIMEOUT_MAX_SECONDS + ' 的整数秒；QQ 桥接下不支持无限等待');
}
function toRequest(question) {
    const options = question.options?.map(option => (option.description === undefined ? { label: option.label } : { label: option.label, description: option.description }));
    return {
        id: question.id, question: question.question,
        ...(question.header !== undefined ? { header: question.header } : {}),
        ...(options !== undefined ? { options } : {}),
        ...(question.multi_select === true ? { multiSelect: true } : {}),
    };
}
function answerResult(result) {
    return { answers: result.answers.map(answer => ({ id: answer.id, selected: [...answer.selected], ...(answer.custom === undefined ? {} : { custom: answer.custom }) })) };
}
export function registerAskUserTool(agentCtx, deps) {
    const log = deps.log ?? (() => undefined);
    const service = deps.userQuestions ?? resolveUserQuestions(agentCtx);
    if (service === undefined && !deps.relay.enabled) {
        log('debug', '宿主无 userQuestions 服务且卡片转发关闭，跳过 ask_user_question 注册');
        return undefined;
    }
    const defaultTimeout = validateTimeout(deps.timeoutSeconds ?? ASK_USER_TIMEOUT_SECONDS);
    const tool = defineTool({
        name: 'ask_user_question',
        description: '向对方提问，拿到答案后返回；等太久会转 Web 等对方答完，跳过不算同意。',
        parameters: {
            questions: {
                type: 'array', required: true,
                items: {
                    type: 'object', additionalProperties: false,
                    properties: {
                        id: { type: 'string', description: '本题 id，同一次提问内唯一' },
                        question: { type: 'string', description: '问题文本' },
                        header: { type: 'string', description: '短标题（可选）' },
                        options: {
                            type: 'array',
                            items: { type: 'object', additionalProperties: false, properties: { label: { type: 'string' }, description: { type: 'string' } } },
                            description: '固定选项；省略 = 自由回答',
                        },
                        multi_select: { type: 'boolean', description: '可多选' },
                    },
                },
                description: '问题列表；每道题要独立完整，对方看不到上下文',
            },
            timeout: { type: 'integer', description: '等待秒数（默认 ' + defaultTimeout + '）；超时转 Web 等对方答' },
        },
        output: {
            schema: { type: 'json' },
            render: (_args, value) => {
                const result = value;
                if (result !== null && typeof result === 'object' && result.pending === true)
                    return [{ type: 'text', text: JSON.stringify(result) }];
                const lines = (result?.answers ?? []).map(answer => {
                    const parts = [answer.id + ': ' + (answer.selected.length > 0 ? answer.selected.join(', ') : '（未选选项）')];
                    if (answer.custom !== undefined && answer.custom !== '')
                        parts.push('补充: ' + answer.custom);
                    return parts.join('；');
                });
                return [{ type: 'text', text: '对方回答：\n' + lines.join('\n') }];
            },
        },
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const input = (args ?? {});
            let questions;
            try {
                questions = parseAskQuestions(input.questions);
            }
            catch (error) {
                throw new Error('ask_user_question: ' + (error instanceof Error ? error.message : String(error)));
            }
            const timeout = input.timeout === undefined || input.timeout === null ? defaultTimeout : validateTimeout(input.timeout);
            const callId = String(exec.callId ?? '');
            let qqPending = false;
            if (deps.relay.enabled) {
                const batch = questions.map(question => ({
                    id: question.id, question: question.question, header: question.header ?? '',
                    options: (question.options ?? []).map(option => option.label), multiSelect: question.multi_select === true,
                }));
                const qq = await deps.relay.waitForCall(deps.chatId, { callId, questions: batch, timeoutMs: timeout * 1000 }, exec.signal);
                if (qq !== undefined) {
                    if (!('pending' in qq))
                        return answerResult(qq);
                    if (!qq.timeout)
                        return { pending: true, callId: exec.callId, message: PENDING_NOTICE };
                    qqPending = true;
                }
            }
            if (service !== undefined) {
                if (qqPending)
                    deps.relay.handOff(deps.chatId, callId);
                if (qqPending && typeof service.ask === 'function') {
                    await deps.relay.notifyTimeout(deps.chatId);
                    const result = await service.ask({ questions: questions.map(toRequest), agent: exec.agent, signal: exec.signal });
                    return answerResult(result);
                }
                const result = await service.askTimed({ questions: questions.map(toRequest), agent: exec.agent, signal: exec.signal }, callId, timeout * 1000);
                if ('pending' in result)
                    return { ...result, message: PENDING_NOTICE };
                return answerResult(result);
            }
            return { pending: true, callId: exec.callId, message: PENDING_NOTICE };
        },
    });
    try {
        const disposer = agentCtx.tools.register(tool);
        log('debug', 'ask_user_question 已注册（timed，默认 ' + defaultTimeout + 's）');
        return disposer;
    }
    catch (error) {
        log('debug', 'ask_user_question 注册跳过（本 scope 已有同名工具）: ' + describeError(error));
        return undefined;
    }
}
export function installQuestionScopeHook(agentCtx, relay, service, log) {
    const hooks = agentCtx;
    const off = hooks.on('user-questions/request', async (request, next) => {
        let delegated = false;
        const pass = () => { delegated = true; return next(); };
        try {
            return await relay.onUserQuestionsRequest(request, pass, service);
        }
        catch (error) {
            const code = typeof error === 'object' && error !== null ? error.code : undefined;
            if (delegated || code === 'ASK_CANCELLED' || code === 'ASK_ABORTED')
                throw error;
            log?.('warn', '提问转发失败，交回 Web: ' + describeError(error));
            return next();
        }
    }, { prepend: true });
    return () => {
        try {
            off();
        }
        catch { /* 已退订/scope 已释放 */ }
    };
}
