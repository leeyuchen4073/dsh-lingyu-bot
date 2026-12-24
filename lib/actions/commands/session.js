import { buildGreetingPrompt, describeError, resolveNoticeText } from '../../chat/index.js';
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
