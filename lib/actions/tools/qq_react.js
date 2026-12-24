import { describeError, parseTarget } from '../../chat/index.js';
import { QQ_FACES } from '../../onebot/qq-faces.js';
import { sessionIdOf, textOutput } from './shared.js';
export function registerReactTools(register, deps, define) {
    register(define({
        name: 'qq_react',
        description: '给消息贴表情回应，或查表情编号表',
        parameters: {
            message_id: { type: 'string', description: '消息 #编号' },
            emoji_id: { type: 'string', description: '表情编号，留空随机' },
            query: { type: 'string', description: '查表：编号、名字或 emoji' },
        },
        output: textOutput({ type: 'json' }, (value) => {
            const v = value;
            if (v?.ok === false)
                return '没贴上：' + v.reason;
            if (v?.faces !== undefined)
                return v.faces.length === 0 ? '没找到匹配的表情' : v.faces.map(face => face.id + ' ' + face.label).join('\n');
            return '贴上了' + (v?.emojiId !== undefined ? '：' + v.emojiId + ' ' + (v.label ?? '') : '');
        }),
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const raw = (args ?? {});
            const token = String(raw.message_id ?? '').trim();
            const rawEmoji = String(raw.emoji_id ?? '').trim();
            if (token === '' && rawEmoji === '') {
                const q = String(raw.query ?? '').trim().toLowerCase();
                const faces = Object.entries(QQ_FACES).map(([id, label]) => ({ id, label: label.replace(/^\[(.*)\]$/, '$1') }))
                    .filter(face => q === '' || face.id === q || face.label.toLowerCase().includes(q));
                return { ok: true, faces };
            }
            if (token === '')
                return { ok: false, reason: 'message_id 得是消息编号' };
            const faceIds = Object.keys(QQ_FACES);
            const emojiId = rawEmoji === '' ? faceIds[Math.floor(Math.random() * faceIds.length)] ?? '' : rawEmoji;
            if (!/^\d+$/.test(emojiId))
                return { ok: false, reason: 'emoji_id 得是表情编号' };
            const sessionId = sessionIdOf(exec);
            const own = sessionId === undefined ? undefined : deps.registry.chatForSession(sessionId);
            const target = own === undefined ? undefined : parseTarget(own);
            if (target === undefined || own === undefined)
                return { ok: false, reason: '当前会话没有绑定 QQ' };
            let messageId = token;
            if (deps.replyMids !== undefined) {
                const resolved = deps.replyMids.resolve(own, token.startsWith('#') ? token : '#' + token);
                if (resolved !== undefined)
                    messageId = resolved;
                else if (token.startsWith('#'))
                    return { ok: false, reason: '找不到这个编号对应的消息' };
            }
            if (!/^-?\d+$/.test(messageId))
                return { ok: false, reason: 'message_id 得是消息编号' };
            try {
                if (target.kind === 'group') {
                    const data = await deps.connection.callApi('get_msg', { message_id: Number(messageId) });
                    const nested = data != null && typeof data.data === 'object' && data.data !== null ? data.data : undefined;
                    const groupId = String(data?.group_id ?? nested?.group_id ?? '');
                    if (groupId !== target.id)
                        return { ok: false, reason: '只能给当前群里的消息贴表情' };
                }
                await deps.connection.callApi('set_msg_emoji_like', { message_id: Number(messageId), emoji_id: emojiId });
                return { ok: true, messageId, emojiId, label: QQ_FACES[emojiId] };
            }
            catch (error) {
                return { ok: false, reason: describeError(error) };
            }
        },
    }));
}
