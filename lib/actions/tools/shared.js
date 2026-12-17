import { parseTarget } from '../../chat/index.js';
export const CHAT_ID = { type: 'string', description: '目标会话；省略时默认当前会话' };
export const CHAT_ID_FORMAT = { type: 'string', description: '目标会话，格式 private:<QQ号> 或 group:<群号>；省略时默认当前会话' };
export const textOut = (text) => [{ type: 'text', text }];
export const textOutput = (schema, render) => ({
    schema,
    render: (_args, value) => textOut(render(value)),
});
export const sessionIdOf = (exec) => (exec?.agent?.session?.id === undefined ? undefined : String(exec.agent.session.id));
export function resolveChat(deps, exec, chatIdArg) {
    const sessionId = sessionIdOf(exec);
    const own = sessionId === undefined ? undefined : deps.registry.chatForSession(sessionId);
    const explicit = typeof chatIdArg === 'string' && chatIdArg.trim() !== '' ? chatIdArg.trim() : undefined;
    const chatId = explicit ?? own;
    if (chatId === undefined)
        throw new Error('无法确定目标会话：请传 chat_id（格式 private:<qq> 或 group:<群号>）');
    if (explicit !== undefined && parseTarget(explicit) === undefined)
        throw new Error('目标会话格式不对：' + explicit + '（应为 private:<qq> 或 group:<群号>）');
    const access = deps.registry.toolAccessForSession(sessionId);
    if (access.memberTier && own !== undefined && chatId !== own)
        throw new Error('成员档只能操作当前会话：' + own);
    return chatId;
}
