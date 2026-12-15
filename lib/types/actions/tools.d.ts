/**
 * QQ 会话 agent scope 的 11 个 qq_* 工具（不挂插件 root，Web 会话不可见）。
 * 成员门控在 execute 时按当前回合档位判：管理员/无 QQ 绑定全放；none 档只放 9 个白名单且 napcat 仅 delete_msg（撤回自己消息）与 get_forward_msg（合并转发自查）；
 * all 档全放；send_forward 不在 none 白名单里。本地媒体根 = mediaDir + 会话工作区；qq_send_image 外链由插件下载后再发（SSRF/内网过滤走 MediaStore）。
 */
import type { Context } from '@deepseek-ai/cordis';
import type { ChatRegistry, OutboundBlock, SessionLog } from '../chat/index.js';
import type { NapcatRules } from './napcat-guard.js';
import type { ActionMedia, ActionsConfig, OneBotApi } from './ports.js';
export interface ToolDeps {
    config: ActionsConfig;
    registry: ChatRegistry;
    outbound: OutboundBlock;
    connection: OneBotApi;
    media: Pick<ActionMedia, 'dir' | 'downloadUrl'>;
    log: SessionLog;
    wait?(ms: number): Promise<void>;
    napcat?: NapcatRules;
}
export declare const MEMBER_ALLOWED_TOOLS: ReadonlySet<string>;
export declare const MEMBER_ALLOWED_NAPCAT_ACTIONS: ReadonlySet<string>;
export declare function registerTools(agentCtx: Context, deps: ToolDeps): () => void;
