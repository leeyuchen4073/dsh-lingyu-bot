import { defineTool } from '@deepseek-ai/dsh-tools';
import { toolEnabledOf } from '../config.js';
import { assertToolAllowed } from './tools/gating.js';
import { registerHistoryTools } from './tools/history.js';
import { registerHostCommandTools } from './tools/qq_cmd.js';
import { registerInjectTools } from './tools/qq_inject.js';
import { registerPokeTools } from './tools/qq_poke.js';
import { registerReactTools } from './tools/qq_react.js';
import { registerRecallTools } from './tools/qq_recall.js';
import { registerNapcatTools } from './tools/qq_napcat_api.js';
import { registerSendTools } from './tools/send.js';
import { registerStickerTools } from './tools/qq_sticker.js';
import { registerSilentTools } from './tools/qq_silent.js';
import { sessionIdOf } from './tools/shared.js';
export function registerTools(agentCtx, deps, ownerChatId, only) {
    const disposers = [];
    const register = (tool) => {
        const execute = tool.execute;
        const toolName = tool.name;
        if ((only !== undefined && !only.includes(toolName)) || !toolEnabledOf(deps.config, toolName))
            return;
        const gated = {
            ...tool,
            execute: async (args, exec) => {
                if (!toolEnabledOf(deps.config, toolName))
                    throw new Error(toolName + ' 已在设置「工具开关」中关闭');
                const sessionId = sessionIdOf(exec);
                assertToolAllowed(toolName, deps.registry.toolAccessForSession(sessionId), only !== undefined);
                if (ownerChatId !== undefined && deps.registry.sessionAccess(sessionId)?.chatId !== ownerChatId) {
                    throw new Error('工具作用域与会话不匹配：该工具绑定在 ' + ownerChatId + '，当前执行会话不可用');
                }
                return execute(args, exec);
            },
        };
        disposers.push(agentCtx.tools.register(gated));
    };
    registerSendTools(register, deps, defineTool);
    registerStickerTools(register, deps, defineTool);
    registerNapcatTools(register, deps, defineTool);
    registerInjectTools(register, deps, defineTool);
    registerHostCommandTools(register, deps, defineTool);
    registerRecallTools(register, deps, defineTool);
    registerPokeTools(register, deps, defineTool);
    registerReactTools(register, deps, defineTool);
    registerHistoryTools(register, deps, defineTool);
    registerSilentTools(register, deps, defineTool);
    return () => {
        for (const dispose of disposers.splice(0)) {
            try {
                dispose();
            }
            catch {
                // 已释放/重复释放不影响摘除
            }
        }
    };
}
