import { describeError } from '../chat/index.js';
import { cmdMode } from './commands/mode.js';
import { cmdCompact, cmdGoal, cmdPermission, cmdPlan } from './commands/host.js';
import { cmdPreset, cmdWorkspace } from './commands/workspace.js';
import { cmdModel } from './commands/model.js';
import { cmdNew, cmdRetry, cmdSession, cmdStop, cmdSteer } from './commands/session.js';
import { cmdDoctor, cmdId, cmdStatus, cmdVer } from './commands/status.js';
import { cmdInitiative, cmdSilent } from './commands/quiet.js';
import { cmdOcr } from './commands/ocr.js';
import { COMMAND_SPECS } from '../shared/command-specs.js';
import { failureRefSuffix } from '../shared/ref.js';
const COMMAND_HANDLERS = {
    new: cmdNew, stop: cmdStop, steer: cmdSteer, model: cmdModel, workspace: cmdWorkspace, preset: cmdPreset,
    session: cmdSession, status: cmdStatus, doctor: cmdDoctor, retry: cmdRetry, compact: cmdCompact, id: cmdId,
    ver: cmdVer, ocr: cmdOcr, silent: cmdSilent, initiative: cmdInitiative, mode: cmdMode, plan: cmdPlan,
    permission: cmdPermission, goal: cmdGoal, help: cmdHelp,
};
const COMMANDS = COMMAND_SPECS.map(spec => ({
    ...spec, adminOnly: true, handler: COMMAND_HANDLERS[spec.name],
}));
export { COMMANDS };
export const COMMAND_NAMES = COMMANDS.map(command => command.name);
const HELP_GROUP_ORDER = ['常用', 'DSH', '会话', '操作', '查询', '输出'];
const HELP_GROUP_ICONS = { '常用': '⭐', 'DSH': '⌨️', '会话': '💬', '操作': '🛠️', '查询': '🔍', '输出': '📤' };
export function helpText() {
    const groups = new Map();
    for (const command of COMMANDS)
        groups.set(command.group ?? '其他', [...(groups.get(command.group ?? '其他') ?? []), command]);
    const order = [...groups.keys()].sort((a, b) => {
        const ia = HELP_GROUP_ORDER.indexOf(a);
        const ib = HELP_GROUP_ORDER.indexOf(b);
        return (ia === -1 ? HELP_GROUP_ORDER.length : ia) - (ib === -1 ? HELP_GROUP_ORDER.length : ib);
    });
    const lines = ['📖 可用命令（仅管理员）：'];
    for (const group of order) {
        lines.push('');
        lines.push((HELP_GROUP_ICONS[group] ?? '▍') + ' ' + group);
        for (const command of groups.get(group))
            lines.push('/' + command.name + ' ' + command.help);
    }
    return lines.join('\n') + '\n\n主动开口（主动唤醒）和「不想说话」的开关、间隔等在设置页「通用」；/initiative 看主动开口记录，/silent 手动静音。\n\n只有命令表里的名字/别名才算命令。';
}
export function createCommandRouter(deps) {
    const ctx = {
        ...deps, host: deps.host ?? {}, now: deps.now ?? (() => Date.now()),
        send: async (chatId, text) => { await deps.outbound.sendText(chatId, text, { bubbles: false }); },
    };
    const byName = new Map();
    for (const command of COMMANDS) {
        byName.set(command.name, command);
        for (const alias of command.aliases ?? [])
            byName.set(alias, command);
    }
    return {
        catalog: {
            resolve(name) {
                const command = byName.get(name.trim().toLowerCase());
                return command === undefined ? undefined : { name: command.name, adminOnly: command.adminOnly };
            },
        },
        async onCommand(command) {
            if (!command.known) {
                await ctx.send(command.chatId, '未知命令 /' + command.name + '。\n\n💡 发 /help 看命令；要让模型处理请去掉开头的 /');
                return true;
            }
            const definition = byName.get(command.name);
            if (definition === undefined)
                return true;
            if (definition.adminOnly && !command.allowed)
                return true;
            ctx.log('debug', 'slash /' + command.rawName + ' for ' + command.chatId);
            try {
                await definition.handler(ctx, command.chatId, command.arg, { userId: command.userId, nickname: command.nickname });
            }
            catch (error) {
                const ref = ctx.refForError?.(command.chatId, '/' + command.name + ' 执行失败: ' + describeError(error));
                await ctx.send(command.chatId, '⚠️ /' + command.name + ' 执行失败：' + describeError(error) + failureRefSuffix(ref)).catch(() => undefined);
            }
            return true;
        },
    };
}
/* ───────────── 命令实现 ───────────── */
async function cmdHelp(ctx, chatId) {
    await ctx.send(chatId, helpText());
}
export { SILENT_DEFAULT_MINUTES, SILENT_MAX_MINUTES } from './commands/quiet.js';
