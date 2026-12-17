import { describeError } from './chat.js';
export class ChatSessionError extends Error {
    code;
    chatId;
    sessionId;
    constructor(code, chatId, sessionId, cause) {
        super('chat session ' + code + ' for ' + chatId + (sessionId !== undefined && sessionId !== '' ? ' @ ' + sessionId : '') + (cause !== undefined ? ': ' + describeError(cause) : ''), { cause });
        this.code = code;
        this.chatId = chatId;
        this.sessionId = sessionId;
        this.name = 'ChatSessionError';
    }
}
/** 类名 + name + message 一起认（宿主可能只改文案或类名）。 */
function errorSignature(error) {
    if (!(error instanceof Error))
        return String(error ?? '');
    return [error.name, error.constructor?.name ?? '', error.message].filter(part => part !== '').join(' ');
}
export function isWriteLockError(error) {
    return /already owned by an active write handle|SessionAlreadyOwned|WriteHandleOwned/i.test(errorSignature(error));
}
/** 会话不存在/从未落盘；日志仍在磁盘但读取失败不算。 */
export function isSessionMissingError(error) {
    return /not persisted|session not found|no such session|ENOENT|does not exist|failed to open|SessionNotFound|SessionMissing/i.test(errorSignature(error));
}
