import type { Session, SessionEvent } from '@deepseek-ai/dsh-session';
/** 回合层 trace 事件（bridge 映射到 host trace；缺省不接，仅日志）。 */
export interface TurnTraceEvent {
    stage: 'turn' | 'agent' | 'notice' | 'queue' | 'interaction';
    ok?: boolean;
    reason?: string;
    data?: Record<string, unknown>;
}
/** bridge 把宿主 session/event 包装成窄接口（测试可 mock）。 */
export interface TurnSessionEvents {
    on(type: 'session/event', handler: (session: Session, event: SessionEvent) => void): () => void;
}
