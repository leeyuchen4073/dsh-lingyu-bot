import type { ChatId } from '../../chat/index.js';
import type { ToolDeps } from '../tools.js';
export interface VisibleTarget {
    chatId: ChatId;
    sessionId: string;
    active: boolean;
    lastNickname?: string;
}
export declare function visibleTargets(deps: ToolDeps): VisibleTarget[];
export declare function listTargetSessions(deps: ToolDeps, sessionId: string | undefined): Promise<{
    mode: "list";
    sessions: {
        sessionId: string;
        chatKind?: "private" | "group";
        chatId?: string;
        workspace?: string;
        lastNickname?: string;
        idle?: boolean;
    }[];
}>;
export declare function formatTargetList(result: {
    sessions?: unknown;
} | null | undefined): string;
