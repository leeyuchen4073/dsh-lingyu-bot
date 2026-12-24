import { chatTargetOfSessionId, parseTarget } from '../../chat/index.js';
export function visibleTargets(deps) {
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
export async function listTargetSessions(deps, sessionId) {
    const visible = visibleTargets(deps);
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
export function formatTargetList(result) {
    const sessions = Array.isArray(result?.sessions) ? result.sessions : [];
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
}
