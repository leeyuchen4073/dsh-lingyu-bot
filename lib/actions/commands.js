import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { buildPlainDirectHeader, buildPlainGroupHeader, describeError, parseTarget, resolveNoticeText, STEER_ACCEPTED_NOTICE, wrapPlainMessage, wrapUserMessage, } from '../chat/index.js';
import { cmdMode, modeLabel } from './commands/mode.js';
import { cmdCompact, cmdGoal, cmdPermission, cmdPlan } from './commands/host.js';
import { cmdPreset, cmdWorkspace, workspaceSuffix } from './commands/workspace.js';
import { cmdModel, modelLabel, safeChatModel, safeDefaultModel } from './commands/model.js';
import { cmdSession, resetSession } from './commands/session.js';
import { normalizeArg } from './commands/selection.js';
import { fileToBase64 } from '../media/index.js';
import { readInitiativeLog } from '../initiative.js';
import { formatLocalClock } from '../shared/clock.js';
import { COMMAND_SPECS } from '../shared/command-specs.js';
import { failureRefSuffix, isFailureRef } from '../shared/ref.js';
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
const STEER_USAGE_HINT = '💡 用法：/steer 后面直接写补充内容（任务运行中追加；没在生成就直接发消息）';
async function cmdNew(ctx, chatId) {
    if (ctx.turn.isBusy(chatId)) {
        await ctx.send(chatId, '💥 当前正在生成回复，请先 /stop 再开启新会话。');
        return;
    }
    ctx.log('info', 'slash /new for ' + chatId);
    await resetSession(ctx, chatId, true);
}
async function cmdStop(ctx, chatId) {
    const running = ctx.turn.isBusy(chatId);
    await ctx.turn.stop(chatId);
    await ctx.send(chatId, running ? '⏹ 已停止生成。' : '当前没有正在进行的生成。');
}
async function cmdSteer(ctx, chatId, arg, sender) {
    const raw = arg.trim();
    let text = '';
    if (raw !== '') {
        if (ctx.config.promptStyle === 'plain') {
            const target = parseTarget(chatId);
            const header = target?.kind === 'group'
                ? buildPlainGroupHeader(sender.nickname, sender.userId, false, 'admin', false, 0)
                : buildPlainDirectHeader(sender.nickname, sender.userId, 0);
            text = wrapPlainMessage(header, raw);
        }
        else
            text = wrapUserMessage(raw);
    }
    const session = ctx.registry.getSession(chatId);
    let steered = false;
    if (text !== '' && session !== undefined && session.agent.status === 'running' && ctx.turn.isBusy(chatId)) {
        try {
            session.agent.steer(createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'plugin:bot' } }));
            steered = true;
        }
        catch (error) {
            ctx.log('warn', 'steer failed for ' + chatId + ': ' + describeError(error));
        }
    }
    if (!steered) {
        ctx.log('debug', 'slash /steer rejected (no running task or empty argument) for ' + chatId);
        await ctx.send(chatId, STEER_USAGE_HINT);
        return;
    }
    const setting = ctx.config.notices?.steerAccepted;
    const notice = resolveNoticeText(setting === false ? true : setting, STEER_ACCEPTED_NOTICE);
    if (notice !== null)
        await ctx.send(chatId, notice);
    ctx.log('info', 'slash /steer for ' + chatId);
}
export const SILENT_DEFAULT_MINUTES = 30;
export const SILENT_MAX_MINUTES = 24 * 60;
async function cmdSilent(ctx, chatId, arg) {
    const trimmed = normalizeArg(arg);
    const settings = ctx.registry.getSettings(chatId);
    const now = ctx.now();
    const defaulted = trimmed === '';
    if (defaulted && (settings.silentUntil ?? 0) > now) {
        delete settings.silentUntil;
        ctx.registry.saveMappingDebounced();
        ctx.onSilentChanged?.(chatId);
        ctx.log('info', 'slash /silent lifted early for ' + chatId);
        await ctx.send(chatId, '🔔 已解除静音，恢复正常响应。');
        return;
    }
    const minutes = defaulted ? SILENT_DEFAULT_MINUTES : Number(trimmed);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > SILENT_MAX_MINUTES) {
        await ctx.send(chatId, `💥 分钟数无效：${trimmed}（1–${SILENT_MAX_MINUTES}）\n\n💡 用法：/silent [分钟]（默认 ${SILENT_DEFAULT_MINUTES}）；/silent 提前解除`);
        return;
    }
    const until = now + minutes * 60_000;
    settings.silentUntil = until;
    ctx.registry.saveMappingDebounced();
    ctx.onSilentChanged?.(chatId);
    ctx.log('info', 'slash /silent (' + (defaulted ? 'default ' : '') + minutes + 'm) for ' + chatId);
    await ctx.send(chatId, `🔇 已静音 ${minutes} 分钟\n\n⏰ 至：${formatLocalClock(new Date(until))}\n消息攒着、到期补投，命令不受影响\n\n💞 再发 /silent 提前解除`);
}
async function cmdInitiative(ctx, chatId, arg) {
    const trimmed = normalizeArg(arg);
    const count = trimmed === '' ? 10 : Number(trimmed);
    if (!Number.isInteger(count) || count < 1 || count > 50) {
        await ctx.send(chatId, '💡 用法：/initiative [条数]（1–50，默认 10）');
        return;
    }
    const dir = typeof ctx.config.stateDir === 'string' ? ctx.config.stateDir : '';
    const entries = readInitiativeLog(dir, count);
    if (entries.length === 0) {
        await ctx.send(chatId, '📝 主动开口还没有记录。');
        return;
    }
    const lines = entries.map(entry => formatLocalClock(new Date(entry.ts)).slice(11) + ' ' + entry.chatId + ' · ' + entry.text.replace(/\s+/g, ' ').slice(0, 60)
        + (entry.nextAt > 0 ? '（下次不早于 ' + formatLocalClock(new Date(entry.nextAt)).slice(11) + '）' : ''));
    await ctx.send(chatId, '📝 最近主动开口：\n\n' + lines.join('\n\n'));
}
async function cmdId(ctx, chatId) {
    const sessionId = ctx.registry.getSession(chatId)?.sessionId ?? await ctx.registry.sessionIdFromMapping(chatId);
    await ctx.send(chatId, '🆔 chat：' + chatId + '\n💬 session：' + (sessionId ?? '（未建立会话，下一条消息创建）') + '\n📁 cwd：' + ctx.registry.effectiveCwd(chatId));
}
async function cmdVer(ctx, chatId) {
    const info = ctx.host.pluginInfo?.() ?? {};
    await ctx.send(chatId, '🏷️ ' + (info.name ?? 'dsh-lingyu-bot') + ' v' + (info.version ?? '?') + (info.commit !== undefined && info.commit !== '' ? ' (' + info.commit + ')' : ''));
}
async function cmdStatus(ctx, chatId) {
    const session = ctx.registry.getSession(chatId);
    const settings = ctx.registry.getSettings(chatId);
    const sessionId = session?.sessionId ?? await ctx.registry.sessionIdFromMapping(chatId);
    let preset;
    if (settings.presetOverride !== undefined)
        preset = settings.presetOverride + '（/preset 覆盖）';
    else {
        const resolved = await ctx.registry.resolvePresetId(chatId);
        preset = resolved !== undefined ? resolved + '（默认/配置）' : '（未记录）';
    }
    const cwd = ctx.registry.effectiveCwd(chatId);
    const wsSuffix = await workspaceSuffix(ctx, cwd);
    const modeNow = modeLabel(settings.interimOverride, ctx.config.interimMessages === true);
    const modeText = modeNow + (settings.interimOverride !== undefined ? '（/mode 覆盖）' : '（全局配置）');
    const agentState = session !== undefined
        ? 'busy=' + ctx.turn.isBusy(chatId) + ' role=' + (ctx.turn.activeTurnRole(chatId) ?? '-')
        : '（未建立会话）';
    await ctx.send(chatId, ['📊 当前状态', '',
        '🆔 chat：' + chatId,
        '💬 session：' + (sessionId ?? '（未建立会话）'),
        '🎭 preset：' + preset,
        '🤖 model：' + modelLabel(safeChatModel(session, ctx) ?? safeDefaultModel(ctx)), '',
        '📁 cwd：' + cwd + ' ' + wsSuffix,
        '📤 出站：' + modeText, '',
        '⚙️ agent：' + agentState,
        '📜 可切回：' + (await ctx.registry.historySessions(chatId)).length + ' 条历史会话（/session 查看列表）'].join('\n'));
}
async function cmdDoctor(ctx, chatId, arg) {
    const trimmed = arg.trim();
    const health = ctx.host.health;
    const exportMatch = /^export(\s+(\S+))?$/.exec(trimmed);
    if (exportMatch !== null) {
        const triggerRef = exportMatch[2];
        if (triggerRef !== undefined && !isFailureRef(triggerRef)) {
            await ctx.send(chatId, '⚠️ 参考号格式不正确：' + triggerRef + '\n\n💡 用法：/doctor 或 /doctor export [参考号]（形如 MF-xxx / QQ-CONN-xxx；省略用最近一次）');
            return;
        }
        if (health === undefined) {
            await ctx.send(chatId, '⚠️ 诊断包导出未启用（health 模块未接线）。');
            return;
        }
        try {
            const archive = await health.exportDiagnostics(triggerRef);
            await ctx.send(chatId, '📦 诊断包已导出（token/accessToken 已强制脱敏）\n\n' + archive);
        }
        catch (error) {
            await ctx.send(chatId, '⚠️ 诊断包导出失败：' + describeError(error));
        }
        return;
    }
    if (trimmed === 'test') {
        await runDoctorTest(ctx, chatId);
        return;
    }
    if (trimmed !== '') {
        await ctx.send(chatId, '💡 用法：/doctor 或 /doctor export [参考号]');
        return;
    }
    if (health === undefined) {
        await ctx.send(chatId, '⚠️ 体检未启用（health 模块未接线）。');
        return;
    }
    try {
        await ctx.send(chatId, await health.report());
    }
    catch (error) {
        await ctx.send(chatId, '⚠️ 体检失败：' + describeError(error));
    }
}
async function runDoctorTest(ctx, chatId) {
    const connected = ctx.connection.connected;
    const started = ctx.now();
    try {
        await ctx.send(chatId, '🧪 /doctor test 自测消息：收到本条即代表出站链路正常，请忽略。');
    }
    catch (error) {
        const ref = ctx.refForError?.(chatId, '/doctor test 发送失败: ' + describeError(error));
        ctx.log('warn', 'slash /doctor test failed for ' + chatId + ': ' + describeError(error));
        await ctx.send(chatId, '⚠️ /doctor test 自测失败\n\n🔌 连接：' + (connected ? '已连接' : '未连接') + '\n📤 发送：失败 — ' + describeError(error) + failureRefSuffix(ref));
        return;
    }
    const ms = ctx.now() - started;
    ctx.log('info', 'slash /doctor test ok for ' + chatId + ' (' + ms + ' ms, connected=' + connected + ')');
    await ctx.send(chatId, '💘 /doctor test 自测通过\n\n🔌 连接：' + (connected ? '已连接' : '未连接') + '\n📤 发送：成功\n⏱ 时延：' + ms + ' ms');
}
async function cmdRetry(ctx, chatId) {
    const result = await ctx.turn.retry(chatId);
    if (result === undefined) {
        await ctx.send(chatId, '💡 没有可重试的上一条消息；先发一条再来 /retry');
        return;
    }
    if (result.kind !== 'rejected') {
        ctx.log('info', 'retry for ' + chatId);
        await ctx.send(chatId, '💘 已重试上一条');
        return;
    }
    if (result.reason === 'busy') {
        await ctx.send(chatId, '💥 当前正在生成，请稍后再重试。');
        return;
    }
    if (result.reason === 'stopping') {
        await ctx.send(chatId, '💥 插件正在停止，稍后再试。');
        return;
    }
    const ref = ctx.refForError?.(chatId, '/retry 重试失败: ' + (result.reason ?? 'unknown'));
    await ctx.send(chatId, '⚠️ 重试失败：' + (result.reason ?? '未知原因') + failureRefSuffix(ref));
}
async function cmdOcr(ctx, chatId) {
    const settings = ctx.registry.getSettings(chatId);
    const pending = settings.pendingImageRef;
    if (pending !== undefined) {
        let resolved;
        try {
            resolved = await ctx.media.resolve(pending, async (kind, file) => {
                if (kind !== 'image')
                    return undefined;
                const got = await ctx.connection.callApi('get_image', { file });
                return { url: got?.url, file: got?.file };
            });
        }
        catch (error) {
            ctx.log('debug', 'pending image resolve failed: ' + describeError(error));
        }
        if (resolved === undefined || resolved.kind !== 'image' || resolved.path === '') {
            await ctx.send(chatId, '💥 图片还没处理完，稍等再 /ocr，或重发一张。');
            return;
        }
        settings.lastImagePath = resolved.path;
        delete settings.pendingImageRef;
    }
    const path = settings.lastImagePath;
    if (path === undefined || path === '') {
        await ctx.send(chatId, '💡 先发一张图片再 /ocr');
        return;
    }
    let image;
    try {
        image = await fileToBase64(path, { maxBytes: ctx.config.outboundImageMaxBytes ?? 8 * 1024 * 1024, allowedRoots: [ctx.media.dir] });
    }
    catch (error) {
        ctx.log('warn', 'ocr image read failed: ' + describeError(error));
        await ctx.send(chatId, `💥 读取图片失败：${describeError(error)}，重发图片后再 /ocr。`);
        return;
    }
    let lines;
    try {
        const data = await ctx.connection.callApi('ocr_image', { image });
        lines = (Array.isArray(data?.texts) ? data.texts.map(item => item.text ?? '').filter(text => text !== '') : []).join('\n');
    }
    catch (error) {
        ctx.log('warn', 'ocr_image failed: ' + describeError(error));
        await ctx.send(chatId, `💥 OCR 失败：${describeError(error)}，稍后重试或重发图片。`);
        return;
    }
    if (lines.trim() === '') {
        await ctx.send(chatId, '📝 OCR 未识别到文本。');
        return;
    }
    await ctx.send(chatId, '📝 OCR 结果：\n\n' + lines);
}
async function cmdHelp(ctx, chatId) {
    await ctx.send(chatId, helpText());
}
