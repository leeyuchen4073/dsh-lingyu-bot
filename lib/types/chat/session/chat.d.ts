/** 会话身份与权限判定。 */
export { describeError } from '../../shared/error.js';
import type { ChatTarget } from '../../onebot/types.js';
import type { ChatAdmission, ChatPolicyConfig, ChatToolAccess, MemberToolTier, UserRole } from '../types.js';
export declare function sessionIdForChat(chatId: ChatTarget | string): string;
export declare function chatTargetOfSessionId(sessionId: string): ChatTarget | undefined;
export declare function classifyUserRole(userId: string, adminUsers: readonly string[]): UserRole;
export declare function dmAllowed(userId: string, config: ChatPolicyConfig): boolean;
export declare function groupAllowed(groupId: string, config: ChatPolicyConfig, senderId?: string): boolean;
export declare class ChatPolicy {
    config: ChatPolicyConfig;
    private admins;
    constructor(config: ChatPolicyConfig);
    private rebuildAdmins;
    refresh(config: ChatPolicyConfig): void;
    roleOf(userId: string): UserRole;
    isAdmin(userId: string): boolean;
    admit(target: ChatTarget, userId: string): ChatAdmission;
    defaultTurnRole(target: ChatTarget): UserRole;
    wakeNamesFor(role: UserRole): readonly string[];
    isRestricted(target: ChatTarget, role: UserRole): boolean;
    autoSteerAllowed(role: UserRole): boolean;
    toolAccess(role: UserRole): ChatToolAccess;
}
export declare function createChatPolicy(config: ChatPolicyConfig): ChatPolicy;
export type { MemberToolTier };
