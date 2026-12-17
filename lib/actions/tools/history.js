import { displayNameOf, formatClock, parseInbound, parseTarget } from '../../chat/index.js';
import { normalizeMessageSnapshot } from '../../onebot/normalize.js';
import { resolveChat, textOutput } from './shared.js';
function parseHistoryBound(raw, end, label) {
    if (raw === undefined || raw === null)
        return undefined;
    if (typeof raw !== 'string')
        throw new Error('qq_history_search: ' + label + ' 需为日期时间字符串');
    const text = raw.trim();
    if (text === '')
        return undefined;
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(text);
    if (match === null)
        throw new Error('qq_history_search: ' + label + ' 格式应为 YYYY-MM-DD 或 YYYY-MM-DD HH:MM[:SS]（本机时区）');
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hasTime = match[4] !== undefined;
    const hour = hasTime ? Number(match[4]) : end ? 23 : 0;
    const minute = hasTime ? Number(match[5]) : end ? 59 : 0;
    const second = hasTime ? (match[6] !== undefined ? Number(match[6]) : end ? 59 : 0) : end ? 59 : 0;
    const date = new Date(year, month - 1, day, hour, minute, second, end ? 999 : 0);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day || date.getHours() !== hour || date.getMinutes() !== minute || date.getSeconds() !== second) {
        throw new Error('qq_history_search: ' + label + ' 不是有效的日期时间：' + text);
    }
    return date.getTime();
}
export function registerHistoryTools(register, deps, define) {
    register(define({
        name: 'qq_history_search',
        description: '搜索/列出当前会话最近 7 天聊天记录（含群里没 @ 的、已 /new 的）。无条件列最近；关键词空格分隔、全命中、忽略大小写；时间按本机时区含起止；可按发送者筛。',
        parameters: {
            keyword: { type: 'string', description: '关键词，匹配昵称/QQ；空格分隔全命中；省略按其它条件列最近' },
            from: { type: 'string', description: '起始时间（YYYY-MM-DD [HH:MM[:SS]]，含）' },
            to: { type: 'string', description: '结束时间（同上，含；只写日期到当天结束）' },
            sender: { type: 'string', description: '发送者：QQ 精确或昵称包含；省略不筛' },
            chat_id: { type: 'string', description: '会话 private:<QQ> 或 group:<群号>；省略=当前；成员只能搜当前' },
            limit: { type: 'number', description: '条数（1–50，默认 20）' },
            offset: { type: 'number', description: '跳过最新几条匹配（默认 0）' },
        },
        output: textOutput({ type: 'object', additionalProperties: true }, (value) => {
            const result = value;
            const items = Array.isArray(result.items) ? result.items : [];
            if (items.length === 0)
                return '没有找到匹配的聊天记录';
            const group = parseTarget(String(result.chatId ?? ''))?.kind === 'group';
            const lines = items.map(item => {
                const clock = String(item.time ?? '');
                const text = String(item.text ?? '').replace(/\r/g, '');
                if (!group)
                    return '[' + clock + '] ' + text;
                if (item.role === 'assistant')
                    return '[' + clock + '] ' + String(item.nickname ?? '') + '：' + text;
                return '[' + clock + '] ' + String(item.nickname ?? '') + '(' + String(item.user_id ?? '') + ')：' + text;
            });
            if (result.more === true)
                lines.push('（还有更早的匹配，可加 offset 继续翻）');
            return lines.join('\n');
        }),
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const a = args;
            if (a.keyword !== undefined && a.keyword !== null && typeof a.keyword !== 'string')
                throw new Error('qq_history_search: keyword 需为字符串');
            if (a.sender !== undefined && a.sender !== null && typeof a.sender !== 'string')
                throw new Error('qq_history_search: sender 需为字符串');
            const keyword = typeof a.keyword === 'string' ? a.keyword.trim() : '';
            const sender = typeof a.sender === 'string' ? a.sender.trim() : '';
            if (a.limit !== undefined && (typeof a.limit !== 'number' || !Number.isInteger(a.limit) || a.limit < 1 || a.limit > 50))
                throw new Error('qq_history_search: limit 需为整数 1–50');
            if (a.offset !== undefined && (typeof a.offset !== 'number' || !Number.isInteger(a.offset) || a.offset < 0))
                throw new Error('qq_history_search: offset 需为非负整数');
            const from = parseHistoryBound(a.from, false, 'from');
            const to = parseHistoryBound(a.to, true, 'to');
            if (from !== undefined && to !== undefined && from > to)
                throw new Error('qq_history_search: from 不能晚于 to');
            if (deps.history === undefined)
                throw new Error('qq_history_search: 聊天记录未启用');
            const chatId = resolveChat(deps, exec, a.chat_id);
            const result = await deps.history.search(chatId, {
                keyword, sender, limit: a.limit ?? 20, offset: a.offset ?? 0,
                ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}),
            });
            return {
                chatId,
                items: result.items.map(item => ({
                    time: formatClock(Math.floor(item.ts / 1000)), role: item.role, nickname: item.name,
                    user_id: item.userId ?? null, text: item.text,
                })),
                more: result.more,
            };
        },
    }));
    register(define({
        name: 'qq_group_history',
        description: '拉群聊最近消息（总结上下文、看某人发言）；仅群聊。',
        parameters: {
            chat_id: { type: 'string', description: '群会话 group:<群号>；省略=当前（须为群聊）' },
            count: { type: 'number', description: '条数（≤50，默认 20）' },
            message_seq: { type: 'number', description: '翻页锚点：从这条消息往前取（作为 message_id 发给协议端）' },
        },
        output: textOutput({ type: 'array', items: { type: 'object', additionalProperties: true } }, (value) => {
            const list = Array.isArray(value) ? value : [];
            if (list.length === 0)
                return '没有历史消息';
            return list.map((item) => {
                const row = item;
                const sec = Number(row.time);
                const d = Number.isFinite(sec) && sec > 0 ? new Date(sec * 1000) : null;
                const hh = d !== null ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '--:--';
                return hh + ' ' + displayNameOf(row) + '(' + String(row.user_id ?? '') + ')：' + String(row.text ?? '').replace(/\r/g, '');
            }).join('\n');
        }),
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const a = args;
            const chatId = resolveChat(deps, exec, a.chat_id);
            const target = parseTarget(chatId);
            if (target?.kind !== 'group')
                throw new Error('qq_group_history: 仅支持群聊');
            const count = Math.min(Math.max(typeof a.count === 'number' ? Math.floor(a.count) : 20, 1), 50);
            const params = { group_id: Number(target.id), count };
            if (typeof a.message_seq === 'number')
                params.message_id = a.message_seq;
            const data = await deps.connection.callApi('get_group_msg_history', params);
            const messages = Array.isArray(data?.messages) ? data.messages : [];
            return messages.map((item) => {
                const snapshot = normalizeMessageSnapshot(item);
                return {
                    message_id: snapshot !== undefined && snapshot.messageId !== '' ? snapshot.messageId : null,
                    time: snapshot !== undefined && snapshot.time > 0 ? String(snapshot.time) : null,
                    user_id: snapshot !== undefined && snapshot.userId !== '' ? snapshot.userId : null,
                    nickname: snapshot !== undefined && snapshot.nickname !== '' ? snapshot.nickname : String(snapshot?.userId ?? ''),
                    text: parseInbound(snapshot?.segments).text,
                };
            });
        },
    }));
}
