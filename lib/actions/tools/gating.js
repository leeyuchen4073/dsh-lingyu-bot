export const MEMBER_ALLOWED_TOOLS = new Set([
    'qq_send_text', 'qq_send_image', 'qq_send_voice', 'qq_send_video', 'qq_send_file', 'qq_send_segments', 'qq_poke',
    'qq_group_history', 'qq_history_search', 'qq_napcat_api', 'qq_recall', 'qq_sticker',
]);
export const MEMBER_ALLOWED_NAPCAT_ACTIONS = new Set(['delete_msg', 'get_forward_msg']);
const ADMIN_ONLY_TOOLS = new Set(['qq_inject']);
const MEMBER_TOOL_HINT = '群里成员可用文字/图片/语音/视频/文件/分段/戳一戳/撤回/群历史/搜聊天记录/贴图；qq_recall 撤回自己的消息，qq_napcat_api 可 delete_msg（自己的消息）与 get_forward_msg（合并转发自查）；发送合并转发仅管理员';
export function assertToolAllowed(toolName, access) {
    if (access.role === undefined)
        throw new Error('无法确认当前 QQ 会话（session 未绑定或已失效），' + toolName + ' 不可用');
    if (!access.admin && ADMIN_ONLY_TOOLS.has(toolName))
        throw new Error('当前发言人为成员档位，' + toolName + ' 不对成员开放：' + MEMBER_TOOL_HINT);
    if (!access.allTools && !MEMBER_ALLOWED_TOOLS.has(toolName))
        throw new Error('当前发言人为成员档位，' + toolName + ' 不对成员开放：' + MEMBER_TOOL_HINT);
}
export function assertNapcatAllowed(action, memberTier) {
    if (memberTier && !MEMBER_ALLOWED_NAPCAT_ACTIONS.has(action)) {
        throw new Error('当前发言人为成员档位，qq_napcat_api 只放行 ' + [...MEMBER_ALLOWED_NAPCAT_ACTIONS].join(', ') + '（撤回、合并转发自查）');
    }
}
