import { chatTargetOfSessionId, parseTarget } from '../../chat/index.js';
import { formatTargetList, listTargetSessions, visibleTargets } from './sessions.js';
import { sessionIdOf, textOutput } from './shared.js';
function resolveTargetSession(visible, own, toArg) {
    if (toArg !== '') {
        if (parseTarget(toArg) !== undefined)
            throw new Error('qq_inject: to 只认 session id；回 <inject from> 用 from 里的 session id，list:true 可看会话');
        return toArg;
    }
    const peers = visible.filter(item => item.chatId !== own);
    if (peers.length === 0)
        throw new Error('qq_inject: 没有其他活跃会话');
    if (peers.length > 1)
        throw new Error('qq_inject: 有多个其他会话，请用 to 指定：' + peers.map(item => item.sessionId + (item.active ? '' : '（休眠）')).join('、'));
    return peers[0].sessionId;
}
async function senderIdFor(deps, sessionId, own, memberTier) {
    const parsedOwn = parseTarget(own);
    const adminUsers = (deps.registry.policy.config.adminUsers ?? []).map(String);
    const primaryAdmin = adminUsers.find(value => value !== '');
    const isCurrentForChat = deps.registry.chatForSession(sessionId) !== undefined && deps.registry.currentSessionId(own) === sessionId;
    if (isCurrentForChat && !memberTier && parsedOwn?.kind === 'private' && primaryAdmin !== undefined && parsedOwn.id === primaryAdmin)
        return '1000';
    const existing = deps.registry.senderIdOf(sessionId);
    if (existing !== undefined)
        return existing;
    const group = own.startsWith('group:');
    const start = group ? 11000 : 1001;
    const count = group ? 1000 : 999;
    const used = new Set(Object.values(deps.registry.senderIds()));
    let hash = 2166136261;
    for (let i = 0; i < sessionId.length; i += 1)
        hash = Math.imul(hash ^ sessionId.charCodeAt(i), 16777619) >>> 0;
    for (let offset = 0; offset < count; offset += 1) {
        const candidate = String(start + ((hash % count) + offset) % count);
        if (used.has(candidate) || adminUsers.includes(candidate))
            continue;
        await deps.registry.rememberSenderId(sessionId, candidate);
        return candidate;
    }
    throw new Error('qq_inject: 没有可用的注入号');
}
export function registerInjectTools(register, deps, define) {
    register(define({
        name: 'qq_inject',
        description: '向另一个会话注入本地消息（不走 QQ）；to 填 session id、nickname 填发送者昵称，list 可列出可注入会话',
        parameters: {
            text: { type: 'string', description: '正文' },
            nickname: { type: 'string', description: '发送者昵称' },
            list: { type: 'boolean', description: '只列可注入会话，不发送' },
            to: { type: 'string', description: '目标 session id' },
        },
        output: textOutput({ type: 'json' }, (value) => {
            const result = value;
            return result?.mode === 'list' ? formatTargetList(result) : '已注入到 ' + String(result?.target ?? '');
        }),
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const a = args;
            const sessionId = sessionIdOf(exec);
            const access = deps.registry.sessionAccess(sessionId);
            const own = sessionId === undefined ? undefined : (deps.registry.chatForSession(sessionId) ?? access?.chatId ?? chatTargetOfSessionId(sessionId));
            const memberTier = deps.registry.toolAccessForSession(sessionId).memberTier;
            const visible = visibleTargets(deps);
            if (a.list === true)
                return await listTargetSessions(deps, sessionId);
            if (deps.injectAgent === undefined)
                throw new Error('qq_inject: 注入通道不可用');
            if (sessionId === undefined || own === undefined)
                throw new Error('qq_inject: 无法确定当前会话');
            const text = typeof a.text === 'string' ? a.text : '';
            const nickname = typeof a.nickname === 'string' ? a.nickname.trim() : '';
            if (text.trim() === '')
                throw new Error('qq_inject: text 不能为空');
            if (nickname === '')
                throw new Error('qq_inject: nickname 必填');
            const toArg = typeof a.to === 'string' ? a.to.trim() : '';
            const targetSession = resolveTargetSession(visible, own, toArg);
            if (targetSession === sessionId)
                throw new Error('qq_inject: 不能注入当前会话');
            if (deps.registry.isSessionArchived(targetSession))
                throw new Error('qq_inject: 目标会话已归档，先取消归档或切到可用会话：' + targetSession);
            const userId = await senderIdFor(deps, sessionId, own, memberTier);
            const hit = visible.find(item => item.sessionId === targetSession);
            if (hit === undefined) {
                if (deps.sessionInject === undefined)
                    throw new Error('qq_inject: 目标会话不存在：' + toArg);
                await deps.sessionInject(own, targetSession, text, nickname, userId, !memberTier, sessionId);
                return { ok: true, target: targetSession, mode: 'session', userId, from: sessionId };
            }
            const now = deps.now?.() ?? Date.now();
            const event = {
                type: 'message',
                target: hit.chatId,
                userId,
                selfId: deps.connection.selfId,
                messageId: 'agent-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 8),
                time: Math.floor(now / 1000),
                nickname,
                segments: [{ type: 'text', data: { text } }],
                injectFrom: sessionId,
            };
            await deps.injectAgent(event, !memberTier);
            return { ok: true, target: targetSession, userId, nickname, from: sessionId };
        },
    }));
}
