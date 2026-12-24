import { describeError, parseTarget } from '../../chat/index.js';
import { sessionIdOf, textOutput } from './shared.js';
export function registerPokeTools(register, deps, define) {
    register(define({
        name: 'qq_poke',
        description: '戳一戳某人',
        parameters: {
            user_id: { type: 'string', required: true, description: '对方 QQ 号' },
            group_id: { type: 'string', description: '群号；群聊必填' },
        },
        output: textOutput({ type: 'json' }, (value) => {
            const v = value;
            return v?.ok === false ? '没戳成：' + v.reason : '戳了';
        }),
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const raw = (args ?? {});
            const userId = String(raw.user_id ?? '').trim();
            let groupId = String(raw.group_id ?? '').trim();
            if (!/^\d+$/.test(userId))
                return { ok: false, reason: 'user_id 得是 QQ 号' };
            if (groupId !== '' && !/^\d+$/.test(groupId))
                return { ok: false, reason: 'group_id 得是群号' };
            const sessionId = sessionIdOf(exec);
            if (deps.registry.toolAccessForSession(sessionId).memberTier) {
                const own = sessionId === undefined ? undefined : deps.registry.chatForSession(sessionId);
                const target = own === undefined ? undefined : parseTarget(own);
                if (target?.kind === 'group') {
                    if (groupId !== '' && groupId !== target.id)
                        return { ok: false, reason: '成员档只能戳当前群里的成员' };
                    groupId = target.id;
                }
                else if (target?.kind === 'private') {
                    if (groupId !== '')
                        return { ok: false, reason: '私聊里不能带群号戳人' };
                    if (userId !== target.id)
                        return { ok: false, reason: '成员档在私聊里只能戳当前对话的人' };
                }
            }
            const params = groupId !== '' ? { user_id: userId, group_id: groupId } : { user_id: userId };
            try {
                await deps.connection.callApi('send_poke', params);
                return groupId !== '' ? { ok: true, userId, groupId } : { ok: true, userId };
            }
            catch (error) {
                return { ok: false, reason: describeError(error) };
            }
        },
    }));
}
