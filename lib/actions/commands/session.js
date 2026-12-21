import { SessionId as makeSessionId } from '@deepseek-ai/dsh-session';
import { buildGreetingPrompt, describeError, parsePlainEnvelope, resolveNoticeText, RESTRICTED_PREFIX } from '../../chat/index.js';
import { formatLocalClock } from '../../shared/clock.js';
import { DEFAULT_NOTICE_TEXTS } from '../../shared/notice-texts.js';
import { normalizeArg, resolveNumericSelection, setPendingSelection } from './selection.js';
export const NEW_SESSION_NOTICE = DEFAULT_NOTICE_TEXTS.newSession;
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
export async function resetSession(ctx, chatId, withTail) {
    const useTail = withTail && ctx.config.chatTailsEnabled !== false && ctx.tails !== undefined;
    const tail = useTail ? await ctx.tails.read(chatId) : [];
    await ctx.registry.resetChat(chatId);
    if (useTail) {
        ctx.tails.drop(chatId);
        if (ctx.config.newSessionGreeting !== false) {
            void ctx.turn.dispatch(chatId, { text: buildGreetingPrompt(tail), role: 'member', userMessage: false, recordTail: false })
                .catch(error => { ctx.log('warn', '问候回合分发失败: ' + describeError(error)); });
        }
    }
    const notice = resolveNoticeText(ctx.config.notices?.newSession, NEW_SESSION_NOTICE);
    if (notice !== null)
        await ctx.send(chatId, notice);
}
export async function cmdSession(ctx, chatId, arg) {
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
            empty += '\n用法：/session <序号> 切回；/new、/workspace、/preset 切下的旧会话会进列表。';
            await ctx.send(chatId, empty);
            return;
        }
        let dropped = 0;
        const lines = await Promise.all(listed.map(async (entry, index) => {
            const preview = await sessionPreviewFor(ctx, entry.id);
            if (preview === undefined && registry.dropSwitchable(chatId, entry.id))
                dropped += 1;
            const text = preview === undefined ? PREVIEW_UNREADABLE : (preview.text !== '' ? preview.text : PREVIEW_NO_CONTENT);
            const created = preview?.createdAt !== undefined ? formatLocalClock(new Date(preview.createdAt)) + ' 建立 · ' : '';
            return `${index + 1}. ${text}（${created}${formatLocalClock(new Date(entry.retiredAt))} 退休 · ${shortSessionId(entry.id)}）`;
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
            await ctx.send(chatId, '❌ 目标会话正在生成，当前未切换；稍后再试。');
            return;
        case 'occupied':
            await ctx.send(chatId, '❌ 目标会话被另一实例占用，当前未切换；稍后重试即可（不用 /stop）。');
            return;
        case 'not-switchable':
            await ctx.send(chatId, '❌ 该序号不在可切回列表里。发 /session 重看。');
            return;
        case 'broken':
            registry.dropSwitchable(chatId, picked.payload);
            await ctx.send(chatId, '❌ 该历史会话已损坏，无法切回，已从可切回列表移除。\n发 /session 查看其他可切回会话。');
            return;
        case 'missing':
            await ctx.send(chatId, '❌ 目标会话已从磁盘消失，已从列表清理。\n当前未变；发 /session 重看。');
            return;
        default: await ctx.send(chatId, '❌ 切回历史会话失败：' + outcome.message + '\n当前未变，稍后重试；发 /session 重看。');
    }
}
