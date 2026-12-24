import { describeError, resolveNoticeText } from '../chat/index.js';
import { CARD_TIMEOUT_NOTICE, parseQuestionAnswer, QUESTION_TIMEOUT_SECONDS, renderQuestionCard } from './cards.js';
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
