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
    canRelay?(chatId: ChatId): boolean;
    timeoutMs?: number;
    log?: SessionLog;
}
export interface ApprovalRelay {
    onApprovalRequest(request: unknown, next: () => Promise<unknown>): Promise<unknown>;
    interceptApprovalAnswer(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
}
export declare function createApprovalRelay(deps: ApprovalRelayDeps): ApprovalRelay;
export declare function installApprovalScopeHook(agentCtx: Context, relay: ApprovalRelay): () => void;
