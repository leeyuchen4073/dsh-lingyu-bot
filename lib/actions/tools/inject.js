import { chatTargetOfSessionId, parseTarget } from '../../chat/index.js';
import { sessionIdOf, textOutput } from './shared.js';
function visibleTargets(deps) {
    const all = new Map();
    for (const [chatId, session] of deps.registry.chats) {
        const sid = String(session.sessionId);
        all.set(chatId, {
            chatId,
            sessionId: sid,
            active: true,
            archived: deps.registry.isSessionArchived(sid),
            lastNickname: session.lastNickname,
        });
    }
    for (const chatId of deps.registry.mappedChatIds()) {
        const sid = all.has(chatId) ? '' : deps.registry.currentSessionId(chatId) ?? '';
        if (sid !== '')
            all.set(chatId, { chatId, sessionId: sid, active: false, archived: deps.registry.isSessionArchived(sid) });
    }
    return [...all.values()].filter(item => !item.archived);
}
async function listInjectTargets(deps, visible, sessionId) {
    const known = new Map(visible.map(item => [item.sessionId, item]));
    const sessions = [];
    for (const item of await deps.registry.hostSessions()) {
        if (item.id === sessionId || deps.registry.isSessionArchived(item.id))
            continue;
        if (item.origin === 'subagent')
            continue;
        if (item.sizeBytes !== undefined && item.sizeBytes < 4096) {
            const hasUserMessage = await deps.registry.sessionHasUserMessage(item.id);
            if (hasUserMessage === false)
                continue;
        }
        const seen = known.get(item.id);
        const access = deps.registry.sessionAccess(item.id);
        const legacy = /^onebot-(private|group)-(\d+)(?:-|$)/.exec(item.id);
        const chatId = access?.chatId ?? chatTargetOfSessionId(item.id) ?? (legacy !== null ? ((legacy[1] === 'private' ? 'private:' : 'group:') + legacy[2]) : undefined);
        const chat = chatId === undefined ? undefined : parseTarget(chatId);
        sessions.push({
            sessionId: item.id,
            ...(chat !== undefined ? { chatKind: chat.kind, chatId } : {}),
            ...(item.cwd !== undefined && item.cwd !== '' ? { workspace: item.cwd } : {}),
            ...(seen === undefined ? {} : seen.active ? (seen.lastNickname ? { lastNickname: seen.lastNickname } : {}) : { idle: true }),
        });
    }
    return { mode: 'list', sessions };
}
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
            if (result?.mode !== 'list')
                return '已注入到 ' + String(result?.target ?? '');
            const sessions = result.sessions ?? [];
            if (sessions.length === 0)
                return '没有可注入的会话';
            const sections = [
                { title: '私聊', kind: 'private' },
                { title: '群聊', kind: 'group' },
                { title: '宿主其他', kind: 'other' },
            ];
            const lines = ['可注入会话'];
            for (const section of sections) {
                const byWorkspace = new Map();
                for (const item of sessions) {
                    const kind = item.chatKind === 'private' ? 'private' : item.chatKind === 'group' ? 'group' : 'other';
                    if (kind !== section.kind)
                        continue;
                    const workspace = item.workspace !== undefined && item.workspace !== '' ? item.workspace : '未指定工作区';
                    const list = byWorkspace.get(workspace);
                    if (list === undefined)
                        byWorkspace.set(workspace, [item]);
                    else
                        list.push(item);
                }
                if (byWorkspace.size === 0)
                    continue;
                lines.push('', section.title);
                for (const [workspace, items] of byWorkspace) {
                    lines.push(workspace);
                    for (const item of items) {
                        const tags = [];
                        if (item.idle === true)
                            tags.push('休眠（发消息会唤醒）');
                        else if (item.lastNickname !== undefined)
                            tags.push('最近说话：' + item.lastNickname);
                        lines.push('- ' + item.sessionId + (tags.length > 0 ? '（' + tags.join('；') + '）' : ''));
                    }
                }
            }
            return lines.join('\n');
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
                return await listInjectTargets(deps, visible, sessionId);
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
