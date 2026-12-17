import type { ChatId, SessionLog } from '../types.js';
export interface SessionLeaseOptions {
    now(): number;
    log: SessionLog;
    occupiedNoticeIntervalMs: number;
    onOccupied?(chatId: ChatId, sessionId: string): void | Promise<void>;
}
export declare class SessionLease {
    private readonly options;
    private readonly locks;
    private readonly waiters;
    private readonly occupiedAt;
    constructor(options: SessionLeaseOptions);
    /** 同 chat 串行，其它 chat 不受影响。 */
    enqueue<T>(chatId: ChatId, run: () => Promise<T>): Promise<T>;
    wake(sessionId: string): void;
    wakeAll(): void;
    /** 等 agent/created 或超时（按 sessionId 唤醒）。 */
    waitForAgentEvent(sessionId: string, ms: number): Promise<void>;
    reportOccupied(chatId: ChatId, sessionId: string): void;
}
