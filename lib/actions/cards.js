import { describeError } from '../chat/index.js';
export const QUESTION_TIMEOUT_SECONDS = 120;
export const QUESTION_TIMEOUT_MAX_SECONDS = 2_147_483;
export const CARD_TIMEOUT_NOTICE = '⏳ 已超时，请在 Web 端处理';
/** 工具参数和 tool-call 预登记共用同一套题目校验；非法时抛说明。 */
export function parseAskQuestions(raw) {
    if (!Array.isArray(raw) || raw.length === 0)
        throw new Error('questions 不能为空');
    const ids = new Set();
    const questions = [];
    for (const entry of raw) {
        if (typeof entry !== 'object' || entry === null)
            throw new Error('每道题必须是对象');
        const q = entry;
        if (typeof q.id !== 'string' || q.id === '')
            throw new Error('每个问题必须有非空 id');
        if (ids.has(q.id))
            throw new Error('问题 id ' + JSON.stringify(q.id) + ' 不能重复');
        ids.add(q.id);
        if (typeof q.question !== 'string' || q.question.trim() === '')
            throw new Error('每个问题必须有 question 文本');
        if (q.options !== undefined && !Array.isArray(q.options))
            throw new Error(q.id + ' 的 options 必须是数组');
        const options = [];
        for (const option of Array.isArray(q.options) ? q.options : []) {
            if (typeof option !== 'object' || option === null || typeof option.label !== 'string') {
                throw new Error(q.id + ' 的每个选项必须有 label 文本');
            }
            const item = option;
            options.push({ label: item.label, ...(typeof item.description === 'string' ? { description: item.description } : {}) });
        }
        questions.push({
            id: q.id, question: q.question,
            ...(typeof q.header === 'string' ? { header: q.header } : {}),
            ...(q.options !== undefined ? { options } : {}),
            ...(q.multi_select === true ? { multi_select: true } : {}),
        });
    }
    return questions;
}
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
    let inputs;
    try {
        inputs = parseAskQuestions(parsed.questions);
    }
    catch {
        return undefined;
    }
    let timeoutMs;
    if (parsed.timeout !== undefined && parsed.timeout !== null) {
        const seconds = normalizeTimeoutSeconds(parsed.timeout);
        if (seconds === undefined)
            return undefined;
        timeoutMs = seconds * 1000;
    }
    const questions = inputs.map(q => ({
        id: q.id, question: q.question, header: q.header ?? '',
        options: (q.options ?? []).map(option => option.label), multiSelect: q.multi_select === true,
    }));
    return { callId: callId ?? '', questions, ...(timeoutMs !== undefined ? { timeoutMs } : {}) };
}
function optionLetter(i) { return i < 26 ? String.fromCharCode(97 + i) : String(i + 1); }
function renderPlanReviewCard(question) {
    const lines = ['【📋 计划书】', question.detail.trim(), ''];
    question.options.forEach((label, i) => {
        lines.push(optionLetter(i) + ') ' + (label === question.approve ? '同意并退出计划模式' : '继续规划'));
    });
    lines.push('', '回复编号或字母选择；或「答:意见」反馈。');
    return lines.join('\n');
}
export function renderQuestionCard(call) {
    if (call.questions.length === 1 && call.questions[0].detail !== undefined && call.questions[0].approve !== undefined) {
        return renderPlanReviewCard(call.questions[0]);
    }
    const lines = [];
    call.questions.forEach((question, index) => {
        lines.push((index + 1) + '. ' + (question.header !== '' ? '[' + question.header + '] ' : '') + question.question);
        if (question.options.length > 0)
            lines.push('');
        question.options.forEach((label, i) => { lines.push('   ' + optionLetter(i) + ') ' + label); });
        if (question.multiSelect)
            lines.push('   （可多选）');
    });
    const single = call.questions.length === 1;
    lines.push('');
    if (!single)
        lines.push('💭 回「答:内容」整体回答全部题目');
    else if (call.questions[0].options.length > 0)
        lines.push('💭 回复编号或字母选择，多选逗号分隔');
    if (single)
        lines.push('📝️ 自由回答「答:内容」');
    lines.push('🚫 跳过不回答');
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
export function relayHostCards(ctx, chatId, content) {
    for (const block of content) {
        if (typeof block !== 'object' || block === null)
            continue;
        const call = block;
        if (call.type !== 'tool-call')
            continue;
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
