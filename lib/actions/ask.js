import { defineTool } from '@deepseek-ai/dsh-tools';
import { describeError, resolveNoticeText } from '../chat/index.js';
import { normalizeTimeoutSeconds, parseQuestionAnswer, QUESTION_TIMEOUT_MAX_SECONDS, QUESTION_TIMEOUT_SECONDS, renderQuestionCard } from './cards.js';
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
const PENDING_NOTICE = 'No answer batch arrived before the timeout. This is pending, not a skipped answer. Continue useful independent work. '
    + 'The user can still answer; their reply will be a user message identified as answer_to_pending_question with this callId and the original questions. '
    + 'Do not treat this as permission. （QQ 端：用户随后的回复若匹配该问题，插件会自动结算并把答案回传给你。）';
const isOpen = (record) => record.status === 'pending' || record.status === 'waiting';
const questionsOf = (record) => (Array.isArray(record.payload?.questions) ? record.payload.questions : []);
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
            return { pending: true };
        },
        async onUserQuestionsRequest(raw, next, service) {
            if (!isEnabled())
                return next();
            const request = (raw ?? {});
            const callId = typeof request.wait?.callId === 'string' ? request.wait.callId : '';
            if (request.wait?.timed !== true || callId === '')
                return next();
            const chatId = deps.locateChat(request.agent);
            if (chatId === undefined || !relayAllowed(chatId))
                return next();
            const record = interactions.forChat(chatId, 'question').find(item => isOpen(item) && item.callId === callId);
            if (record === undefined)
                return next();
            const useService = service ?? deps.userQuestions;
            if (useService === undefined)
                return next();
            const signal = request.signal;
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
            handledLate.add(lateHit.record.id);
            if (handledLate.size > LATE_ANSWER_MAX) {
                const oldest = handledLate.values().next();
                if (oldest.done !== true)
                    handledLate.delete(oldest.value);
            }
            await sendReceipt(chatId);
            try {
                await deps.dispatchLateAnswer(chatId, '（补答超时的提问）' + text);
            }
            catch (error) {
                log('warn', '补答超时的提问派发失败: ' + describeError(error));
            }
            return true;
        },
        forgetChat(chatId) { late.delete(chatId); },
    };
}
function validateTimeout(timeout) {
    const seconds = normalizeTimeoutSeconds(timeout);
    if (seconds !== undefined)
        return seconds;
    throw new Error('timeout must be a positive integer up to ' + QUESTION_TIMEOUT_MAX_SECONDS + ' seconds；无限等待（-1）在 QQ 桥接下不可结算，请传有限秒数');
}
function toRequest(question) {
    const options = Array.isArray(question.options)
        ? question.options
            .filter((option) => typeof option === 'object' && option !== null && typeof option.label === 'string')
            .map(option => (option.description === undefined ? { label: option.label } : { label: option.label, description: option.description }))
        : undefined;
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
        description: 'Ask brief, direct, self-contained questions about missing information before you continue. '
            + 'Each question is answered exactly once; a response item with empty selected and no custom means the user '
            + 'skipped that question: continue without it, do not ask it again, and do not treat the skip as permission. '
            + 'A pending result instead means no answer batch arrived before the timeout and the user can still answer.',
        parameters: {
            questions: {
                type: 'array', required: true,
                items: {
                    type: 'object', additionalProperties: false,
                    properties: {
                        id: { type: 'string', description: 'Unique id for this question within the call.' },
                        question: { type: 'string', description: 'The question text.' },
                        header: { type: 'string', description: 'Optional short header shown before the question.' },
                        options: {
                            type: 'array',
                            items: { type: 'object', additionalProperties: false, properties: { label: { type: 'string' }, description: { type: 'string' } } },
                            description: 'Fixed options; omit for a free-form question.',
                        },
                        multi_select: { type: 'boolean', description: 'Allow multiple options per answer.' },
                    },
                },
                description: 'Questions to ask. Keep each self-contained: the user replies from QQ without seeing the conversation.',
            },
            timeout: { type: 'integer', description: 'Seconds to wait for an answer before returning pending. Default ' + defaultTimeout + '.' },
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
                return [{ type: 'text', text: '用户已回答：\n' + lines.join('\n') }];
            },
        },
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const input = (args ?? {});
            const questions = Array.isArray(input.questions) ? input.questions : [];
            if (questions.length === 0)
                throw new Error('ask_user_question: questions 不能为空');
            const ids = new Set();
            for (const question of questions) {
                if (typeof question.id !== 'string' || question.id === '')
                    throw new Error('ask_user_question: 每个问题必须有非空 id');
                if (ids.has(question.id))
                    throw new Error('question id ' + JSON.stringify(question.id) + ' must be unique within this call');
                ids.add(question.id);
                if (typeof question.question !== 'string' || question.question.trim() === '')
                    throw new Error('ask_user_question: 每个问题必须有 question 文本');
                if (question.options !== undefined && !Array.isArray(question.options))
                    throw new Error('ask_user_question: ' + question.id + ' 的 options 必须是数组');
                if (Array.isArray(question.options) && question.options.some(option => typeof option?.label !== 'string')) {
                    throw new Error('ask_user_question: ' + question.id + ' 的每个 option 必须有 label 文本');
                }
            }
            const timeout = input.timeout === undefined || input.timeout === null ? defaultTimeout : validateTimeout(input.timeout);
            const callId = String(exec.callId ?? '');
            if (deps.relay.enabled) {
                const batch = questions.map(question => ({
                    id: question.id, question: question.question, header: question.header ?? '',
                    options: (question.options ?? []).map(option => option.label), multiSelect: question.multi_select === true,
                }));
                const qq = await deps.relay.waitForCall(deps.chatId, { callId, questions: batch, timeoutMs: timeout * 1000 }, exec.signal);
                if (qq !== undefined) {
                    if ('pending' in qq)
                        return { pending: true, callId: exec.callId, message: PENDING_NOTICE };
                    return answerResult(qq);
                }
            }
            if (service !== undefined) {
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
export function installQuestionScopeHook(agentCtx, relay, service) {
    const hooks = agentCtx;
    const off = hooks.on('user-questions/request', (request, next) => relay.onUserQuestionsRequest(request, next, service));
    return () => {
        try {
            off();
        }
        catch { /* 已退订/scope 已释放 */ }
    };
}
