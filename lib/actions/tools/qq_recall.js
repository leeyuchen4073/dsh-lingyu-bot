import { describeError } from '../../chat/index.js';
import { CHAT_ID_FORMAT, resolveChat, textOutput } from './shared.js';
const RECALL_WINDOW_MS = 2 * 60_000;
export function registerRecallTools(register, deps, define) {
    register(define({
        name: 'qq_recall',
        description: '撤回我刚发的消息（最多 5 条，限 2 分钟内）',
        parameters: {
            count: { type: 'number', description: '连续撤回几条（1–5，默认 1）' },
            match: { type: 'string', description: '按内容找某条撤回' },
            chat_id: CHAT_ID_FORMAT,
        },
        output: textOutput({ type: 'object', additionalProperties: true }, (value) => {
            const v = value;
            if (v?.ok !== true) {
                const done = Array.isArray(v?.recalled) ? v.recalled.length : 0;
                return done > 0 ? '撤回了 ' + done + ' 条，但有一条失败：' + String(v?.error ?? '') : '没撤成：' + String(v?.error ?? '未知错误');
            }
            return '已撤回 ' + String(v?.recalled?.length ?? 0) + ' 条消息';
        }),
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const a = args;
            const chatId = resolveChat(deps, exec, a.chat_id);
            const countProvided = a.count !== undefined && a.count !== null && a.count !== '';
            const matchProvided = a.match !== undefined && a.match !== null && a.match !== '';
            const rawCount = countProvided ? Number(a.count) : 1;
            if (!Number.isInteger(rawCount) || rawCount < 1 || rawCount > 5)
                throw new Error('qq_recall: count 需为整数 1–5');
            if (matchProvided && countProvided)
                throw new Error('qq_recall: match 不能和 count 同时用');
            if (a.match !== undefined && a.match !== null && typeof a.match !== 'string')
                throw new Error('qq_recall: match 需为字符串');
            const needle = matchProvided ? String(a.match).trim() : '';
            if (matchProvided && needle === '')
                throw new Error('qq_recall: match 不能为空');
            if (deps.outbound.recentSentMessages === undefined)
                throw new Error('qq_recall: 当前出站不支持撤回记录');
            const now = deps.now?.() ?? Date.now();
            const recent = deps.outbound.recentSentMessages(chatId, 10);
            const eligible = recent.filter(item => now - item.at <= RECALL_WINDOW_MS);
            if (eligible.length === 0)
                throw new Error(recent.length === 0 ? 'qq_recall: 没有可撤回的消息记录' : 'qq_recall: 最近的消息已超过 2 分钟撤回时限');
            let targets;
            if (matchProvided) {
                const lower = needle.toLowerCase();
                const matches = eligible.filter(item => item.text.toLowerCase().includes(lower));
                if (matches.length === 0)
                    throw new Error('qq_recall: 没有内容包含「' + needle + '」的可撤回消息');
                if (matches.length > 1) {
                    const list = matches.slice().reverse().map(item => {
                        const fromNewest = eligible.length - eligible.indexOf(item);
                        const preview = item.text.replace(/\s+/g, ' ').slice(0, 40);
                        return '倒数第' + fromNewest + '条「' + preview + '」';
                    });
                    throw new Error('qq_recall: 有 ' + matches.length + ' 条都包含「' + needle + '」，没撤：' + list.join('；') + '；请给更具体的 match');
                }
                targets = matches;
            }
            else {
                targets = eligible.slice(-rawCount).reverse();
            }
            const recalled = [];
            for (const item of targets) {
                try {
                    await deps.connection.callApi('delete_msg', { message_id: item.id });
                    deps.outbound.forgetSentMessage?.(chatId, item.id);
                    recalled.push(item.id);
                }
                catch (error) {
                    if (recalled.length === 0)
                        throw new Error('qq_recall: 撤回失败：' + describeError(error));
                    return { ok: false, recalled, failed: item.id, error: describeError(error) };
                }
            }
            return { ok: true, recalled };
        },
    }));
}
