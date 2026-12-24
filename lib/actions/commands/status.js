import { describeError } from '../../chat/index.js';
import { failureRefSuffix, isFailureRef } from '../../shared/ref.js';
import { modelLabel, safeChatModel, safeDefaultModel } from './model.js';
import { modeLabel } from './mode.js';
import { workspaceSuffix } from './workspace.js';
export async function cmdId(ctx, chatId) {
    const sessionId = ctx.registry.getSession(chatId)?.sessionId ?? await ctx.registry.sessionIdFromMapping(chatId);
    await ctx.send(chatId, '🆔 chat：' + chatId + '\n💬 session：' + (sessionId ?? '（未建立会话，下一条消息创建）') + '\n📁 cwd：' + ctx.registry.effectiveCwd(chatId));
}
export async function cmdVer(ctx, chatId) {
    const info = ctx.host.pluginInfo?.() ?? {};
    await ctx.send(chatId, '🏷️ ' + (info.name ?? 'dsh-lingyu-bot') + ' v' + (info.version ?? '?') + (info.commit !== undefined && info.commit !== '' ? ' (' + info.commit + ')' : ''));
}
export async function cmdStatus(ctx, chatId) {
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
export async function cmdDoctor(ctx, chatId, arg) {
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
