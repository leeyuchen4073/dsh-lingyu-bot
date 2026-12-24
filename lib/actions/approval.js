import { describeError, resolveNoticeText } from '../chat/index.js';
import { APPROVAL_RECEIPT_TEXTS } from '../shared/notice-texts.js';
import { CARD_TIMEOUT_NOTICE } from './cards.js';
export const APPROVAL_ALLOWED_ONCE = 'allowed-once';
export const APPROVAL_REJECTED = 'rejected';
export const APPROVAL_CANCELLED = 'cancelled';
export const APPROVAL_WAIT_MS = 120_000;
const ALLOW_WORDS = ['允许', '允许一次', '批准', '同意', '放行', 'yes', 'allow'];
const REJECT_WORDS = ['拒绝', '拒绝执行', '不行', '不许', '不要', '否', '取消', 'no', 'reject'];
export function parseApprovalAnswer(text) {
    const answer = text.trim().replace(/[。！!，,.\s]+$/u, '').toLowerCase();
    if (ALLOW_WORDS.includes(answer))
        return APPROVAL_ALLOWED_ONCE;
    return REJECT_WORDS.includes(answer) ? APPROVAL_REJECTED : undefined;
}
function humanizeReason(raw) {
    const matched = /^escalate sandbox to ([a-z0-9-]+)\s*[:：]\s*([\s\S]*)$/i.exec(raw);
    if (matched === null)
        return raw;
    const rest = matched[2].trim();
    return '把沙箱提升到 ' + matched[1] + (rest === '' ? '' : '：' + rest);
}
function displayText(value) {
    if (typeof value === 'string')
        return value.trim();
    if (typeof value !== 'object' || value === null)
        return '';
    const record = value;
    for (const key of ['zh', 'zh-CN', 'en']) {
        const text = record[key];
        if (typeof text === 'string' && text.trim() !== '')
            return text.trim();
    }
    const first = Object.values(record).find((text) => typeof text === 'string' && text.trim() !== '');
    return first?.trim() ?? '';
}
function reasonOf(request) {
    const display = displayText(request.displayReason);
    const raw = typeof request.reason === 'string' ? request.reason.trim() : '';
    return display !== '' ? display : raw === '' ? undefined : humanizeReason(raw);
}
export function renderApprovalCard(request, waitSeconds) {
    const toolName = typeof request.toolName === 'string' && request.toolName !== '' ? request.toolName : '未知工具';
    const reason = reasonOf(request);
    const lines = ['【🔐 需要批准】', '工具：' + toolName];
    if (reason !== undefined)
        lines.push('原因：' + reason);
    lines.push('回复「允许/批准/同意/放行」放行；「拒绝/取消/不行」拦下；' + waitSeconds + ' 秒内不答复会转到 Web 确认。');
    return lines.join('\n');
}
export function approvalReceipt(outcome) {
    if (outcome === APPROVAL_ALLOWED_ONCE)
        return APPROVAL_RECEIPT_TEXTS.allowed;
    if (outcome === APPROVAL_REJECTED)
        return APPROVAL_RECEIPT_TEXTS.rejected;
    return APPROVAL_RECEIPT_TEXTS.cancelled;
}
export function createApprovalRelay(deps) {
    const log = deps.log ?? (() => undefined);
    const isEnabled = () => deps.enabled !== false;
    const relayAllowed = (chatId) => deps.canRelay === undefined || deps.canRelay(chatId);
    const waitMs = deps.timeoutMs ?? APPROVAL_WAIT_MS;
    const seen = new WeakSet();
    const openFor = (chatId) => deps.interactions.forChat(chatId, 'approval').filter(record => record.status === 'pending' || record.status === 'waiting');
    return {
        async onApprovalRequest(raw, next) {
            if (!isEnabled() || raw === null || typeof raw !== 'object')
                return next();
            const request = raw;
            if (seen.has(request))
                return next();
            seen.add(request);
            const chatId = deps.locateChat(request.agent);
            if (chatId === undefined || !relayAllowed(chatId))
                return next();
            if (deps.connected !== undefined && !deps.connected())
                return next();
            if (request.signal?.aborted === true)
                return APPROVAL_CANCELLED;
            if (openFor(chatId).length > 0) {
                log('info', '审批：该会话已有一条在等，交给其他应答者 (' + chatId + ')');
                return next();
            }
            const waitSeconds = Math.round(waitMs / 1000);
            let record;
            try {
                record = deps.interactions.create({
                    kind: 'approval', chatId,
                    ...(typeof request.callId === 'string' && request.callId !== '' ? { callId: request.callId } : {}),
                    payload: { toolName: typeof request.toolName === 'string' ? request.toolName : '', reason: reasonOf(request) ?? '' },
                    timeoutMs: waitMs,
                });
            }
            catch (error) {
                log('warn', '审批登记失败 (' + chatId + '): ' + describeError(error));
                return next();
            }
            try {
                await deps.outbound.sendText(chatId, renderApprovalCard(request, waitSeconds), { bubbles: false });
            }
            catch (error) {
                deps.interactions.cancel(record.id, 'card-send-failed');
                log('warn', '审批卡片发送失败 (' + chatId + '): ' + describeError(error));
                return next();
            }
            const outcome = await deps.interactions.wait(record.id, request.signal === undefined ? {} : { signal: request.signal });
            if (outcome.status === 'timeout') {
                log('info', '审批：QQ 超时，转 Web (' + chatId + ')');
                try {
                    await deps.outbound.sendText(chatId, CARD_TIMEOUT_NOTICE, { bubbles: false });
                }
                catch (error) {
                    log('debug', '审批超时提示发送失败: ' + describeError(error));
                }
                return next();
            }
            const decision = outcome.status === 'cancelled'
                ? APPROVAL_CANCELLED
                : outcome.status === 'resolved' && outcome.result === APPROVAL_ALLOWED_ONCE
                    ? APPROVAL_ALLOWED_ONCE
                    : outcome.status === 'resolved' && outcome.result === APPROVAL_CANCELLED ? APPROVAL_CANCELLED : APPROVAL_REJECTED;
            log('info', '审批：结算 (' + chatId + '，' + decision + ')');
            if (decision !== APPROVAL_CANCELLED) {
                const receipt = resolveNoticeText(deps.approvalAccepted, approvalReceipt(decision));
                if (receipt !== null) {
                    try {
                        await deps.outbound.sendText(chatId, receipt, { bubbles: false });
                    }
                    catch (error) {
                        log('debug', '审批回执发送失败: ' + describeError(error));
                    }
                }
            }
            return decision;
        },
        async interceptApprovalAnswer(chatId, text, sender) {
            if (sender.role !== 'admin' || !relayAllowed(chatId))
                return false;
            const record = openFor(chatId).at(-1);
            if (record === undefined)
                return false;
            const outcome = parseApprovalAnswer(text);
            if (outcome === undefined || !deps.interactions.resolve(record.id, outcome))
                return false;
            log('info', '审批：QQ 回复已交付 (' + chatId + '，' + outcome + ')');
            return true;
        },
    };
}
export function installApprovalScopeHook(agentCtx, relay, log) {
    const hooks = agentCtx;
    const off = hooks.on('approval/request', async (request, next) => {
        let delegated = false;
        const pass = () => { delegated = true; return next(); };
        try {
            return await relay.onApprovalRequest(request, pass);
        }
        catch (error) {
            if (delegated)
                throw error;
            log?.('warn', '审批转发失败，交回 Web: ' + describeError(error));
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
