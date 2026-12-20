import { normalizeActionName } from '../napcat-guard.js';
export function assertToolAllowed(toolName, access, bypassMember = false) {
    if (access.role === undefined)
        throw new Error('无法确认当前 QQ 会话（session 未绑定或已失效），' + toolName + ' 不可用');
    if (!bypassMember && !access.admin && !access.allowedTools.has(toolName))
        throw new Error('当前发言人为受限用户，' + toolName + ' 未在设置「受限用户工具开关」里开启');
}
export function assertNapcatAllowed(action, memberTier, allowed) {
    if (!memberTier)
        return;
    const list = allowed.map(normalizeActionName).filter(item => item !== '');
    const normalized = normalizeActionName(action);
    if (!list.includes(normalized)) {
        throw new Error('当前发言人为受限用户，qq_napcat_api 不放行动作 ' + action + '；可用动作：' + (list.length > 0 ? list.join(', ') : '（未配置）'));
    }
}
