import type { ChatTarget } from '../../onebot/types.js';
import type { ChatAdmission, ChatPolicyConfig, ChatToolAccess, DmPolicy, GroupPolicy, MemberToolTier, UserRole } from '../types.js';
export declare function describeError(error: unknown): string;
/** `private:10001` → `onebot-private-10001`；非字母数字/连字符压成 `-`，session 目录名保持文件系统安全。 */
export declare function sessionIdForChat(chatId: ChatTarget | string): string;
/** 由插件派生的 session id 反推 chat（热重载对账/映射丢失时认领活 agent）；不是派生 id 返回 undefined。 */
export declare function chatTargetOfSessionId(sessionId: string): ChatTarget | undefined;
export declare function classifyUserRole(userId: string, adminUsers: readonly string[]): UserRole;
/** 私聊放行：open = allowAllUsers 或管理员；allowlist = allowFrom ∪ 管理员。 */
export declare function dmAllowed(userId: string, config: ChatPolicyConfig): boolean;
/** 群聊放行：管理员绕过白名单；allowAllGroups 全放；allowlist 只看 groupAllowFrom；open 全放。 */
export declare function groupAllowed(groupId: string, config: ChatPolicyConfig, senderId?: string): boolean;
export declare class ChatPolicy {
    config: ChatPolicyConfig;
    private admins;
    constructor(config: ChatPolicyConfig);
    /** 设置热应用：换新策略配置并重建管理员集合。 */
    refresh(config: ChatPolicyConfig): void;
    roleOf(userId: string): UserRole;
    isAdmin(userId: string): boolean;
    /** 入站准入唯一入口：target 合法性 + 策略 + 档位（拒绝也带 role 方便 trace）。 */
    admit(target: ChatTarget, userId: string): ChatAdmission;
    /** 宿主/网页回合没有入站发送者：私聊目标在管理员名单里按管理员，群聊一律成员（fail-closed）。 */
    defaultTurnRole(target: ChatTarget): UserRole;
    wakeNamesFor(role: UserRole): readonly string[];
    /** 群聊非管理员且开了 restrictedMemberPrefix：消息带受限标记。 */
    isRestricted(target: ChatTarget, role: UserRole): boolean;
    /** 自动插话资格：autoSteerPolicy=all 或管理员；/steer 命令仍只认管理员，由命令层另判。 */
    autoSteerAllowed(role: UserRole): boolean;
    /** memberTools 两档：none = 成员档只给基础工具；all = 全员全部工具；管理员始终全放开。 */
    toolAccess(role: UserRole): ChatToolAccess;
}
export declare function createChatPolicy(config: ChatPolicyConfig): ChatPolicy;
export type { DmPolicy, GroupPolicy, MemberToolTier };
