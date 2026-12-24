import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { buildGreetingPrompt, buildPlainDirectHeader, buildPlainGroupHeader, describeError, parseTarget, resolveNoticeText, STEER_ACCEPTED_NOTICE, wrapPlainMessage, wrapUserMessage, } from '../../chat/index.js';
import { failureRefSuffix } from '../../shared/ref.js';
import { formatLocalClock } from '../../shared/clock.js';
import { DEFAULT_NOTICE_TEXTS } from '../../shared/notice-texts.js';
import { normalizeArg } from './selection.js';
export const NEW_SESSION_NOTICE = DEFAULT_NOTICE_TEXTS.newSession;
export async function resetSession(ctx, chatId, withTail) {
    const useTail = withTail && ctx.config.chatTailsEnabled !== false && ctx.tails !== undefined;
    const tail = useTail ? await ctx.tails.read(chatId) : [];
    await ctx.registry.resetChat(chatId);
    const settings = ctx.registry.getSettings(chatId);
    delete settings.pendingSelection;
    delete settings.lastRetryText;
    delete settings.lastRetryRole;
    if (withTail && ctx.tails !== undefined)
        ctx.tails.drop(chatId);
    if (withTail && ctx.config.newSessionGreeting !== false) {
        void ctx.turn.dispatch(chatId, { text: buildGreetingPrompt(tail), role: 'member', userMessage: false, recordTail: false })
            .catch(error => { ctx.log('warn', '问候回合分发失败: ' + describeError(error)); });
    }
    const notice = resolveNoticeText(ctx.config.notices?.newSession, NEW_SESSION_NOTICE);
    if (notice !== null)
        await ctx.send(chatId, notice);
}
function sessionLabel(id) {
    const dot = id.lastIndexOf('.');
    return dot >= 0 ? id.slice(dot + 1) : '初始会话';
}
export async function cmdSession(ctx, chatId, arg) {
    arg = normalizeArg(arg);
    const registry = ctx.registry;
    if (arg.trim() === '') {
        const listed = await registry.historySessions(chatId);
        const current = registry.getSession(chatId)?.sessionId ?? await registry.sessionIdFromMapping(chatId);
        if (listed.length === 0) {
            await ctx.send(chatId, '💬 当前 session：' + (current ?? '（未建立会话）') + '\n\n（该会话没有可切回的历史会话）\n\n💞 用法：/session <序号> 切回；/new、/workspace、/preset 切下的旧会话会进列表');
            return;
        }
        const lines = listed.map((entry, index) => {
            const created = formatLocalClock(new Date(entry.createdAt));
            return `${index + 1}. ${entry.id}\n   📆 建立：${created}`;
        });
        const out = '💬 当前 session：' + (current ?? '（未建立会话）') + '\n\n📜 历史会话：\n\n' + lines.join('\n\n') + '\n\n💞 回复 /session <序号> 切换';
        await ctx.send(chatId, out);
        return;
    }
    if (ctx.turn.isBusy(chatId)) {
        await ctx.send(chatId, '💥 当前正在生成回复，请先 /stop 再切换会话。');
        return;
    }
    const trimmed = arg.trim();
    if (!/^\d+$/.test(trimmed)) {
        await ctx.send(chatId, '💞 用法：/session 查看可切回会话；/session <序号> 切回');
        return;
    }
    const listed = await registry.historySessions(chatId);
    const picked = listed[Number(trimmed) - 1];
    if (picked === undefined) {
        await ctx.send(chatId, '💥 序号越界，请回复 /session 重新查看列表。');
        return;
    }
    const previous = registry.getSession(chatId)?.sessionId ?? await registry.sessionIdFromMapping(chatId);
    const outcome = await registry.switchSession(chatId, picked.id);
    if (outcome.ok) {
        let notice = `💘 已切换历史会话：${sessionLabel(outcome.sessionId)}`;
        if (previous !== undefined && String(previous) !== outcome.sessionId)
            notice += '\n\n💞 使用 /session 1 切回原会话';
        await ctx.send(chatId, notice);
        return;
    }
    switch (outcome.reason) {
        case 'busy':
            await ctx.send(chatId, '💥 当前正在生成回复，请先 /stop 再切换会话。');
            return;
        case 'target-running':
            await ctx.send(chatId, '💥 目标会话正在生成，当前未切换；稍后再试。');
            return;
        case 'occupied':
            await ctx.send(chatId, '💥 目标会话被另一实例占用，当前未切换；稍后重试即可（不用 /stop）。');
            return;
        case 'not-switchable':
            await ctx.send(chatId, '💥 该序号不在可切回列表里。发 /session 重看。');
            return;
        case 'missing':
            await ctx.send(chatId, '💥 目标会话已从磁盘消失。\n当前未变；发 /session 重看。');
            return;
        default: await ctx.send(chatId, '💥 切回历史会话失败：' + outcome.message + '\n当前未变，稍后重试；发 /session 重看。');
    }
}
const STEER_USAGE_HINT = '💡 用法：/steer 后面直接写补充内容（任务运行中追加；没在生成就直接发消息）';
export async function cmdNew(ctx, chatId) {
    if (ctx.turn.isBusy(chatId)) {
        await ctx.send(chatId, '💥 当前正在生成回复，请先 /stop 再开启新会话。');
        return;
    }
    ctx.log('info', 'slash /new for ' + chatId);
    await resetSession(ctx, chatId, true);
}
export async function cmdStop(ctx, chatId) {
    const running = ctx.turn.isBusy(chatId);
    await ctx.turn.stop(chatId);
    await ctx.send(chatId, running ? '⏹ 已停止生成。' : '当前没有正在进行的生成。');
}
export async function cmdSteer(ctx, chatId, arg, sender) {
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
export async function cmdRetry(ctx, chatId) {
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
