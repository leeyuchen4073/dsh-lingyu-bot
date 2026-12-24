import { defineTool } from '@deepseek-ai/dsh-tools';
import { describeError } from '../chat/index.js';
import { normalizeTimeoutSeconds, parseAskQuestions, QUESTION_TIMEOUT_MAX_SECONDS } from './cards.js';
import { ASK_USER_TIMEOUT_SECONDS, resolveUserQuestions } from './ask-relay.js';
const PENDING_NOTICE = '没等到答案，暂挂起（不是跳过，不算同意）；对方之后回答会以 answer_to_pending_question 消息回来，可先做别的。';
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
