import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { buildPlainDirectHeader, buildPlainGroupHeader, describeError, parseTarget, resolveNoticeText, STEER_ACCEPTED_NOTICE, wrapPlainMessage, wrapUserMessage, } from '../chat/index.js';
import { cmdMode, modeLabel } from './commands/mode.js';
import { cmdPermission, cmdPlan } from './commands/host.js';
import { cmdPreset, cmdWorkspace, workspaceSuffix } from './commands/workspace.js';
import { cmdModel, modelLabel, safeChatModel, safeDefaultModel } from './commands/model.js';
import { cmdSession, resetSession } from './commands/session.js';
import { normalizeArg } from './commands/selection.js';
import { fileToBase64 } from '../media/index.js';
import { readInitiativeLog } from '../initiative.js';
import { formatLocalClock } from '../shared/clock.js';
import { failureRefSuffix, isFailureRef } from '../shared/ref.js';
export { isRealUserMessageSource, sessionPreviewFromEvents, shortSessionId, truncatePreview, SESSION_PREVIEW_MAX_CHARS } from './commands/session.js';
const COMMANDS = [
    { name: 'new', adminOnly: true, group: '会话', help: '开启新会话（清空上下文）', handler: cmdNew },
    { name: 'stop', adminOnly: true, group: '操作', help: '停止当前生成', handler: cmdStop },
    { name: 'steer', adminOnly: true, group: '操作', help: '<补充内容> 向运行中的任务补充指令', handler: cmdSteer },
    { name: 'model', adminOnly: true, group: '其他', help: '[--default] <provider> <model> 切换模型（--default 改部署默认；无参两级序号列表）', handler: cmdModel },
    { name: 'workspace', adminOnly: true, group: '会话', help: '[路径|序号|list] 查看或切换工作区', handler: cmdWorkspace },
    { name: 'preset', adminOnly: true, group: '会话', help: '[id|序号] 查看/切换 agent 预设', handler: cmdPreset },
    { name: 'session', adminOnly: true, group: '会话', help: '[序号] 查看/切回历史会话', handler: cmdSession },
    { name: 'status', adminOnly: true, group: '查询', help: '会话全景', handler: cmdStatus },
    { name: 'doctor', aliases: ['healthcheck'], adminOnly: true, group: '查询', help: '[export [参考号]|test] 运行体检（export [参考号] 导出脱敏诊断包；test 一键自测收发链路）', handler: cmdDoctor },
    { name: 'retry', adminOnly: true, group: '操作', help: '重跑上一条', handler: cmdRetry },
    { name: 'id', adminOnly: true, group: '查询', help: '会话标识（session/chat）', handler: cmdId },
    { name: 'ver', adminOnly: true, group: '查询', help: '插件版本', handler: cmdVer },
    { name: 'ocr', adminOnly: true, group: '操作', help: '识别最近一张图片', handler: cmdOcr },
    { name: 'silent', adminOnly: true, group: '操作', help: '[分钟] 临时免打扰（默认 30 分钟，期间普通消息攒成留言、到期按原时间补投；再次 /silent 提前解除）', handler: cmdSilent },
    { name: 'initiative', adminOnly: true, group: '查询', help: '[条数] 主动开口记录（默认 10 条）', handler: cmdInitiative },
    { name: 'mode', adminOnly: true, group: '输出', help: '[interim|instant] 出站模式（合并卡片/逐条即时）', handler: cmdMode },
    { name: 'plan', adminOnly: true, group: '输出', help: '[off|内容] 宿主计划模式', handler: cmdPlan },
    { name: 'permission', adminOnly: true, group: '会话', help: '[w|f|预设名|序号] 切换权限预设（w=工作区可写+需审批，f=全盘+免审批）', handler: cmdPermission },
    { name: 'goal', adminOnly: true, group: '其他', help: '[目标|clear] 目标记录', handler: cmdGoal },
    { name: 'help', adminOnly: true, group: '其他', help: '本帮助', handler: cmdHelp },
];
export { COMMANDS };
export const COMMAND_NAMES = COMMANDS.map(command => command.name);
const HELP_GROUP_ORDER = ['会话', '输出', '查询', '操作', '其他'];
export function helpText() {
    const groups = new Map();
    for (const command of COMMANDS)
        groups.set(command.group ?? '其他', [...(groups.get(command.group ?? '其他') ?? []), command]);
    const order = [...groups.keys()].sort((a, b) => {
        const ia = HELP_GROUP_ORDER.indexOf(a);
        const ib = HELP_GROUP_ORDER.indexOf(b);
        return (ia === -1 ? HELP_GROUP_ORDER.length : ia) - (ib === -1 ? HELP_GROUP_ORDER.length : ib);
    });
    const lines = ['可用命令（仅管理员）：'];
    for (const group of order) {
        lines.push('▍' + group);
        for (const command of groups.get(group))
            lines.push('/' + command.name + ' ' + command.help);
    }
    return lines.join('\n') + '\n\n主动开口（主动唤醒）和「不想说话」的开关、间隔等在设置页「通用」；/initiative 看主动开口记录，/silent 手动静音。\n\n只有命令表里的名字/别名才算命令，差一个字母也不算（跟 bash 一样，打错就是普通消息）；未知斜杠默认当普通消息交给模型。';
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
                await ctx.send(command.chatId, '未知命令 /' + command.name + '。发 /help 看命令；要让模型处理请去掉开头的 /。');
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
const STEER_USAGE_HINT = '用法：/steer <补充内容>（任务运行中追加指令，模型下一步读取；没在生成就直接发消息）';
async function cmdNew(ctx, chatId) {
    if (ctx.turn.isBusy(chatId)) {
        await ctx.send(chatId, '当前正在生成回复，请先 /stop 再开启新会话。');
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
        await ctx.send(chatId, `❌ 分钟数无效：${trimmed}（1–${SILENT_MAX_MINUTES}）\n用法：/silent [分钟]（默认 ${SILENT_DEFAULT_MINUTES}）；/silent 提前解除`);
        return;
    }
    const until = now + minutes * 60_000;
    settings.silentUntil = until;
    ctx.registry.saveMappingDebounced();
    ctx.onSilentChanged?.(chatId);
    ctx.log('info', 'slash /silent (' + (defaulted ? 'default ' : '') + minutes + 'm) for ' + chatId);
    await ctx.send(chatId, `🔇 已静音 ${minutes} 分钟（至 ${formatLocalClock(new Date(until))}）：消息攒着、到期补投，命令不受影响；再发 /silent 提前解除。`);
}
async function cmdInitiative(ctx, chatId, arg) {
    const trimmed = normalizeArg(arg);
    const count = trimmed === '' ? 10 : Number(trimmed);
    if (!Number.isInteger(count) || count < 1 || count > 50) {
        await ctx.send(chatId, '用法：/initiative [条数]（1–50，默认 10）');
        return;
    }
    const dir = typeof ctx.config.stateDir === 'string' ? ctx.config.stateDir : '';
    const entries = readInitiativeLog(dir, count);
    if (entries.length === 0) {
        await ctx.send(chatId, '主动开口还没有记录。');
        return;
    }
    const lines = entries.map(entry => formatLocalClock(new Date(entry.ts)).slice(11) + ' ' + entry.chatId + ' · ' + entry.text.replace(/\s+/g, ' ').slice(0, 60)
        + (entry.nextAt > 0 ? '（下次不早于 ' + formatLocalClock(new Date(entry.nextAt)).slice(11) + '）' : ''));
    await ctx.send(chatId, '最近主动开口：\n' + lines.join('\n'));
}
async function cmdId(ctx, chatId) {
    const sessionId = ctx.registry.getSession(chatId)?.sessionId ?? await ctx.registry.sessionIdFromMapping(chatId);
    await ctx.send(chatId, 'chat    : ' + chatId + '\nsession : ' + (sessionId ?? '（未建立会话，下一条消息创建）') + '\ncwd     : ' + ctx.registry.effectiveCwd(chatId));
}
async function cmdVer(ctx, chatId) {
    const info = ctx.host.pluginInfo?.() ?? {};
    await ctx.send(chatId, (info.name ?? 'dsh-lingyu-bot') + ' v' + (info.version ?? '?') + (info.commit !== undefined && info.commit !== '' ? ' (' + info.commit + ')' : ''));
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
    await ctx.send(chatId, 'chat    : ' + chatId + '\nsession : ' + (sessionId ?? '（未建立会话）')
        + '\npreset  : ' + preset + '\nmodel   : ' + modelLabel(safeChatModel(session, ctx) ?? safeDefaultModel(ctx))
        + '\ncwd     : ' + cwd + ' ' + wsSuffix + '\n出站     : ' + modeText + '\nagent   : ' + agentState
        + '\n可切回   : ' + ctx.registry.switchableSessions(chatId).length + ' 条历史会话（/session 查看列表）');
}
async function cmdDoctor(ctx, chatId, arg) {
    const trimmed = arg.trim();
    const health = ctx.host.health;
    const exportMatch = /^export(\s+(\S+))?$/.exec(trimmed);
    if (exportMatch !== null) {
        const triggerRef = exportMatch[2];
        if (triggerRef !== undefined && !isFailureRef(triggerRef)) {
            await ctx.send(chatId, '⚠️ 参考号格式不正确：' + triggerRef + '\n用法：/doctor 或 /doctor export [参考号]（形如 MF-xxx / QQ-CONN-xxx；省略用最近一次）');
            return;
        }
        if (health === undefined) {
            await ctx.send(chatId, '⚠️ 诊断包导出未启用（health 模块未接线）。');
            return;
        }
        try {
            const archive = await health.exportDiagnostics(triggerRef);
            await ctx.send(chatId, '📦 诊断包已导出（token/accessToken 已强制脱敏）：\n' + archive);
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
        await ctx.send(chatId, '用法：/doctor 或 /doctor export [参考号]');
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
        await ctx.send(chatId, '⚠️ /doctor test 自测失败\n连接：' + (connected ? '已连接' : '未连接') + '\n发送：失败 — ' + describeError(error) + failureRefSuffix(ref));
        return;
    }
    const ms = ctx.now() - started;
    ctx.log('info', 'slash /doctor test ok for ' + chatId + ' (' + ms + ' ms, connected=' + connected + ')');
    await ctx.send(chatId, '✅ /doctor test 自测通过\n连接：' + (connected ? '已连接' : '未连接') + '\n发送：成功\n时延：' + ms + ' ms');
}
async function cmdRetry(ctx, chatId) {
    const result = await ctx.turn.retry(chatId);
    if (result === undefined) {
        await ctx.send(chatId, '没有可重试的上一条消息；先发一条再来 /retry。');
        return;
    }
    if (result.kind !== 'rejected') {
        ctx.log('info', 'retry for ' + chatId);
        return;
    }
    if (result.reason === 'busy') {
        await ctx.send(chatId, '当前正在生成，请稍后再重试。');
        return;
    }
    if (result.reason === 'stopping') {
        await ctx.send(chatId, '插件正在停止，稍后再试。');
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
            await ctx.send(chatId, '❌ 图片还没处理完，稍等再 /ocr，或重发一张。');
            return;
        }
        settings.lastImagePath = resolved.path;
        delete settings.pendingImageRef;
    }
    const path = settings.lastImagePath;
    if (path === undefined || path === '') {
        await ctx.send(chatId, '先发一张图片再 /ocr。');
        return;
    }
    let image;
    try {
        image = await fileToBase64(path, { maxBytes: ctx.config.outboundImageMaxBytes ?? 8 * 1024 * 1024, allowedRoots: [ctx.media.dir] });
    }
    catch (error) {
        ctx.log('warn', 'ocr image read failed: ' + describeError(error));
        await ctx.send(chatId, `❌ 读取图片失败：${describeError(error)}，重发图片后再 /ocr。`);
        return;
    }
    let lines;
    try {
        const data = await ctx.connection.callApi('ocr_image', { image });
        lines = (Array.isArray(data?.texts) ? data.texts.map(item => item.text ?? '').filter(text => text !== '') : []).join('\n');
    }
    catch (error) {
        ctx.log('warn', 'ocr_image failed: ' + describeError(error));
        await ctx.send(chatId, `❌ OCR 失败：${describeError(error)}，稍后重试或重发图片。`);
        return;
    }
    if (lines.trim() === '') {
        await ctx.send(chatId, 'OCR 未识别到文本。');
        return;
    }
    await ctx.send(chatId, 'OCR 结果：\n' + lines);
}
async function cmdGoal(ctx, chatId, arg) {
    const settings = ctx.registry.getSettings(chatId);
    const value = arg.trim();
    if (value === '') {
        await ctx.send(chatId, '当前目标：' + (settings.goal !== undefined && settings.goal !== '' ? '\n' + settings.goal : '（未设置）') + '\n用法：/goal <目标>；/goal clear 清除');
        return;
    }
    if (value.toLowerCase() === 'clear' || value === '删除' || value === '移除') {
        delete settings.goal;
        ctx.registry.saveMappingDebounced();
        await ctx.send(chatId, '✅ 目标已清除。');
        return;
    }
    settings.goal = value;
    ctx.registry.saveMappingDebounced();
    await ctx.send(chatId, '✅ 目标已记录（每轮自动附带提醒）：\n' + value);
}
async function cmdHelp(ctx, chatId) {
    await ctx.send(chatId, helpText());
}
