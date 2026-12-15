/**
 * 会话身份与权限纯判定：chat target 编码、session id 派生、管理员/成员、私聊/群聊策略、唤醒词分档、
 * 受限成员标记、memberTools 档位与自动插话资格。入站与 actions 共用同一个 ChatPolicy 实例，不各拼配置。
 */
import { parseTarget } from '../../onebot/types.js';
export function describeError(error) {
    if (error instanceof Error)
        return error.message !== '' ? error.message : error.name;
    return String(error);
}
/** `private:10001` → `onebot-private-10001`；非字母数字/连字符压成 `-`，session 目录名保持文件系统安全。 */
export function sessionIdForChat(chatId) {
    return 'onebot-' + String(chatId).replace(/[^A-Za-z0-9-]/g, '-');
}
const SESSION_ID_RE = /^onebot-(private|group)-(\d+)(?:-[A-Za-z0-9]+)*$/;
/** 由插件派生的 session id 反推 chat（热重载对账/映射丢失时认领活 agent）；不是派生 id 返回 undefined。 */
export function chatTargetOfSessionId(sessionId) {
    const matched = SESSION_ID_RE.exec(String(sessionId));
    return matched === null ? undefined : (matched[1] + ':' + matched[2]);
}
function toIds(list) {
    return Array.isArray(list) ? list.filter(value => value !== undefined && value !== null).map(String) : [];
}
export function classifyUserRole(userId, adminUsers) { return toIds(adminUsers).includes(String(userId)) ? 'admin' : 'member'; }
/** 私聊放行：open = allowAllUsers 或管理员；allowlist = allowFrom ∪ 管理员。 */
export function dmAllowed(userId, config) {
    const id = String(userId);
    if (toIds(config.adminUsers).includes(id))
        return true;
    return config.dmPolicy === 'allowlist' ? toIds(config.allowFrom).includes(id) : config.allowAllUsers === true;
}
/** 群聊放行：管理员绕过白名单；allowAllGroups 全放；allowlist 只看 groupAllowFrom；open 全放。 */
export function groupAllowed(groupId, config, senderId) {
    if (senderId !== undefined && toIds(config.adminUsers).includes(String(senderId)))
        return true;
    if (config.allowAllGroups === true)
        return true;
    if (config.groupPolicy === 'allowlist')
        return toIds(config.groupAllowFrom).includes(String(groupId));
    return true;
}
export class ChatPolicy {
    config;
    admins;
    constructor(config) {
        this.config = config;
        this.admins = new Set(toIds(config.adminUsers));
    }
    /** 设置热应用：换新策略配置并重建管理员集合。 */
    refresh(config) {
        this.config = config;
        this.admins = new Set(toIds(config.adminUsers));
    }
    roleOf(userId) { return this.admins.has(String(userId)) ? 'admin' : 'member'; }
    isAdmin(userId) { return this.admins.has(String(userId)); }
    /** 入站准入唯一入口：target 合法性 + 策略 + 档位（拒绝也带 role 方便 trace）。 */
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
    /** 宿主/网页回合没有入站发送者：私聊目标在管理员名单里按管理员，群聊一律成员（fail-closed）。 */
    defaultTurnRole(target) {
        const parsed = parseTarget(String(target));
        return parsed !== undefined && parsed.kind === 'private' && this.admins.has(parsed.id) ? 'admin' : 'member';
    }
    wakeNamesFor(role) { return toIds(role === 'admin' ? this.config.wakeNamesAdmin : this.config.wakeNamesMember); }
    /** 群聊非管理员且开了 restrictedMemberPrefix：消息带受限标记。 */
    isRestricted(target, role) {
        const parsed = parseTarget(String(target));
        return parsed?.kind === 'group' && role !== 'admin' && this.config.restrictedMemberPrefix === true;
    }
    /** 自动插话资格：autoSteerPolicy=all 或管理员；/steer 命令仍只认管理员，由命令层另判。 */
    autoSteerAllowed(role) {
        return this.config.autoSteerPolicy === 'all' || role === 'admin';
    }
    /** memberTools 两档：none = 成员档只给基础工具；all = 全员全部工具；管理员始终全放开。 */
    toolAccess(role) {
        const admin = role === 'admin';
        const allTools = admin || this.config.memberTools === 'all';
        return { role, admin, allTools, memberTier: !admin && !allTools };
    }
}
export function createChatPolicy(config) { return new ChatPolicy(config); }
