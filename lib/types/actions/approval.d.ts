/**
 * 审批 QQ 中继：approval/request waterfall（prepend 优先于 Web 转发者）→ 推审批卡 → 等「允许/拒绝」→ 回传 outcome。
 * 等待状态放 TurnRunner.interactions（kind=approval）；关开关/断线/非 QQ 会话一律 next() 让给宿主面板。
 */
import type { Context } from '@deepseek-ai/cordis';
import type { ChatId, InteractionStoreLike, NoticeSetting, OutboundBlock, SessionLog, UserRole } from '../chat/index.js';
export declare const APPROVAL_ALLOWED_ONCE = "allowed-once";
export declare const APPROVAL_REJECTED = "rejected";
export declare const APPROVAL_CANCELLED = "cancelled";
export type ApprovalOutcome = typeof APPROVAL_ALLOWED_ONCE | typeof APPROVAL_REJECTED | typeof APPROVAL_CANCELLED;
export declare const APPROVAL_WAIT_MS = 180000;
export interface ApprovalRequestLike {
    agent?: unknown;
    toolName?: unknown;
    callId?: unknown;
    reason?: unknown;
    displayReason?: unknown;
    signal?: AbortSignal;
}
/** 决定词只认整条；闲聊/长句一律不认（不误吃普通消息）。 */
export declare function parseApprovalAnswer(text: string): ApprovalOutcome | undefined;
export declare function renderApprovalCard(request: ApprovalRequestLike, waitSeconds: number): string;
export declare function approvalReceipt(outcome: ApprovalOutcome): string;
export interface ApprovalRelayDeps {
    interactions: InteractionStoreLike;
    outbound: Pick<OutboundBlock, 'sendText'>;
    locateChat(agent: unknown): ChatId | undefined;
    connected?(): boolean;
    approvalAccepted?: NoticeSetting;
    enabled?: boolean;
    /** 仅这些 chat 才在 QQ 发卡/等答复（缺省全部允许）；其它 chat 回落宿主 Web。 */
    canRelay?(chatId: ChatId): boolean;
    timeoutMs?: number;
    log?: SessionLog;
}
export interface ApprovalRelay {
    /** 宿主 approval/request waterfall：QQ 能答就返回 outcome，否则 next() 交回宿主。 */
    onApprovalRequest(request: unknown, next: () => Promise<unknown>): Promise<unknown>;
    /** 入站 plain 消息：是决定词且该 chat 有等待中的审批就 resolve 并返回 true。 */
    interceptApprovalAnswer(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
}
export declare function createApprovalRelay(deps: ApprovalRelayDeps): ApprovalRelay;
export declare function installApprovalScopeHook(agentCtx: Context, relay: ApprovalRelay): () => void;
