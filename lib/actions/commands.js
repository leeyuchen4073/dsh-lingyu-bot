import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { SessionId as makeSessionId } from '@deepseek-ai/dsh-session';
import { readFile, readdir, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { buildGreetingPrompt, buildPlainDirectHeader, buildPlainGroupHeader, describeError, parsePlainEnvelope, parseTarget, RESTRICTED_PREFIX, resolveNoticeText, STEER_ACCEPTED_NOTICE, wrapPlainMessage, wrapUserMessage, } from '../chat/index.js';
import { fileToBase64 } from '../media/index.js';
import { readInitiativeLog } from '../initiative.js';
import { failureRefSuffix, isFailureRef } from '../shared/ref.js';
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
                await ctx.send(command.chatId, '未知命令 /' + command.name + '。发 /help 查看命令列表；要让模型处理请去掉开头的 / 重发。');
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
const NEW_SESSION_NOTICE = '✅ 已开启新会话，下一条消息进入新会话；旧对话保留。';
const STEER_USAGE_HINT = '用法：/steer <补充内容> —— 在任务运行期间向当前任务追加一条补充指令，模型会在下一步读取；当前没有运行中的任务，直接发送消息即可开始新任务。';
async function resetSession(ctx, chatId, withTail) {
    const useTail = withTail && ctx.config.chatTailsEnabled !== false && ctx.tails !== undefined;
    const tail = useTail ? await ctx.tails.read(chatId) : [];
    await ctx.registry.resetChat(chatId);
    if (useTail) {
        ctx.tails.drop(chatId);
        if (ctx.config.newSessionGreeting !== false) {
            void ctx.turn.dispatch(chatId, { text: buildGreetingPrompt(tail), role: 'member', userMessage: false, claimUserSource: false, recordTail: false })
                .catch(error => { ctx.log('warn', '问候回合分发失败: ' + describeError(error)); });
        }
    }
    const notice = resolveNoticeText(ctx.config.notices?.newSession, NEW_SESSION_NOTICE);
    if (notice !== null)
        await ctx.send(chatId, notice);
}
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
const ARG_OPEN = '<＜([{（【';
const ARG_CLOSE = '>＞)]}）】';
/** 帮助文案里的参数写成 [序号] / <路径>，用户照抄会带括号——只在首尾是同一对时剥一层，不动路径自带的括号。 */
function normalizeArg(arg) {
    const trimmed = arg.trim();
    if (trimmed.length < 3)
        return trimmed;
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    return ARG_OPEN.includes(first) && ARG_CLOSE.includes(last) ? trimmed.slice(1, -1).trim() : trimmed;
}
export const SILENT_DEFAULT_MINUTES = 30;
export const SILENT_MAX_MINUTES = 24 * 60;
async function cmdSilent(ctx, chatId, arg) {
    const trimmed = normalizeArg(arg);
    const settings = ctx.registry.getSettings(chatId);
    if (trimmed === '') {
        if ((settings.silentUntil ?? 0) > ctx.now()) {
            delete settings.silentUntil;
            ctx.registry.saveMappingDebounced();
            ctx.log('info', 'slash /silent lifted early for ' + chatId);
            await ctx.send(chatId, '🔔 已解除静音，恢复正常响应。');
            return;
        }
        const until = ctx.now() + SILENT_DEFAULT_MINUTES * 60_000;
        settings.silentUntil = until;
        ctx.registry.saveMappingDebounced();
        ctx.log('info', 'slash /silent (default ' + SILENT_DEFAULT_MINUTES + 'm) for ' + chatId);
        await ctx.send(chatId, `🔇 已静音 ${SILENT_DEFAULT_MINUTES} 分钟（至 ${formatTimestamp(until)}）：期间普通消息会攒成留言、到期按原时间补投，斜杠命令不受影响。再次 /silent 可提前解除。`);
        return;
    }
    const minutes = Number(trimmed);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > SILENT_MAX_MINUTES) {
        await ctx.send(chatId, `❌ 分钟数无效：${trimmed}（有效范围 1–${SILENT_MAX_MINUTES}）。\n用法：/silent [分钟] 临时免打扰（默认 ${SILENT_DEFAULT_MINUTES} 分钟）；/silent 提前解除。`);
        return;
    }
    const until = ctx.now() + minutes * 60_000;
    settings.silentUntil = until;
    ctx.registry.saveMappingDebounced();
    ctx.log('info', 'slash /silent (' + minutes + 'm) for ' + chatId);
    await ctx.send(chatId, `🔇 已静音 ${minutes} 分钟（至 ${formatTimestamp(until)}）：期间普通消息会攒成留言、到期按原时间补投，斜杠命令不受影响。再次 /silent 可提前解除。`);
}
function formatInitiativeClock(ts) {
    const d = new Date(ts);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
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
    const lines = entries.map(entry => formatInitiativeClock(entry.ts) + ' ' + entry.chatId + ' · ' + entry.text.replace(/\s+/g, ' ').slice(0, 60)
        + (entry.nextAt > 0 ? '（下次不早于 ' + formatInitiativeClock(entry.nextAt) + '）' : ''));
    await ctx.send(chatId, '最近主动开口：\n' + lines.join('\n'));
}
const PENDING_SELECTION_TTL_MS = 5 * 60_000;
function setPendingSelection(ctx, chatId, value) {
    const settings = ctx.registry.getSettings(chatId);
    if (value === undefined)
        delete settings.pendingSelection;
    else
        settings.pendingSelection = value;
}
async function resolveNumericSelection(ctx, chatId, kind, arg, command) {
    if (!/^\d+$/.test(arg.trim()))
        return undefined;
    const settings = ctx.registry.getSettings(chatId);
    const pending = settings.pendingSelection;
    if (pending === undefined || pending.kind !== kind)
        return undefined;
    if (ctx.now() - pending.createdAt > PENDING_SELECTION_TTL_MS) {
        delete settings.pendingSelection;
        await ctx.send(chatId, `❌ 序号选择已过期，请重新执行 ${command} 查看。`);
        return null;
    }
    const item = pending.items[Number(arg.trim()) - 1];
    if (item === undefined) {
        await ctx.send(chatId, `❌ 序号越界，请回复 ${command} 重新查看列表。`);
        return null;
    }
    delete settings.pendingSelection;
    return { payload: item.payload, phase: pending.phase, provider: pending.provider };
}
function safeModel(getter, ctx, label) {
    try {
        return getter();
    }
    catch (error) {
        ctx.log('debug', label + ' failed: ' + describeError(error));
        return undefined;
    }
}
const safeDefaultModel = (ctx) => safeModel(() => ctx.host.defaultModel?.currentSelection(), ctx, 'currentSelection');
const safeChatModel = (session, ctx) => safeModel(() => session?.agent.model.current(), ctx, 'model.current');
const modelLabel = (model) => (model !== undefined ? model.provider + '/' + model.model : '（未设置）');
async function sendModelPickList(ctx, chatId, provider) {
    let models;
    try {
        models = (await ctx.host.llmCatalog?.listModels(provider)) ?? [];
    }
    catch (error) {
        ctx.log('warn', 'listModels failed for ' + provider + ': ' + describeError(error));
        await ctx.send(chatId, `❌ 无法列出 ${provider} 的模型，请重新执行 /model 查看。`);
        return;
    }
    const shown = models.slice(0, 10);
    if (shown.length === 0) {
        await ctx.send(chatId, `（${provider} 下没有可用模型，请重新执行 /model 查看。）`);
        return;
    }
    setPendingSelection(ctx, chatId, { kind: 'model', phase: 'models', provider, items: shown.map(m => ({ label: m.id, payload: m.id })), createdAt: ctx.now() });
    await ctx.send(chatId, `模型列表（${provider}）：\n` + shown.map((m, i) => `${i + 1}. ${m.id}`).join('\n') + '\n回复 /model <序号> 切换当前会话模型。');
}
async function cmdModel(ctx, chatId, arg) {
    const session = ctx.registry.getSession(chatId);
    if (arg === '') {
        let out = '当前模型：' + modelLabel(safeChatModel(session, ctx) ?? safeDefaultModel(ctx));
        const providerIds = [];
        try {
            for (const provider of (ctx.host.llmCatalog?.listProviders() ?? []).slice(0, 6)) {
                providerIds.push(provider.id);
                try {
                    const models = (await ctx.host.llmCatalog?.listModels(provider.id)) ?? [];
                    out += '\n' + provider.id + ': ' + models.slice(0, 10).map(m => m.id).join(', ');
                }
                catch (error) {
                    out += '\n' + provider.id + ': （列表不可用）';
                    ctx.log('warn', 'listModels failed for ' + provider.id + ': ' + describeError(error));
                }
            }
        }
        catch (error) {
            out += '\n（模型列表不可用）';
            ctx.log('warn', 'listProviders failed: ' + describeError(error));
        }
        if (providerIds.length > 0) {
            out += '\n可选来源：\n' + providerIds.map((id, i) => `${i + 1}. ${id}`).join('\n') + '\n回复 /model <序号> 查看该来源的模型。';
            setPendingSelection(ctx, chatId, { kind: 'model', phase: 'providers', items: providerIds.map(id => ({ label: id, payload: id })), createdAt: ctx.now() });
        }
        await ctx.send(chatId, out);
        return;
    }
    const picked = await resolveNumericSelection(ctx, chatId, 'model', arg, '/model');
    if (picked === null)
        return;
    if (picked !== undefined) {
        if (picked.phase === 'providers') {
            await sendModelPickList(ctx, chatId, picked.payload);
            return;
        }
        if (picked.phase === 'models' && picked.provider !== undefined)
            arg = picked.provider + ' ' + picked.payload;
    }
    const first = arg.split(/\s+/, 1)[0] ?? '';
    const toDefault = first === '--default';
    const rest = toDefault ? arg.slice(first.length).trim() : arg;
    const matched = /^(\S+)[\s/]+(\S+)$/.exec(rest);
    if (matched === null) {
        await ctx.send(chatId, '❌ 参数不完整或无法识别。\n用法：/model <provider> <model> 切换当前会话；/model --default <provider> <model> 修改部署默认');
        return;
    }
    const provider = matched[1];
    const model = matched[2];
    try {
        const models = (await ctx.host.llmCatalog?.listModels(provider)) ?? [];
        if (models.length > 0 && !models.some(x => x.id === model)) {
            await ctx.send(chatId, `❌ ${provider} 下没有模型 ${model}。可用：` + models.slice(0, 10).map(x => x.id).join(', ') + '\n用法：/model <provider> <model> 切换；/model 查看序号列表');
            return;
        }
    }
    catch (error) {
        ctx.log('debug', 'model switch precheck failed for ' + provider + ': ' + describeError(error));
    }
    const next = { provider, model };
    if (toDefault) {
        const defaultModel = ctx.host.defaultModel;
        if (defaultModel === undefined) {
            await ctx.send(chatId, '❌ 当前宿主没有提供部署默认模型接口，默认模型没改');
            return;
        }
        try {
            await defaultModel.saveSelection(next);
        }
        catch (error) {
            ctx.log('warn', 'saveSelection failed: ' + describeError(error));
            await ctx.send(chatId, '❌ 修改部署默认模型失败：' + describeError(error));
            return;
        }
        await ctx.send(chatId, `✅ 已修改部署默认模型：${provider}/${model}（下一步生效）`);
        return;
    }
    if (session === undefined || safeChatModel(session, ctx) === undefined) {
        await ctx.send(chatId, '❌ 当前会话不可用，模型没切换');
        return;
    }
    session.agent.model.select(next);
    await ctx.send(chatId, `✅ 已切换当前会话模型：${provider}/${model}（下一步生效）`);
}
async function cmdWorkspace(ctx, chatId, arg) {
    arg = normalizeArg(arg);
    const workspaces = ctx.host.workspaceRegistry;
    if (arg === '') {
        setPendingSelection(ctx, chatId, undefined);
        const cwd = ctx.registry.effectiveCwd(chatId);
        let suffix = '';
        try {
            const workspace = await workspaces?.resolveByPath(cwd);
            suffix = workspace !== undefined ? `（工作区 ${workspace.id}，${workspace.sessionIds.length} 个会话）` : '（无 workspace 记录）';
        }
        catch (error) {
            ctx.log('debug', 'resolveByPath failed: ' + describeError(error));
        }
        let out = `当前工作目录：${cwd} ${suffix}\n用法：/workspace <目录路径> 切换；/workspace list 列出全部`;
        try {
            const list = workspaces?.list?.() ?? [];
            if (list.length > 0) {
                let cwdReal = cwd;
                try {
                    cwdReal = await realpath(cwd);
                }
                catch { /* 目录不存在时按原值标当前 */ }
                out += '\n工作区列表：\n' + list.map((item, i) => `${i + 1}. ${item.path}（${item.sessionIds.length} 会话）${item.path === cwd || item.path === cwdReal ? ' ← 当前' : ''}`).join('\n');
                out += '\n回复 /workspace <序号> 切换。';
                setPendingSelection(ctx, chatId, { kind: 'workspace', items: list.map(item => ({ label: item.path, payload: item.path })), createdAt: ctx.now() });
            }
        }
        catch (error) {
            ctx.log('debug', 'workspace list failed: ' + describeError(error));
        }
        await ctx.send(chatId, out);
        return;
    }
    if (arg === 'list') {
        try {
            const list = workspaces?.list?.() ?? [];
            if (list.length === 0) {
                await ctx.send(chatId, '（没有任何 workspace 记录）');
                return;
            }
            await ctx.send(chatId, list.map(item => `${item.id}  ${item.path}（${item.sessionIds.length} 会话）`).join('\n'));
        }
        catch (error) {
            ctx.log('debug', 'workspace list failed: ' + describeError(error));
            await ctx.send(chatId, '❌ 无法列出工作区。\n发 /workspace 查看当前工作目录。');
        }
        return;
    }
    // 切换会 resetChat 打断运行中回合；只读的裸查看/list 在上方不受忙限制，pending 不能被忙拒消费。
    if (ctx.turn.isBusy(chatId)) {
        await ctx.send(chatId, '当前正在生成回复，请先 /stop 再切换工作区。');
        return;
    }
    const picked = await resolveNumericSelection(ctx, chatId, 'workspace', arg, '/workspace');
    if (picked === null)
        return;
    if (picked !== undefined)
        arg = picked.payload;
    try {
        const path = await realpath(arg);
        const info = await stat(path);
        if (!info.isDirectory()) {
            await ctx.send(chatId, `❌ 不是目录：${arg}\n发 /workspace 查看编号列表，或发 /workspace list 查看全部。`);
            return;
        }
        const hadChat = ctx.registry.getSession(chatId) !== undefined;
        ctx.registry.getSettings(chatId).workspacePath = path;
        ctx.registry.noteWorkspaceOverride(chatId);
        ctx.registry.saveMappingDebounced();
        if (hadChat)
            await resetSession(ctx, chatId, false);
        await ctx.send(chatId, `✅ 工作区已切换：${path}\n下一条消息将使用新工作区（新会话）。`);
        ctx.log('info', 'workspace switch for ' + chatId + ' -> ' + path);
    }
    catch (error) {
        ctx.log('debug', 'workspace switch failed: ' + describeError(error));
        await ctx.send(chatId, `❌ 目录无效或不可访问：${arg}\n发 /workspace 查看编号列表，或发 /workspace list 查看全部。`);
    }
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
    let wsSuffix = '';
    try {
        const workspace = await ctx.host.workspaceRegistry?.resolveByPath(cwd);
        wsSuffix = workspace !== undefined ? `（工作区 ${workspace.id}，${workspace.sessionIds.length} 个会话）` : '（无 workspace 记录）';
    }
    catch (error) {
        ctx.log('debug', 'resolveByPath failed: ' + describeError(error));
    }
    const interim = settings.interimOverride;
    const modeLabel = interim !== undefined
        ? (interim ? 'interim（合并卡片）' : 'instant（逐条即时）') + '（/mode 覆盖）'
        : (ctx.config.interimMessages ? 'interim（合并卡片）' : 'instant（逐条即时）') + '（全局配置）';
    const agentState = session !== undefined
        ? 'busy=' + ctx.turn.isBusy(chatId) + ' role=' + (ctx.turn.activeTurnRole(chatId) ?? '-')
        : '（未建立会话）';
    await ctx.send(chatId, 'chat    : ' + chatId + '\nsession : ' + (sessionId ?? '（未建立会话）')
        + '\npreset  : ' + preset + '\nmodel   : ' + modelLabel(safeChatModel(session, ctx) ?? safeDefaultModel(ctx))
        + '\ncwd     : ' + cwd + ' ' + wsSuffix + '\n出站     : ' + modeLabel + '\nagent   : ' + agentState
        + '\n可切回   : ' + ctx.registry.switchableSessions(chatId).length + ' 条历史会话（/session 查看列表）');
}
async function cmdDoctor(ctx, chatId, arg) {
    const trimmed = arg.trim();
    const health = ctx.host.health;
    const exportMatch = /^export(\s+(\S+))?$/.exec(trimmed);
    if (exportMatch !== null) {
        const triggerRef = exportMatch[2];
        if (triggerRef !== undefined && !isFailureRef(triggerRef)) {
            await ctx.send(chatId, '⚠️ 参考号格式不正确：' + triggerRef + '\n用法：/doctor（体检摘要）或 /doctor export [参考号]（导出脱敏诊断包；参考号形如 MF-xxx / QQ-CONN-xxx，省略时自动使用最近一次故障的参考号）。');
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
        await ctx.send(chatId, '用法：/doctor（体检摘要）或 /doctor export [参考号]（导出脱敏诊断包）。');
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
async function cmdMode(ctx, chatId, arg) {
    const value = arg.trim().toLowerCase();
    const settings = ctx.registry.getSettings(chatId);
    const label = () => ((settings.interimOverride ?? ctx.config.interimMessages === true) ? 'interim（合并卡片）' : 'instant（逐条即时）');
    if (value === '' || value === 'status' || value === 'view') {
        const suffix = settings.interimOverride !== undefined ? '（/mode 覆盖）' : '（全局配置）';
        await ctx.send(chatId, `当前出站模式：${label()}${suffix}\n用法：/mode interim|instant 切换；/mode 查看`);
        return;
    }
    if (value === 'interim' || value === 'on' || value === 'merge') {
        settings.interimOverride = true;
        ctx.registry.saveMappingDebounced();
        await ctx.send(chatId, '✅ 出站模式已切换为 interim（合并卡片）。下一条回复生效。');
        return;
    }
    if (value === 'instant' || value === 'off' || value === 'direct') {
        settings.interimOverride = false;
        ctx.registry.saveMappingDebounced();
        await ctx.send(chatId, '✅ 出站模式已切换为 instant（逐条即时）。下一条回复生效。');
        return;
    }
    await ctx.send(chatId, `❌ 无法识别的出站模式：${arg.trim()}\n当前生效：${label()}\n用法：/mode interim|instant 切换；/mode 查看当前`);
}
async function cmdRetry(ctx, chatId) {
    const result = await ctx.turn.retry(chatId);
    if (result === undefined) {
        await ctx.send(chatId, '没有可重试的上一条消息。\n先发送一条消息，之后才能 /retry。');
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
        delete settings.pendingImageRef;
        const before = settings.lastImagePath;
        try {
            const resolved = await ctx.media.resolve(pending, async (kind, file) => {
                if (kind !== 'image')
                    return undefined;
                const got = await ctx.connection.callApi('get_image', { file });
                return { url: got?.url, file: got?.file };
            });
            if (resolved !== undefined && resolved.kind === 'image')
                settings.lastImagePath = resolved.path;
        }
        catch (error) {
            ctx.log('debug', 'pending image resolve failed: ' + describeError(error));
        }
        const after = settings.lastImagePath;
        if (after === undefined || after === '' || after === before) {
            await ctx.send(chatId, '❌ 图片还没处理完，稍等一下再 /ocr，或重新发一张。');
            return;
        }
    }
    const path = settings.lastImagePath;
    if (path === undefined || path === '') {
        await ctx.send(chatId, '请先在对话里发一张图片，再 /ocr。');
        return;
    }
    let image;
    try {
        image = await fileToBase64(path, { maxBytes: ctx.config.outboundImageMaxBytes ?? 8 * 1024 * 1024, allowedRoots: [ctx.media.dir] });
    }
    catch (error) {
        ctx.log('warn', 'ocr image read failed: ' + describeError(error));
        await ctx.send(chatId, `❌ 读取图片失败：${describeError(error)}\n请重新发送图片后再 /ocr。`);
        return;
    }
    let lines;
    try {
        const data = await ctx.connection.callApi('ocr_image', { image });
        lines = (Array.isArray(data?.texts) ? data.texts.map(item => item.text ?? '').filter(text => text !== '') : []).join('\n');
    }
    catch (error) {
        ctx.log('warn', 'ocr_image failed: ' + describeError(error));
        await ctx.send(chatId, `❌ OCR 失败：${describeError(error)}\n请稍后重试，或重新发送图片后再 /ocr。`);
        return;
    }
    if (lines.trim() === '') {
        await ctx.send(chatId, 'OCR 未识别到文本。');
        return;
    }
    await ctx.send(chatId, 'OCR 结果：\n' + lines);
}
async function listPresets(dshHome, log) {
    if (dshHome === undefined || dshHome === '')
        return [];
    const root = join(dshHome, '.agent-presets');
    try {
        const out = [];
        for (const entry of await readdir(root, { withFileTypes: true })) {
            if (!entry.isDirectory())
                continue;
            let label = entry.name;
            try {
                const matched = /^name\s*:\s*(.+?)\s*$/m.exec(await readFile(join(root, entry.name, 'preset.yml'), 'utf8'));
                if (matched !== null && matched[1].trim() !== '')
                    label = matched[1].trim();
            }
            catch { /* 没有 preset.yml 用目录名 */ }
            out.push(entry.name + (label !== entry.name ? '（' + label + '）' : ''));
        }
        return out.sort();
    }
    catch (error) {
        log('debug', 'preset enumeration failed: ' + describeError(error));
        return [];
    }
}
async function cmdPreset(ctx, chatId, arg) {
    arg = normalizeArg(arg);
    const listed = await listPresets(ctx.host.dshHome, ctx.log);
    const settings = ctx.registry.getSettings(chatId);
    if (arg.trim() === '') {
        const current = settings.presetOverride ?? await ctx.registry.resolvePresetId(chatId) ?? ctx.host.agentPresets?.defaultId;
        let out = '当前预设：' + (current ?? '（未记录）') + (settings.presetOverride !== undefined ? '（/preset 覆盖）' : '');
        if (listed.length > 0) {
            out += '\n可用预设：\n' + listed.map((item, i) => `${i + 1}. ${item}`).join('\n');
            setPendingSelection(ctx, chatId, { kind: 'preset', items: listed.map(item => ({ label: item, payload: item.split('（')[0] })), createdAt: ctx.now() });
        }
        out += '\n用法：/preset <id> 切换（重建会话）；/preset 查看';
        if (listed.length > 0)
            out += '\n回复 /preset <序号> 切换。';
        await ctx.send(chatId, out);
        return;
    }
    // 切换会重建会话；裸查看（上方）忙时仍可用，这里只拦切换且不动 pending/设置。
    if (ctx.turn.isBusy(chatId)) {
        await ctx.send(chatId, '当前正在生成回复，请先 /stop 再切换预设。');
        return;
    }
    const picked = await resolveNumericSelection(ctx, chatId, 'preset', arg, '/preset');
    if (picked === null)
        return;
    if (picked !== undefined)
        arg = picked.payload;
    const id = arg.trim();
    if (ctx.host.agentPresets === undefined) {
        await ctx.send(chatId, '❌ 当前宿主未提供 agentPresets 服务。');
        return;
    }
    let resolvedId;
    try {
        resolvedId = (await ctx.host.agentPresets.resolve(id)).id;
    }
    catch (error) {
        ctx.log('debug', 'preset resolve failed: ' + describeError(error));
        await ctx.send(chatId, '❌ 预设不存在：' + id + (listed.length > 0 ? '\n可用：' + listed.join(', ') : '\n（未枚举到可用预设列表）') + '\n用法：/preset <id|序号> 切换（重建会话）；发 /preset 查看当前与可用列表。');
        return;
    }
    settings.presetOverride = resolvedId;
    if (ctx.registry.getSession(chatId) !== undefined)
        await resetSession(ctx, chatId, false);
    ctx.log('info', 'preset switch for ' + chatId + ' -> ' + resolvedId);
    await ctx.send(chatId, `✅ 预设已切换：${resolvedId}\n下一条消息将重建会话并按新预设运行。`);
}
export const SESSION_PREVIEW_MAX_CHARS = 40;
const SESSION_PREVIEW_EVENT_PREFIX = 24;
const PREVIEW_NO_CONTENT = '（无对话内容）';
const PREVIEW_UNREADABLE = '（内容不可读）';
export function isRealUserMessageSource(source) {
    return typeof source === 'object' && source !== null && (source.kind === 'user' || source.kind === 'plugin:bot');
}
export function truncatePreview(text, maxLength) {
    if (maxLength <= 0)
        return '';
    const chars = Array.from(text);
    return chars.length <= maxLength ? text : chars.slice(0, maxLength - 1).join('') + '…';
}
function unwrapUserMessageText(text) {
    const plain = parsePlainEnvelope(text);
    if (plain !== null)
        return plain.body;
    let rest = text.startsWith(RESTRICTED_PREFIX) ? text.slice(RESTRICTED_PREFIX.length) : text;
    const open = /<msg\b[^>]*>/.exec(rest);
    const closeStart = rest.lastIndexOf('</msg>');
    if (open !== null && closeStart > open.index)
        rest = rest.slice(open.index + open[0].length, closeStart);
    return rest.trim();
}
export function sessionPreviewFromEvents(events, maxLength = SESSION_PREVIEW_MAX_CHARS) {
    let fallback = '';
    for (const event of events) {
        if (event === null || typeof event !== 'object' || event.type !== 'user/message')
            continue;
        const content = event.data?.content;
        if (!Array.isArray(content))
            continue;
        const parts = [];
        for (const block of content) {
            if (block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string')
                parts.push(block.text);
        }
        const text = unwrapUserMessageText(parts.join('')).replace(/\s+/g, ' ').trim();
        if (text === '')
            continue;
        const source = event.data?.source;
        if (isRealUserMessageSource(source))
            return truncatePreview(text, maxLength);
        if (fallback === '')
            fallback = text;
    }
    return fallback === '' ? '' : truncatePreview(fallback, maxLength);
}
export function shortSessionId(id) {
    return id.length <= 20 ? id : id.slice(0, 8) + '…' + id.slice(-8);
}
async function sessionPreviewFor(ctx, sessionId) {
    const persistence = ctx.host.sessionPersistence;
    if (persistence === undefined)
        return { createdAt: undefined, text: '' };
    let handle;
    try {
        handle = await persistence.open(makeSessionId(sessionId), 'read');
        const prefix = await handle.read(0, SESSION_PREVIEW_EVENT_PREFIX);
        const createdAt = typeof handle.header?.createdAt === 'number' && Number.isFinite(handle.header.createdAt) && handle.header.createdAt > 0 ? handle.header.createdAt : undefined;
        return { createdAt, text: sessionPreviewFromEvents(prefix.events) };
    }
    catch (error) {
        ctx.log('warn', 'session preview read failed for ' + sessionId + ' (the list still renders): ' + describeError(error));
        return undefined;
    }
    finally {
        if (handle !== undefined) {
            try {
                await handle.close();
            }
            catch (closeError) {
                ctx.log('debug', 'session preview handle close failed for ' + sessionId + ': ' + describeError(closeError));
            }
        }
    }
}
function formatTimestamp(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
async function cmdSession(ctx, chatId, arg) {
    arg = normalizeArg(arg);
    const registry = ctx.registry;
    if (arg.trim() === '') {
        await registry.pruneMissingSessions();
        const listed = registry.switchableSessions(chatId);
        const current = registry.getSession(chatId)?.sessionId ?? await registry.sessionIdFromMapping(chatId);
        const brokenCount = registry.brokenSessionCount();
        if (listed.length === 0) {
            let empty = '当前 session：' + (current ?? '（未建立会话）') + '\n（该会话没有可切回的历史会话）';
            if (brokenCount > 0)
                empty += '\n⚠️ 另有 ' + brokenCount + ' 个损坏会话已隔离（不可切回）。';
            empty += '\n用法：/session <序号> 切回；/new、/workspace、/preset 切换下来的旧会话会进入列表。';
            await ctx.send(chatId, empty);
            return;
        }
        let dropped = 0;
        const lines = await Promise.all(listed.map(async (entry, index) => {
            const preview = await sessionPreviewFor(ctx, entry.id);
            if (preview === undefined && registry.dropSwitchable(chatId, entry.id))
                dropped += 1;
            const text = preview === undefined ? PREVIEW_UNREADABLE : (preview.text !== '' ? preview.text : PREVIEW_NO_CONTENT);
            const created = preview?.createdAt !== undefined ? formatTimestamp(preview.createdAt) + ' 建立 · ' : '';
            return `${index + 1}. ${text}（${created}${formatTimestamp(entry.retiredAt)} 退休 · ${shortSessionId(entry.id)}）`;
        }));
        let out = '当前 session：' + (current ?? '（未建立会话）') + '\n可切回历史会话：\n' + lines.join('\n');
        if (brokenCount > 0)
            out += '\n⚠️ 另有 ' + brokenCount + ' 个损坏会话已隔离（不可切回）。';
        if (dropped > 0)
            out += '\n（已清理 ' + dropped + ' 条不可读的历史会话）';
        out += '\n回复 /session <序号> 切回（当前会话会进入列表，可来回切换）。';
        setPendingSelection(ctx, chatId, { kind: 'session', items: listed.map(entry => ({ label: entry.id, payload: entry.id })), createdAt: ctx.now() });
        await ctx.send(chatId, out);
        return;
    }
    // 忙判断前移：先拒切换且不消费序号快照（/stop 后同一序号可直接切）；切回失败时 chat 本身仍在生成的情况仍由下方 busy 分支兜底。
    if (ctx.turn.isBusy(chatId)) {
        await ctx.send(chatId, '当前正在生成回复，请先 /stop 再切换会话。');
        return;
    }
    const picked = await resolveNumericSelection(ctx, chatId, 'session', arg, '/session');
    if (picked === null)
        return;
    if (picked === undefined) {
        await ctx.send(chatId, '用法：/session 查看可切回会话；/session <序号> 切回。');
        return;
    }
    const outcome = await registry.switchSession(chatId, picked.payload);
    if (outcome.ok) {
        await ctx.send(chatId, `✅ 已切回历史会话：${outcome.sessionId}\n（原会话已进入可切回列表，发 /session 查看；下一条消息继续该会话的历史上下文。）`);
        return;
    }
    switch (outcome.reason) {
        case 'busy':
            await ctx.send(chatId, '当前正在生成回复，请先 /stop 再切换会话。');
            return;
        case 'target-running':
            await ctx.send(chatId, '❌ 目标会话正在生成回复，当前会话未切换；请稍后再试。');
            return;
        case 'occupied':
            await ctx.send(chatId, '❌ 目标会话正被另一个实例占用，当前会话未切换；稍后重试即可（不需要 /stop）。');
            return;
        case 'not-switchable':
            await ctx.send(chatId, '❌ 该序号对应的会话不在当前会话的可切回列表中。发 /session 重新查看。');
            return;
        case 'broken':
            registry.dropSwitchable(chatId, picked.payload);
            await ctx.send(chatId, '❌ 该历史会话已损坏，无法切回，已从可切回列表移除。\n发 /session 查看其他可切回会话。');
            return;
        case 'missing':
            await ctx.send(chatId, '❌ 目标会话已从磁盘消失，已从可切回列表清理。\n当前会话未变；发 /session 重新查看。');
            return;
        default: await ctx.send(chatId, '❌ 切回历史会话失败：' + outcome.message + '\n当前会话未变，可稍后重试；发 /session 重新查看。');
    }
}
/** 宿主命令回包兼容两种形状：裸 `{kind,text}` 与 `{commandId,result:{kind,text}}` 包装。 */
function unwrapHostCommand(executed) {
    if (executed === undefined || executed === null || typeof executed !== 'object')
        return undefined;
    const record = executed;
    const inner = record.result !== undefined && record.result !== null && typeof record.result === 'object' ? record.result : record;
    return { ...(typeof inner.kind === 'string' ? { kind: inner.kind } : {}), ...(typeof inner.text === 'string' ? { text: inner.text } : {}) };
}
async function cmdPlan(ctx, chatId, arg) {
    const session = ctx.registry.getSession(chatId);
    if (session === undefined) {
        await ctx.send(chatId, '请先发一条消息建立会话，再 /plan。');
        return;
    }
    const commands = ctx.host.commands;
    if (commands === undefined) {
        await ctx.send(chatId, '❌ 宿主未提供 commands 服务，无法切换计划模式。');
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
        await ctx.send(chatId, '❌ 计划模式切换失败：' + describeError(error) + '\n可稍后重试；发 /plan 查看当前计划模式状态。');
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
async function cmdPermission(ctx, chatId, arg) {
    if (ctx.registry.getSession(chatId) === undefined) {
        await ctx.send(chatId, '请先发一条消息建立会话，再 /permission。');
        return;
    }
    const commands = ctx.host.commands;
    if (commands === undefined) {
        await ctx.send(chatId, '❌ 宿主未提供 commands 服务，无法切换权限预设。');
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
async function cmdGoal(ctx, chatId, arg) {
    const settings = ctx.registry.getSettings(chatId);
    const value = arg.trim();
    if (value === '') {
        await ctx.send(chatId, '当前目标：' + (settings.goal !== undefined && settings.goal !== '' ? '\n' + settings.goal : '（未设置）') + '\n用法：/goal <目标> 设置/更新；/goal clear 清除');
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
