import type { Context } from '@deepseek-ai/cordis';
import type { ChatHistory, ChatRegistry, OutboundBlock, SessionLog } from '../chat/index.js';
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
    injectAgent?: (event: MessageEvent) => Promise<void>;
    history?: ChatHistory;
    wait?(ms: number): Promise<void>;
    now?(): number;
    napcat?: NapcatRules;
}
export declare const MEMBER_ALLOWED_TOOLS: ReadonlySet<string>;
export declare const MEMBER_ALLOWED_NAPCAT_ACTIONS: ReadonlySet<string>;
export declare function registerTools(agentCtx: Context, deps: ToolDeps): () => void;
