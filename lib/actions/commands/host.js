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
/** 统一转发宿主命令：取会话与 commands、转发、解包；缺什么按该命令的文案发回。 */
async function runHostCommand(ctx, chatId, name, line, copy) {
    const session = ctx.registry.getSession(chatId);
    if (session === undefined) {
        await ctx.send(chatId, `请先发一条消息建立会话，再 /${name}。`);
        return undefined;
    }
    const commands = ctx.host.commands;
    if (commands === undefined) {
        await ctx.send(chatId, `💥 宿主没提供 commands 服务，${copy.missing}。`);
        return undefined;
    }
    try {
        const result = unwrapHostCommand(await commands.execute(session.agent, line, [], new AbortController().signal));
        if (result === undefined) {
            await ctx.send(chatId, `💥 宿主未注册 /${name} 命令（未挂载${copy.plugin}）。`);
            return undefined;
        }
        return result;
    }
    catch (error) {
        ctx.log('warn', `host ${name} command failed: ` + describeError(error));
        await ctx.send(chatId, `💥 ${copy.failed}：${describeError(error)}${copy.hint ?? ''}`);
        return undefined;
    }
}
const PLAN_COPY = { missing: '切不了计划模式', plugin: '计划模式插件', failed: '计划模式切换失败', hint: '\n\n💡 稍后重试；发 /plan 看状态' };
export async function cmdPlan(ctx, chatId, arg) {
    const trimmed = arg.trim();
    const off = trimmed.toLowerCase() === 'off';
    const line = trimmed === '' ? '/plan' : '/plan ' + (off ? 'off' : trimmed);
    const result = await runHostCommand(ctx, chatId, 'plan', line, PLAN_COPY);
    if (result === undefined)
        return;
    if (result.kind === 'error') {
        await ctx.send(chatId, '💥 ' + PLAN_COPY.failed + '：' + (result.text !== undefined && result.text !== '' ? result.text : '宿主返回错误'));
        return;
    }
    const raw = result.text ?? '';
    const text = off
        ? raw.includes('Leaving plan mode') ? '📋 正在退出计划模式（下一步生效）'
            : raw.includes('entry cancelled') ? '📋 已取消进入计划模式'
                : raw.includes('already inactive') ? '📋 计划模式未开启'
                    : '📋 已退出计划模式'
        : raw.includes('Entering plan mode') ? '📋 计划模式开启中（下一步生效）' : '📋 计划模式已开启';
    await ctx.send(chatId, text + (off ? '' : '\n\n💞 退出计划模式：/plan off'));
    ctx.log('info', 'host plan command for ' + chatId + ': ' + line);
}
const GOAL_USAGE_HINT = '💡 用法：/goal <目标> 创建；/goal edit <目标> 修改；/goal pause 暂停；/goal resume 恢复；/goal clear 清除';
const GOAL_PHASE_LABELS = { active: '进行中', paused: '已暂停', blocked: '已阻塞', complete: '已完成' };
const GOAL_TITLE_LABELS = { Goal: '🎯 当前目标', 'Goal created': '🎯 目标已创建', 'Goal updated': '🎯 目标已更新', 'Goal paused': '⏸️ 目标已暂停', 'Goal resumed': '▶️ 目标已恢复' };
const GOAL_COMMAND_LABELS = { '/goal edit <objective>': '/goal edit <目标>', '/goal <objective>': '/goal <目标>' };
function formatHostGoal(raw, isError) {
    if (raw === 'Goal cleared.')
        return '💘 目标已清除。';
    if (raw === 'No goal to clear.')
        return '💡 没有可清除的目标。';
    if (raw.startsWith('No goal is currently set.\n'))
        return '🎯 当前目标：无\n\n' + GOAL_USAGE_HINT;
    if (isError) {
        const missing = /^No goal is currently set; \/goal (\w+) requires one\./.exec(raw);
        if (missing !== null)
            return '💡 当前没有目标，不能 /goal ' + missing[1] + '。\n\n' + GOAL_USAGE_HINT;
        if (raw.startsWith('Goal editing requires a replacement objective.'))
            return '💡 /goal edit 后面要跟新的目标内容。\n用 /goal 查看当前目标。';
        const already = /^A goal is already (\w+)\./.exec(raw);
        if (already !== null)
            return '💥 当前已有目标（' + (GOAL_PHASE_LABELS[already[1]] ?? already[1]) + '），要改先 /goal edit <目标>，要换先 /goal clear。';
        if (raw.startsWith('Attachments only accompany a goal objective'))
            return '💡 附件只能跟着目标一起发：/goal <目标> 或 /goal edit <目标>。';
        if (raw.startsWith('The goal command is not valid for the current state.'))
            return '💥 当前状态下这个目标命令不能执行。\n发 /goal 查看可用命令。';
        return undefined;
    }
    const title = GOAL_TITLE_LABELS[raw.split('\n')[0] ?? ''];
    if (title === undefined)
        return undefined;
    const status = /^Status: (\w+)$/m.exec(raw)?.[1];
    const objective = /^Objective: ([\s\S]*?)\nRounds: \d+\/\d+$/m.exec(raw)?.[1];
    const rounds = /^Rounds: (.+)$/m.exec(raw)?.[1];
    const activation = /^Activation: (\w+)$/m.exec(raw)?.[1];
    if (status === undefined || objective === undefined || rounds === undefined || activation === undefined)
        return undefined;
    const blocker = /^Blocker: (.+)$/m.exec(raw)?.[1];
    const hint = /^Commands: (.+)$/m.exec(raw)?.[1];
    const lines = [title, '', '📌 状态：' + (GOAL_PHASE_LABELS[status] ?? status)];
    if (blocker !== undefined)
        lines.push('🚧 阻塞：' + blocker);
    lines.push('📝 目标：' + objective, '🔄 轮次：' + rounds, '🔁 自动续轮：' + (activation === 'armed' ? '已开启' : '未开启'));
    if (hint !== undefined) {
        const commands = hint.split(', ').map(item => GOAL_COMMAND_LABELS[item] ?? item).join('、');
        lines.push('', '💡 可用：' + commands);
    }
    return lines.join('\n');
}
const GOAL_COPY = { missing: '目标功能用不了', plugin: '目标命令插件', failed: '目标操作失败', hint: '\n\n💡 稍后重试；发 /goal 看状态' };
export async function cmdGoal(ctx, chatId, arg) {
    const trimmed = arg.trim();
    const clear = trimmed === 'clear' || trimmed === '删除' || trimmed === '移除';
    const line = trimmed === '' ? '/goal' : clear ? '/goal clear' : '/goal ' + trimmed;
    const result = await runHostCommand(ctx, chatId, 'goal', line, GOAL_COPY);
    if (result === undefined)
        return;
    const raw = result.text ?? '';
    const formatted = formatHostGoal(raw, result.kind === 'error');
    if (result.kind === 'error') {
        await ctx.send(chatId, formatted ?? '💥 ' + GOAL_COPY.failed + '：' + (raw !== '' ? raw : '宿主返回错误'));
        return;
    }
    await ctx.send(chatId, formatted ?? (raw !== '' ? raw : '📌 已处理目标命令'));
    ctx.log('info', 'host goal command for ' + chatId + ': ' + line);
}
const COMPACT_SUMMARY = /^Compacted (\d+) history items \(~(\d+) tokens\)\.$/;
const COMPACT_COPY = { missing: '压缩功能用不了', plugin: '压缩命令插件', failed: '压缩失败' };
export async function cmdCompact(ctx, chatId) {
    const result = await runHostCommand(ctx, chatId, 'compact', '/compact', COMPACT_COPY);
    if (result === undefined)
        return;
    const raw = result.text ?? '';
    const compacted = COMPACT_SUMMARY.exec(raw);
    if (compacted !== null) {
        if (!chatId.startsWith('private:'))
            await ctx.send(chatId, '♻️ 已压缩 ' + compacted[1] + ' 条历史记录（约 ' + compacted[2] + ' tokens）');
        return;
    }
    if (raw === 'No compactable history yet.') {
        await ctx.send(chatId, '🫧 没有可压缩的历史');
        return;
    }
    await ctx.send(chatId, raw !== '' ? raw : '📌 已处理压缩命令');
    ctx.log('info', 'host compact command for ' + chatId);
}
const PERMISSION_PRESET_ALIASES = {
    w: 'workspace-write', ws: 'workspace-write', write: 'workspace-write', 工作区: 'workspace-write',
    f: 'danger-full-access', full: 'danger-full-access', danger: 'danger-full-access', 全权: 'danger-full-access',
};
const PERMISSION_PRESET_LABELS = { 'read-only': '只读+需审批', 'workspace-write': '工作区可写+需审批', 'danger-full-access': '全盘+免审批' };
const PERMISSION_USAGE_HINT = '💞 （QQ 快捷用法：/permission w 切工作区可写+需审批、/permission f 切全盘+免审批；也支持完整预设名或序号）';
const PERMISSION_USAGE = '💞 用法：/permission <序号|w|f|完整名> 切换，立即生效';
const permissionPresetLabel = (preset, name) => {
    const mapped = PERMISSION_PRESET_LABELS[preset];
    if (mapped !== undefined)
        return mapped;
    if (preset === 'custom')
        return '部署自定义';
    const label = typeof name === 'string' ? name.trim() : '';
    return label !== '' && label !== preset ? label : '部署自定义';
};
const parseAvailablePresets = (text) => {
    const matched = /\(available: ([^)]*)\)/.exec(text);
    return matched === null ? [] : matched[1].split(',').map(s => s.trim()).filter(s => s !== '');
};
const renderPermissionMenu = (current, options) => {
    const currentName = options.find(option => option.value === current)?.name;
    return [
        '当前权限：' + current + '（' + permissionPresetLabel(current, currentName) + '）',
        '可用预设：',
        ...options.map((option, i) => (i + 1) + '. ' + option.value + '（' + permissionPresetLabel(option.value, option.name) + '）' + (option.value === current ? ' ← 当前' : '')),
        '', PERMISSION_USAGE,
    ].join('\n');
};
const renderCommandPermissionMenu = (hostText) => {
    const current = /current preset ([^\s(]+)/.exec(hostText)?.[1];
    const options = parseAvailablePresets(hostText).map(value => ({ value }));
    if (current === undefined || options.length === 0)
        return hostText + '\n\n' + PERMISSION_USAGE_HINT;
    return renderPermissionMenu(current, options);
};
const PERMISSION_COPY = { missing: '切不了权限预设', plugin: '权限预设插件', failed: '权限预设切换失败', hint: '\n\n💡 可稍后重试；发 /permission 查看当前权限' };
export async function cmdPermission(ctx, chatId, arg) {
    const trimmed = arg.trim();
    const session = ctx.registry.getSession(chatId);
    const service = ctx.host.permissionPresets;
    if (service !== undefined && session !== undefined) {
        try {
            const catalog = service.catalog();
            const current = service.current(session.agent);
            if (trimmed === '') {
                await ctx.send(chatId, renderPermissionMenu(current, catalog.options));
                return;
            }
            let preset;
            if (/^\d+$/.test(trimmed)) {
                preset = catalog.options[Number(trimmed) - 1]?.value;
                if (preset === undefined) {
                    await ctx.send(chatId, '💥 序号 ' + trimmed + ' 无法解释为可用预设。\n\n' + PERMISSION_USAGE_HINT);
                    return;
                }
            }
            else {
                preset = PERMISSION_PRESET_ALIASES[trimmed.toLowerCase()] ?? trimmed;
            }
            service.set(session.agent, preset);
            const name = catalog.options.find(option => option.value === preset)?.name;
            await ctx.send(chatId, '💘 已切换权限预设：' + preset + '（' + permissionPresetLabel(preset, name) + '）');
            ctx.log('info', 'host permission preset via service for ' + chatId + ': ' + preset);
            return;
        }
        catch (error) {
            ctx.log('warn', 'permissionPresets service failed, fallback to command: ' + describeError(error));
        }
    }
    const executeHost = async (line) => {
        const result = await runHostCommand(ctx, chatId, 'permission', line, PERMISSION_COPY);
        return result === undefined ? null : { ok: result.kind !== 'error', text: result.text ?? '' };
    };
    const relayMarked = async (result, preset) => {
        if (result.ok) {
            await ctx.send(chatId, '💘 已切换权限预设：' + preset + '（' + permissionPresetLabel(preset) + '）');
            return;
        }
        await ctx.send(chatId, '💥 ' + result.text + '\n\n' + PERMISSION_USAGE_HINT);
    };
    if (trimmed === '') {
        const bare = await executeHost('/permission');
        if (bare !== null)
            await ctx.send(chatId, renderCommandPermissionMenu(bare.text));
        return;
    }
    if (/^\d+$/.test(trimmed)) {
        const bare = await executeHost('/permission');
        if (bare === null)
            return;
        const preset = parseAvailablePresets(bare.text)[Number(trimmed) - 1];
        if (preset === undefined) {
            await ctx.send(chatId, '💥 序号 ' + trimmed + ' 无法解释为可用预设。' + (bare.text !== '' ? '\n' + bare.text : '') + '\n\n' + PERMISSION_USAGE_HINT);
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
