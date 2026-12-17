import { defineTool } from '@deepseek-ai/dsh-tools';
import { assertToolAllowed } from './tools/gating.js';
import { registerHistoryTools } from './tools/history.js';
import { registerInjectTools } from './tools/inject.js';
import { registerNapcatTools } from './tools/napcat.js';
import { registerSendTools } from './tools/send.js';
import { registerSilentTools } from './tools/silent.js';
import { sessionIdOf } from './tools/shared.js';
export { MEMBER_ALLOWED_NAPCAT_ACTIONS, MEMBER_ALLOWED_TOOLS } from './tools/gating.js';
export function registerTools(agentCtx, deps, ownerChatId) {
    const disposers = [];
    const register = (tool) => {
        const execute = tool.execute;
        const toolName = tool.name;
        const gated = {
            ...tool,
            execute: async (args, exec) => {
                const sessionId = sessionIdOf(exec);
                const access = deps.registry.toolAccessForSession(sessionId);
                assertToolAllowed(toolName, access);
                if (ownerChatId !== undefined) {
                    const bound = sessionId === undefined ? undefined : deps.registry.chatForSession(sessionId);
                    if (bound !== ownerChatId)
                        throw new Error('工具作用域与会话不匹配：该工具绑定在 ' + ownerChatId + '，当前执行会话不可用');
                }
                return execute(args, exec);
            },
        };
        disposers.push(agentCtx.tools.register(gated));
    };
    registerSendTools(register, deps, defineTool);
    registerNapcatTools(register, deps, defineTool);
    registerInjectTools(register, deps, defineTool);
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
