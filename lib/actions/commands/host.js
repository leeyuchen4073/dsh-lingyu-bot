import { describeError } from '../../chat/index.js';
/** 宿主命令回包 CommandExecution → `{kind,text}`。 */
function unwrapHostCommand(executed) {
    if (executed === undefined || executed === null || typeof executed !== 'object')
        return undefined;
    const inner = executed.result;
    if (inner === undefined || inner === null || typeof inner !== 'object')
        return undefined;
    const record = inner;
    return { ...(typeof record.kind === 'string' ? { kind: record.kind } : {}), ...(typeof record.text === 'string' ? { text: record.text } : {}) };
}
export async function cmdPlan(ctx, chatId, arg) {
    const session = ctx.registry.getSession(chatId);
    if (session === undefined) {
        await ctx.send(chatId, '请先发一条消息建立会话，再 /plan。');
        return;
    }
    const commands = ctx.host.commands;
    if (commands === undefined) {
        await ctx.send(chatId, '❌ 宿主没提供 commands 服务，切不了计划模式。');
        return;
    }
    const line = arg.trim() === '' ? '/plan' : '/plan ' + arg.trim();
    const off = arg.trim().toLowerCase() === 'off';
    try {
        const result = unwrapHostCommand(await commands.execute(session.agent, line, [], new AbortController().signal));
        const text = result?.text !== undefined && result.text !== '' ? result.text : (off ? '已退出计划模式。' : '已进入计划模式。');
        await ctx.send(chatId, text + (off ? '' : '\n（QQ 退出计划模式：发 /plan off）'));
        ctx.log('info', 'host plan command for ' + chatId + ': ' + line);
    }
    catch (error) {
        ctx.log('warn', 'host plan command failed: ' + describeError(error));
        await ctx.send(chatId, '❌ 计划模式切换失败：' + describeError(error) + '\n稍后重试；发 /plan 看状态。');
    }
}
const PERMISSION_PRESET_ALIASES = {
    w: 'workspace-write', ws: 'workspace-write', write: 'workspace-write', 工作区: 'workspace-write',
    f: 'danger-full-access', full: 'danger-full-access', danger: 'danger-full-access', 全权: 'danger-full-access',
};
const PERMISSION_PRESET_LABELS = { 'workspace-write': '工作区可写+需审批', 'danger-full-access': '全盘+免审批' };
const PERMISSION_USAGE_HINT = '（QQ 快捷用法：/permission w 切工作区可写+需审批、/permission f 切全盘+免审批；也支持完整预设名或序号）';
const PERMISSION_USAGE = '用法：/permission <序号|w|f|完整名> 切换，立即生效';
const parseAvailablePresets = (text) => {
    const matched = /\(available: ([^)]*)\)/.exec(text);
    return matched === null ? [] : matched[1].split(',').map(s => s.trim()).filter(s => s !== '');
};
const renderPermissionMenu = (hostText) => {
    const available = parseAvailablePresets(hostText);
    const current = /current preset ([^\s(]+)/.exec(hostText)?.[1];
    if (available.length === 0 || current === undefined)
        return hostText + '\n' + PERMISSION_USAGE_HINT;
    const labelOf = (preset) => PERMISSION_PRESET_LABELS[preset] ?? '部署自定义';
    return ['当前权限：' + current + '（' + labelOf(current) + '）', '可用预设：', ...available.map((preset, i) => (i + 1) + '. ' + preset + '（' + labelOf(preset) + '）' + (preset === current ? ' ← 当前' : '')), PERMISSION_USAGE].join('\n');
};
export async function cmdPermission(ctx, chatId, arg) {
    if (ctx.registry.getSession(chatId) === undefined) {
        await ctx.send(chatId, '请先发一条消息建立会话，再 /permission。');
        return;
    }
    const commands = ctx.host.commands;
    if (commands === undefined) {
        await ctx.send(chatId, '❌ 宿主没提供 commands 服务，切不了权限预设。');
        return;
    }
    const executeHost = async (line) => {
        try {
            const live = ctx.registry.getSession(chatId);
            if (live === undefined)
                return null;
            const result = unwrapHostCommand(await commands.execute(live.agent, line, [], new AbortController().signal));
            if (result === undefined) {
                await ctx.send(chatId, '❌ 宿主未注册 /permission 命令（未挂载权限预设插件）。');
                return null;
            }
            return { ok: result.kind !== 'error', text: result.text ?? '' };
        }
        catch (error) {
            ctx.log('warn', 'host permission command failed: ' + describeError(error));
            await ctx.send(chatId, '❌ 权限预设切换失败：' + describeError(error) + '\n可稍后重试；发 /permission 查看当前权限。');
            return null;
        }
    };
    const relayMarked = async (result, preset) => {
        if (result.ok) {
            await ctx.send(chatId, '✅ 已切换权限预设：' + preset + '（' + (PERMISSION_PRESET_LABELS[preset] ?? '部署自定义') + '）');
            return;
        }
        await ctx.send(chatId, '❌ ' + result.text + '\n' + PERMISSION_USAGE_HINT);
    };
    const trimmed = arg.trim();
    if (trimmed === '') {
        const bare = await executeHost('/permission');
        if (bare !== null)
            await ctx.send(chatId, renderPermissionMenu(bare.text));
        return;
    }
    if (/^\d+$/.test(trimmed)) {
        const bare = await executeHost('/permission');
        if (bare === null)
            return;
        const preset = parseAvailablePresets(bare.text)[Number(trimmed) - 1];
        if (preset === undefined) {
            await ctx.send(chatId, '❌ 序号 ' + trimmed + ' 无法解释为可用预设。' + (bare.text !== '' ? '\n' + bare.text : '') + '\n' + PERMISSION_USAGE_HINT);
            return;
        }
        const switched = await executeHost('/permission ' + preset);
        if (switched !== null)
            await relayMarked(switched, preset);
        return;
    }
    const preset = PERMISSION_PRESET_ALIASES[trimmed.toLowerCase()] ?? trimmed;
    const switched = await executeHost('/permission ' + preset);
    if (switched !== null)
        await relayMarked(switched, preset);
}
