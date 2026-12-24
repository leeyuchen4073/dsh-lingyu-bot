/**
 * QQ 会话 agent scope 的 qq_* 工具；execute 门控：未绑定/失效 session 全拒、管理员全放、受限用户按开关放行，scope 绑定 owner chatId 防跨会话复用。
 */
import type { Context } from '@deepseek-ai/cordis';
import type { ChatHistory, ChatId, ChatRegistry, OutboundBlock, ReplyMidLedger, SessionLog } from '../chat/index.js';
import type { HostPorts } from './commands.js';
import type { MessageEvent } from '../onebot/types.js';
import type { NapcatRules } from './napcat-guard.js';
import type { ActionMedia, ActionsConfig, OneBotApi } from './ports.js';
export interface ToolDeps {
    config: ActionsConfig;
    registry: ChatRegistry;
    outbound: OutboundBlock;
    connection: OneBotApi;
    media: Pick<ActionMedia, 'dir' | 'downloadUrl'>;
    log: SessionLog;
    injectAgent?: (event: MessageEvent, trusted?: boolean) => Promise<void>;
    sessionInject?: (requesterChatId: ChatId, sessionId: string, text: string, nickname: string, userId: string, trusted?: boolean, sourceSessionId?: string) => Promise<void>;
    history?: ChatHistory;
    replyMids?: ReplyMidLedger;
    wait?(ms: number): Promise<void>;
    now?(): number;
    napcat?: NapcatRules;
    onSilentChanged?(chatId: ChatId): void;
    host?: Pick<HostPorts, 'commands'>;
}
export declare function registerTools(agentCtx: Context, deps: ToolDeps, ownerChatId?: ChatId, only?: readonly string[]): () => void;
