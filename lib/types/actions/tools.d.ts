/**
 * QQ 会话 agent scope 的 15 个 qq_* 工具（不挂插件 root，Web 会话不可见）；execute 门控：未绑定/失效 session 全拒、管理员全放、成员按档位白名单（none 12 个，all 除 qq_inject）、scope 绑定 owner chatId 防跨会话复用。
 * 成员 none 档 napcat 仅 delete_msg（撤回自己消息）与 get_forward_msg（合并转发自查）；send_forward 不在 none 白名单里。本地媒体根 = mediaDir + 会话工作区 + 自定义素材目录；qq_send_image 外链由插件下载后再发（SSRF/内网过滤走 MediaStore）。
 */
import type { Context } from '@deepseek-ai/cordis';
import type { ChatHistory, ChatId, ChatRegistry, OutboundBlock, SessionLog } from '../chat/index.js';
import type { MessageEvent } from '../onebot/types.js';
import type { NapcatRules } from './napcat-guard.js';
import type { ActionMedia, ActionsConfig, OneBotApi } from './ports.js';
export { MEMBER_ALLOWED_NAPCAT_ACTIONS, MEMBER_ALLOWED_TOOLS } from './tools/gating.js';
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
export declare function registerTools(agentCtx: Context, deps: ToolDeps, ownerChatId?: ChatId): () => void;
