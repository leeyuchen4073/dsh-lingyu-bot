/** 会话身份与权限判定。 */
export { describeError } from '../../shared/error.js';
import { parseTarget } from '../../onebot/types.js';
export function sessionIdForChat(chatId) {
    return 'onebot-' + String(chatId).replace(/[^A-Za-z0-9-]/g, '-');
}
const SESSION_ID_RE = /^onebot-(private|group)-(\d+)(?:-[A-Za-z0-9]+)*$/;
export function chatTargetOfSessionId(sessionId) {
    const matched = SESSION_ID_RE.exec(String(sessionId));
    return matched === null ? undefined : (matched[1] + ':' + matched[2]);
}
const toIds = (list) => (Array.isArray(list) ? list.filter(value => value !== undefined && value !== null).map(String) : []);
const hasId = (list, id) => Array.isArray(list) && list.some(value => value !== undefined && value !== null && String(value) === id);
export function classifyUserRole(userId, adminUsers) { return hasId(adminUsers, String(userId)) ? 'admin' : 'member'; }
export function dmAllowed(userId, config) {
    const id = String(userId);
    if (hasId(config.adminUsers, id))
        return true;
    return config.allowAllUsers === true || hasId(config.allowFrom, id);
}
export function groupAllowed(groupId, config, senderId) {
    if (senderId !== undefined && hasId(config.adminUsers, String(senderId)))
        return true;
    return config.allowAllGroups === true || hasId(config.groupAllowFrom, String(groupId));
}
export class ChatPolicy {
    config;
    admins;
    constructor(config) { this.config = config; this.rebuildAdmins(); }
    rebuildAdmins() { this.admins = new Set(toIds(this.config.adminUsers)); }
    refresh(config) {
        this.config = config;
        this.rebuildAdmins();
    }
    roleOf(userId) { return this.admins.has(String(userId)) ? 'admin' : 'member'; }
    isAdmin(userId) { return this.admins.has(String(userId)); }
    admit(target, userId) {
        const parsed = parseTarget(String(target));
        const role = this.roleOf(userId);
        if (parsed === undefined)
            return { allowed: false, role, reason: 'invalid-target' };
        if (parsed.kind === 'private') {
            return dmAllowed(userId, this.config) ? { allowed: true, role } : { allowed: false, role, reason: 'dm-blocked' };
        }
        return groupAllowed(parsed.id, this.config, userId) ? { allowed: true, role } : { allowed: false, role, reason: 'group-blocked' };
    }
    defaultTurnRole(target) {
        const parsed = parseTarget(String(target));
        return parsed !== undefined && parsed.kind === 'private' && this.admins.has(parsed.id) ? 'admin' : 'member';
    }
    wakeNamesFor(role) { return toIds(role === 'admin' ? this.config.wakeNamesAdmin : this.config.wakeNamesMember); }
    isRestricted(target, role) {
        const parsed = parseTarget(String(target));
        return parsed?.kind === 'group' && role !== 'admin' && this.config.memberTools === 'none';
    }
    autoSteerAllowed(role) {
        return this.config.autoSteerPolicy === 'all' || role === 'admin';
    }
    toolAccess(role) {
        const admin = role === 'admin';
        const allTools = admin || this.config.memberTools === 'all';
        return { role, admin, allTools, memberTier: !admin && !allTools };
    }
}
export function createChatPolicy(config) { return new ChatPolicy(config); }
