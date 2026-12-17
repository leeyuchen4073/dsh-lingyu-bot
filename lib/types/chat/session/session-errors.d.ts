import type { ChatId } from '../types.js';
export type ChatSessionErrorCode = 'occupied' | 'busy' | 'missing' | 'resume-failed' | 'create-failed' | 'stopped';
export declare class ChatSessionError extends Error {
    readonly code: ChatSessionErrorCode;
    readonly chatId: ChatId;
    readonly sessionId?: string | undefined;
    constructor(code: ChatSessionErrorCode, chatId: ChatId, sessionId?: string | undefined, cause?: unknown);
}
export declare function isWriteLockError(error: unknown): boolean;
/** 会话不存在/从未落盘；日志仍在磁盘但读取失败不算。 */
export declare function isSessionMissingError(error: unknown): boolean;
