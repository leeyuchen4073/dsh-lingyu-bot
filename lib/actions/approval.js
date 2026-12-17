import { resolveNoticeText } from '../chat/index.js';
export const APPROVAL_ALLOWED_ONCE = 'allowed-once';
export const APPROVAL_REJECTED = 'rejected';
export const APPROVAL_CANCELLED = 'cancelled';
export const APPROVAL_WAIT_MS = 180_000;
const ALLOW_WORDS = ['允许', '允许一次', '批准', '同意', '放行', 'yes', 'allow'];
const REJECT_WORDS = ['拒绝', '拒绝执行', '不行', '不许', '不要', '否', '取消', 'no', 'reject'];
/** 决定词只认整条；闲聊/长句一律不认（不误吃普通消息）。 */
export function parseApprovalAnswer(text) {
    const trimmed = text.trim().replace(/[。！!，,.\s]+$/u, '');
    if (trimmed === '')
        return undefined;
    const lower = trimmed.toLowerCase();
    if (ALLOW_WORDS.includes(lower))
        return APPROVAL_ALLOWED_ONCE;
    if (REJECT_WORDS.includes(lower))
        return APPROVAL_REJECTED;
    return undefined;
}
function humanizeReason(raw) {
    const matched = /^escalate sandbox to ([a-z0-9-]+)\s*[:：]\s*([\s\S]*)$/i.exec(raw);
    if (matched === null)
        return raw;
    const rest = matched[2].trim();
    return '把沙箱提升到 ' + matched[1] + (rest === '' ? '' : '：' + rest);
}
/** displayReason 兼容 string 与宿主 locale 映射对象（zh / en / 首个非空字符串）。 */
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
    for (const text of Object.values(record))
        if (typeof text === 'string' && text.trim() !== '')
            return text.trim();
    return '';
}
function reasonOf(request) {
    const display = displayText(request.displayReason);
    if (display !== '')
        return display;
    const raw = typeof request.reason === 'string' ? request.reason.trim() : '';
    return raw === '' ? undefined : humanizeReason(raw);
}
export function renderApprovalCard(request, waitSeconds) {
    const toolName = typeof request.toolName === 'string' && request.toolName !== '' ? request.toolName : '未知工具';
    const reason = reasonOf(request);
    const lines = ['【🔐 需要批准】', '工具：' + toolName];
    if (reason !== undefined)
        lines.push('原因：' + reason);
    lines.push('回复「允许 / 批准 / 同意 / 放行」放行这一次；回复「拒绝 / 取消 / 不行」拦下这一次。' + waitSeconds + ' 秒内不答复按拒绝处理。');
    return lines.join('\n');
}
export function approvalReceipt(outcome) {
    if (outcome === APPROVAL_ALLOWED_ONCE)
        return '✅ 已放行，这次执行照常进行。';
    if (outcome === APPROVAL_REJECTED)
        return '⛔ 已拒绝，这次不执行。';
    return '已取消（请求被撤销或超时）。';
}
export function createApprovalRelay(deps) {
    const log = deps.log ?? (() => undefined);
    const isEnabled = () => deps.enabled !== false;
    const relayAllowed = (chatId) => deps.canRelay === undefined || deps.canRelay(chatId);
    const waitMs = deps.timeoutMs ?? APPROVAL_WAIT_MS;
    const seen = new WeakSet();
    const openFor = (chatId) => deps.interactions.forChat(chatId, 'approval').filter(record => record.status === 'pending' || record.status === 'waiting');
    const describe = (error) => (error instanceof Error ? error.message : String(error));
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
                log('warn', '审批登记失败 (' + chatId + '): ' + describe(error));
                return next();
            }
            try {
                await deps.outbound.sendText(chatId, renderApprovalCard(request, waitSeconds), { bubbles: false });
            }
            catch (error) {
                deps.interactions.cancel(record.id, 'card-send-failed');
                log('warn', '审批卡片发送失败 (' + chatId + '): ' + describe(error));
                return next();
            }
            const outcome = await deps.interactions.wait(record.id, request.signal === undefined ? {} : { signal: request.signal });
            let decision = APPROVAL_REJECTED;
            if (outcome.status === 'resolved') {
                decision = outcome.result === APPROVAL_ALLOWED_ONCE ? APPROVAL_ALLOWED_ONCE : outcome.result === APPROVAL_CANCELLED ? APPROVAL_CANCELLED : APPROVAL_REJECTED;
            }
            else if (outcome.status === 'cancelled')
                decision = APPROVAL_CANCELLED;
            log('info', '审批：结算 (' + chatId + '，' + decision + ')');
            if (decision !== APPROVAL_CANCELLED) {
                const receipt = resolveNoticeText(deps.approvalAccepted, approvalReceipt(decision));
                if (receipt !== null) {
                    try {
                        await deps.outbound.sendText(chatId, receipt, { bubbles: false });
                    }
                    catch (error) {
                        log('debug', '审批回执发送失败: ' + describe(error));
                    }
                }
            }
            return decision;
        },
        async interceptApprovalAnswer(chatId, text, sender) {
            if (sender.role !== 'admin' || !relayAllowed(chatId))
                return false;
            const open = openFor(chatId);
            const record = open[open.length - 1];
            if (record === undefined)
                return false;
            const outcome = parseApprovalAnswer(text);
            if (outcome === undefined)
                return false;
            if (!deps.interactions.resolve(record.id, outcome))
                return false;
            log('info', '审批：QQ 回复已交付 (' + chatId + '，' + outcome + ')');
            return true;
        },
    };
}
export function installApprovalScopeHook(agentCtx, relay) {
    const hooks = agentCtx;
    const off = hooks.on('approval/request', (request, next) => relay.onApprovalRequest(request, next), { prepend: true });
    return () => {
        try {
            off();
        }
        catch { /* 已退订/scope 已释放 */ }
    };
}
