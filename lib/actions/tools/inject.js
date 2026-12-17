import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseTarget } from '../../chat/index.js';
import { sessionIdOf, textOutput } from './shared.js';
let senderIdLock = Promise.resolve();
function withSenderIdLock(run) {
    const result = senderIdLock.then(run, run);
    senderIdLock = result.then(() => undefined, () => undefined);
    return result;
}
function senderIdRange(chatId) {
    if (chatId.startsWith('group:'))
        return { start: 1001, end: 1999, valid: value => /^1\d{3}$/.test(value) && value !== '1000' };
    return { start: 11000, end: 11999, valid: value => /^11\d{3}$/.test(value) };
}
async function chatSenderId(stateDir, chatId, isAdminPrivate) {
    if (isAdminPrivate)
        return '1000';
    const file = stateDir === '' ? '' : join(stateDir, 'agent-sender-ids.json');
    const readMap = async () => {
        if (file === '')
            return {};
        try {
            const value = JSON.parse(await readFile(file, 'utf8'));
            return typeof value === 'object' && value !== null ? value : {};
        }
        catch {
            return {};
        }
    };
    return withSenderIdLock(async () => {
        const map = await readMap();
        const range = senderIdRange(chatId);
        const existing = map[chatId];
        if (typeof existing === 'string' && range.valid(existing))
            return existing;
        const used = new Set(Object.values(map).map(value => String(value)));
        let hash = 2166136261;
        for (let index = 0; index < chatId.length; index += 1) {
            hash ^= chatId.charCodeAt(index);
            hash = Math.imul(hash, 16777619) >>> 0;
        }
        const count = range.end - range.start + 1;
        const base = range.start + (hash % count);
        let chosen = '';
        for (let offset = 0; offset < count; offset += 1) {
            const candidate = String(range.start + ((base - range.start + offset) % count));
            if (!used.has(candidate)) {
                chosen = candidate;
                break;
            }
        }
        if (chosen === '')
            throw new Error('qq_inject: 没有可用的注入号');
        map[chatId] = chosen;
        if (file !== '') {
            await mkdir(stateDir, { recursive: true });
            await writeFile(file, JSON.stringify(map, null, 2) + '\n');
        }
        return chosen;
    });
}
export function registerInjectTools(register, deps, define) {
    register(define({
        name: 'qq_inject',
        description: '向另一个会话注入本地消息（不走 QQ）；list:true 只列活跃会话、不发。',
        parameters: {
            text: { type: 'string', description: '正文（发送时必填；list:true 时可省）' },
            nickname: { type: 'string', description: '发送者昵称（发送时自己填）' },
            list: { type: 'boolean', description: 'true 时只列其他活跃会话，不发送' },
            to: { type: 'string', description: '目标 chat（private:.../group:...）或 session id；省略=另一个活跃会话' },
        },
        output: textOutput({ type: 'json' }, (value) => {
            const result = value;
            if (result?.mode === 'list') {
                const sessions = Array.isArray(result.sessions) ? result.sessions : [];
                if (sessions.length === 0)
                    return '没有其他活跃会话';
                return '其他活跃会话：\n' + sessions.map(item => '- ' + item.chatId + '（' + item.sessionId + (item.lastNickname !== undefined && item.lastNickname !== '' ? '，最近说话：' + item.lastNickname : '') + '）').join('\n');
            }
            return '已注入到 ' + String(result?.target ?? '');
        }),
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const a = args;
            const sessionId = sessionIdOf(exec);
            const own = sessionId === undefined ? undefined : deps.registry.chatForSession(sessionId);
            const chats = [...deps.registry.chats.keys()];
            if (a.list === true) {
                const sessions = chats.filter(chatId => chatId !== own).map(chatId => {
                    const session = deps.registry.chats.get(chatId);
                    return { chatId, sessionId: session.sessionId, lastNickname: session.lastNickname };
                });
                return { mode: 'list', sessions };
            }
            if (deps.injectAgent === undefined)
                throw new Error('qq_inject: 注入通道不可用');
            const text = typeof a.text === 'string' ? a.text : '';
            if (text.trim() === '')
                throw new Error('qq_inject: text 不能为空');
            const nickname = typeof a.nickname === 'string' ? a.nickname.trim() : '';
            if (nickname === '')
                throw new Error('qq_inject: nickname 必填');
            const toArg = typeof a.to === 'string' ? a.to.trim() : '';
            let target;
            if (toArg !== '') {
                if (deps.registry.chats.has(toArg))
                    target = toArg;
                else {
                    for (const [chatId, session] of deps.registry.chats)
                        if (session.sessionId === toArg) {
                            target = chatId;
                            break;
                        }
                }
                if (target === undefined)
                    throw new Error('qq_inject: 目标会话不存在：' + toArg);
            }
            else {
                const peers = chats.filter(chatId => chatId !== own);
                if (peers.length === 1)
                    target = peers[0];
                else if (peers.length === 0)
                    throw new Error('qq_inject: 没有其他活跃会话');
                else
                    throw new Error('qq_inject: 有多个其他会话，请用 to 指定：' + peers.map(chatId => chatId + '（' + String(deps.registry.chats.get(chatId)?.sessionId ?? '') + '）').join('、'));
            }
            const ownChat = own ?? target;
            const parsedOwn = parseTarget(ownChat);
            const primaryAdmin = (deps.registry.policy.config.adminUsers ?? []).map(String).find(value => value !== '');
            const adminPrivate = parsedOwn?.kind === 'private' && primaryAdmin !== undefined && parsedOwn.id === primaryAdmin;
            const userId = await chatSenderId(deps.config.stateDir ?? '', ownChat, adminPrivate);
            const now = deps.now?.() ?? Date.now();
            const event = {
                type: 'message', target: target, userId, selfId: deps.connection.selfId,
                messageId: 'agent-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 8),
                time: Math.floor(now / 1000), nickname, segments: [{ type: 'text', data: { text } }],
            };
            await deps.injectAgent(event);
            return { ok: true, target, userId, nickname };
        },
    }));
}
