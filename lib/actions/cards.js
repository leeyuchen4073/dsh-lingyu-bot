import { describeError } from '../chat/index.js';
export const QUESTION_TIMEOUT_SECONDS = 300;
export const QUESTION_TIMEOUT_MAX_SECONDS = 2_147_483;
export function normalizeTimeoutSeconds(raw) {
    return typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= QUESTION_TIMEOUT_MAX_SECONDS ? raw : undefined;
}
export function parseQuestionCall(rawArguments, callId) {
    if (typeof rawArguments !== 'string' || rawArguments === '')
        return undefined;
    let parsed;
    try {
        parsed = JSON.parse(rawArguments);
    }
    catch {
        return undefined;
    }
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0)
        return undefined;
    const questions = parsed.questions.flatMap((entry, index) => {
        if (typeof entry !== 'object' || entry === null)
            return [];
        const q = entry;
        if (typeof q.question !== 'string')
            return [];
        const options = (Array.isArray(q.options) ? q.options : [])
            .map(option => (typeof option === 'object' && option !== null ? option.label : undefined))
            .filter((label) => typeof label === 'string');
        return [{ id: typeof q.id === 'string' && q.id !== '' ? q.id : 'q' + (index + 1), question: q.question, header: typeof q.header === 'string' ? q.header : '', options, multiSelect: q.multi_select === true }];
    });
    if (questions.length === 0)
        return undefined;
    const seconds = normalizeTimeoutSeconds(parsed.timeout);
    return { callId: callId ?? '', questions, ...(seconds !== undefined ? { timeoutMs: seconds * 1000 } : {}) };
}
function optionLetter(i) { return i < 26 ? String.fromCharCode(97 + i) : String(i + 1); }
export function renderQuestionCard(call) {
    const single = call.questions.length === 1;
    const lines = [!single
            ? '【❓ 提问】' + call.questions.length + ' 道题：回复『答:内容』整体回答（应用于全部题目）；或『跳过』放弃：'
            : single && call.questions[0].options.length === 0
                ? '【❓ 提问】本题没有候选项：回复「答:内容」自由作答，或『跳过』放弃：'
                : '【❓ 提问】回复编号或字母选择，多选用逗号，回复『跳过』放弃；自由回答用「答:内容」：'];
    call.questions.forEach((question, index) => {
        lines.push((index + 1) + '. ' + (question.header !== '' ? '[' + question.header + '] ' : '') + question.question);
        question.options.forEach((label, i) => { lines.push('   ' + optionLetter(i) + ') ' + label); });
        if (question.multiSelect)
            lines.push('   （可多选）');
    });
    return lines.join('\n');
}
const SKIP_WORDS = new Set(['跳过', 'skip']);
function optionLabel(token, options) {
    const index = /^\d+$/.test(token)
        ? Number(token) - 1
        : /^[A-Za-z]$/.test(token) ? token.toLowerCase().charCodeAt(0) - 97 : -1;
    return index >= 0 && index < options.length ? options[index] : undefined;
}
export function parseQuestionAnswer(text, questions) {
    const trimmed = text.trim();
    if (trimmed === '')
        return undefined;
    if (SKIP_WORDS.has(trimmed.toLowerCase()))
        return questions.map(question => ({ id: question.id, selected: [] }));
    const customMatch = /^(?:答|answer)\s*[:：]\s*([\s\S]+)$/i.exec(trimmed);
    if (customMatch !== null) {
        const custom = customMatch[1].trim();
        return custom === '' ? undefined : questions.map(question => ({ id: question.id, selected: [], custom }));
    }
    if (questions.length !== 1 || questions[0].options.length === 0)
        return undefined;
    const question = questions[0];
    if (!/^[\dA-Za-z]+(?:[,，、\s]+[\dA-Za-z]+)*$/.test(trimmed))
        return undefined;
    const selected = [];
    for (const token of trimmed.split(/[,，、\s]+/)) {
        const label = optionLabel(token, question.options);
        if (label === undefined)
            return undefined;
        if (!selected.includes(label))
            selected.push(label);
    }
    return [{ id: question.id, selected }];
}
export function renderPlanCard(rawArguments) {
    if (typeof rawArguments !== 'string' || rawArguments === '')
        return undefined;
    try {
        const parsed = JSON.parse(rawArguments);
        if (typeof parsed.plan !== 'string' || parsed.plan.trim() === '')
            return undefined;
        return '【📋 计划书】请在 Web 端确认这份计划：\n' + parsed.plan.trim();
    }
    catch {
        return undefined;
    }
}
export function relayHostCards(ctx, chatId, content) {
    for (const block of content) {
        if (typeof block !== 'object' || block === null)
            continue;
        const call = block;
        if (call.type !== 'tool-call')
            continue;
        if (call.name === 'exit_plan_mode') {
            const text = renderPlanCard(call.arguments);
            if (text === undefined) {
                ctx.log('debug', 'plan card parse failed');
                continue;
            }
            void ctx.sendText(chatId, text).catch(error => { ctx.log('warn', 'plan card relay failed: ' + describeError(error)); });
            continue;
        }
        if (call.name !== 'ask_user_question' || ctx.questionRelayEnabled === false)
            continue;
        const parsed = parseQuestionCall(call.arguments, typeof call.id === 'string' ? call.id : undefined);
        if (parsed === undefined) {
            ctx.log('debug', 'question card parse failed');
            continue;
        }
        ctx.log('info', '问题卡片：登记 ' + chatId + ' callId=' + (parsed.callId === '' ? '(空)' : parsed.callId) + ' 问题数=' + parsed.questions.length);
        try {
            ctx.onQuestionCall?.(chatId, parsed);
        }
        catch (error) {
            ctx.log('debug', 'question state update failed: ' + describeError(error));
        }
    }
}
