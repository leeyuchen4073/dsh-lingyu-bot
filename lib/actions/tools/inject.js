import { join } from 'node:path';
import { chatTargetOfSessionId, describeError, parseTarget } from '../../chat/index.js';
import { atomicWriteJson, readJsonFile, SerialQueue } from '../../shared/store.js';
import { sessionIdOf, textOutput } from './shared.js';
const senderIds = new SerialQueue();
async function sessionSenderId(stateDir, sessionId, chatId, isAdminPrivate, avoid = new Set()) {
    if (isAdminPrivate)
        return '1000';
    const file = stateDir === '' ? '' : join(stateDir, 'agent-sender-ids.json');
    return senderIds.run(async () => {
        let map = {};
        if (file !== '') {
            const read = await readJsonFile(file);
            if (!read.ok && read.reason !== 'missing')
                throw new Error('qq_inject: 注入号表读取失败：' + file + '（' + describeError(read.error ?? new Error(read.reason)) + '）');
            if (read.ok) {
                if (read.value === null || typeof read.value !== 'object' || Array.isArray(read.value) || Object.values(read.value).some(value => typeof value !== 'string')) {
                    throw new Error('qq_inject: 注入号表格式不对：' + file);
                }
                map = read.value;
            }
        }
        const group = chatId.startsWith('group:');
        const start = group ? 11000 : 1001;
        const count = group ? 1000 : 999;
        const valid = (v) => group ? /^11\d{3}$/.test(v) : /^1\d{3}$/.test(v) && v !== '1000';
        const existing = map[sessionId];
        const shared = typeof existing === 'string' && Object.entries(map).some(([key, value]) => key !== sessionId && value === existing);
        if (typeof existing === 'string' && valid(existing) && !avoid.has(existing) && !shared)
            return existing;
        const used = new Set(Object.values(map));
        let hash = 2166136261;
        for (let i = 0; i < sessionId.length; i += 1)
            hash = Math.imul(hash ^ sessionId.charCodeAt(i), 16777619) >>> 0;
        for (let offset = 0; offset < count; offset += 1) {
            const candidate = String(start + ((hash % count) + offset) % count);
            if (used.has(candidate) || avoid.has(candidate))
                continue;
            map[sessionId] = candidate;
            if (!shared && typeof existing === 'string' && existing !== '' && existing !== candidate)
                map['reserved:' + existing] = existing;
            if (file !== '')
                await atomicWriteJson(file, map);
            return candidate;
        }
        throw new Error('qq_inject: 没有可用的注入号');
    });
}
export function registerInjectTools(register, deps, define) {
    register(define({
        name: 'qq_inject',
        description: '向另一个会话注入本地消息（不走 QQ）；list:true 列出可注入会话、不发。旧/退休 session id 会临时恢复后投递，不等回复。',
        parameters: {
            text: { type: 'string', description: '正文（发送时必填；list:true 时可省）' },
            nickname: { type: 'string', description: '发送者昵称（发送时自己填）' },
            list: { type: 'boolean', description: 'true 时只列可注入会话，不发送' },
            to: { type: 'string', description: '目标 chat（private:.../group:...）或 session id（可直接填旧/退休会话 id）；省略=另一个可注入会话' },
        },
        output: textOutput({ type: 'json' }, (value) => {
            const result = value;
            if (result?.mode !== 'list')
                return '已注入到 ' + String(result?.target ?? '');
            const sessions = result.sessions ?? [];
            if (sessions.length === 0)
                return '没有其他活跃会话';
            return '其他活跃会话：\n' + sessions.map(item => item.retired === true
                ? '- ' + item.sessionId + '（已退休旧会话，按 session id 发）'
                : '- ' + String(item.chatId ?? '') + '（' + item.sessionId + (item.idle === true ? '，休眠（发消息会唤醒）' : item.lastNickname ? '，最近说话：' + item.lastNickname : '') + '）').join('\n');
        }),
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const a = args;
            const sessionId = sessionIdOf(exec);
            const own = sessionId === undefined ? undefined : (deps.registry.chatForSession(sessionId) ?? chatTargetOfSessionId(sessionId));
            const memberTier = deps.registry.toolAccessForSession(sessionId).memberTier;
            const all = new Map();
            for (const [chatId, session] of deps.registry.chats) {
                const sid = String(session.sessionId);
                all.set(chatId, { chatId, sessionId: sid, active: true, archived: deps.registry.isSessionArchived(sid), lastNickname: session.lastNickname });
            }
            for (const chatId of deps.registry.mappedChatIds()) {
                const sid = all.has(chatId) ? '' : deps.registry.currentSessionId(chatId) ?? '';
                if (sid !== '')
                    all.set(chatId, { chatId, sessionId: sid, active: false, archived: deps.registry.isSessionArchived(sid) });
            }
            const visible = [...all.values()].filter(item => !item.archived);
            if (a.list === true) {
                const known = new Set(visible.map(item => item.sessionId));
                const retired = deps.registry.allSwitchableSessions()
                    .filter(item => item.sessionId !== sessionId && !known.has(item.sessionId) && !deps.registry.isSessionArchived(item.sessionId))
                    .map(item => ({ sessionId: item.sessionId, retired: true }));
                return { mode: 'list', sessions: [
                        ...visible.filter(item => item.chatId !== own).map(item => ({
                            chatId: item.chatId, sessionId: item.sessionId,
                            ...(item.active ? (item.lastNickname ? { lastNickname: item.lastNickname } : {}) : { idle: true }),
                        })),
                        ...retired,
                    ] };
            }
            if (deps.injectAgent === undefined)
                throw new Error('qq_inject: 注入通道不可用');
            const text = typeof a.text === 'string' ? a.text : '';
            const nickname = typeof a.nickname === 'string' ? a.nickname.trim() : '';
            if (text.trim() === '')
                throw new Error('qq_inject: text 不能为空');
            if (nickname === '')
                throw new Error('qq_inject: nickname 必填');
            const toArg = typeof a.to === 'string' ? a.to.trim() : '';
            let target;
            let directSession;
            if (toArg !== '') {
                const hit = all.get(toArg) ?? [...all.values()].find(item => item.sessionId === toArg);
                if (hit?.archived === true)
                    throw new Error('qq_inject: 目标会话已归档，先取消归档或切到可用会话：' + toArg);
                if (hit !== undefined)
                    target = hit.chatId;
                else if (parseTarget(toArg) === undefined && deps.sessionInject !== undefined) {
                    if (chatTargetOfSessionId(toArg) === undefined)
                        throw new Error('qq_inject: 只支持插件自己的会话（onebot-private-* / onebot-group-*）：' + toArg);
                    directSession = toArg;
                }
                else
                    throw new Error('qq_inject: 目标会话不存在：' + toArg);
            }
            else {
                const peers = visible.filter(item => item.chatId !== own);
                if (peers.length === 0)
                    throw new Error('qq_inject: 没有其他活跃会话');
                if (peers.length > 1)
                    throw new Error('qq_inject: 有多个其他会话，请用 to 指定：' + peers.map(item => item.chatId + '（' + item.sessionId + (item.active ? '' : '，休眠') + '）').join('、'));
                target = peers[0].chatId;
            }
            if (sessionId === undefined || own === undefined)
                throw new Error('qq_inject: 无法确定当前会话');
            if (directSession === sessionId || (target !== undefined && deps.registry.currentSessionId(target) === sessionId))
                throw new Error('qq_inject: 不能注入当前会话');
            const parsedOwn = parseTarget(own);
            const adminUsers = (deps.registry.policy.config.adminUsers ?? []).map(String);
            const primaryAdmin = adminUsers.find(value => value !== '');
            const isCurrentForChat = deps.registry.chatForSession(sessionId) !== undefined && deps.registry.currentSessionId(own) === sessionId;
            const adminPrivate = isCurrentForChat && !memberTier && parsedOwn?.kind === 'private' && primaryAdmin !== undefined && parsedOwn.id === primaryAdmin;
            const userId = await sessionSenderId(deps.config.stateDir ?? '', sessionId, own, adminPrivate, new Set(adminUsers));
            if (directSession !== undefined) {
                await deps.sessionInject(own, directSession, text, nickname, userId, !memberTier, sessionId);
                return { ok: true, target: directSession, mode: 'session', userId, from: sessionId };
            }
            const now = deps.now?.() ?? Date.now();
            const event = {
                type: 'message', target: target, userId, selfId: deps.connection.selfId,
                messageId: 'agent-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 8),
                time: Math.floor(now / 1000), nickname, segments: [{ type: 'text', data: { text } }], injectFrom: sessionId,
            };
            await deps.injectAgent(event, !memberTier);
            return { ok: true, target, userId, nickname, from: sessionId };
        },
    }));
}
