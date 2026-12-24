/** 入站排版：身份/前缀/信封/唤醒。 */
import { formatLocalClock } from '../../shared/clock.js';
import { PLAIN_INDENT } from '../../shared/plain-envelope.js';
export function sanitizeNickname(nickname) {
    const printable = String(nickname ?? '').replace(/[\u0000-\u001f\u007f-\u009f<>&"']/g, '').replace(/\s+/g, ' ').trim();
    const chars = [...printable];
    return chars.length <= 32 ? printable : chars.slice(0, 32).join('');
}
export const whoOf = (nickname, userId) => {
    const name = sanitizeNickname(nickname ?? '');
    const id = userId ?? '';
    return name !== '' ? name + ':' + id : id;
};
export function formatClock(seconds) {
    const sec = Number(seconds);
    return formatLocalClock(Number.isFinite(sec) && sec > 0 ? new Date(sec * 1000) : new Date());
}
export function formatShortClock(seconds) { return formatClock(seconds).slice(11); }
export function displayNameOf(source, fallback = '未知') {
    let raw = '';
    if (source !== undefined && source !== null) {
        if (typeof source.card === 'string' && source.card !== '')
            raw = source.card;
        else if (typeof source.nickname === 'string' && source.nickname !== '')
            raw = source.nickname;
        else {
            const id = source.user_id ?? source.userId;
            if (id !== undefined && id !== null)
                raw = String(id);
        }
    }
    const cleaned = sanitizeNickname(raw).replace(/[\[\]【】]/g, '');
    return cleaned !== '' ? cleaned : fallback;
}
const plainNickname = (nickname) => { const name = sanitizeNickname(String(nickname ?? '').replace(/[（）]/g, '')); return name === '' ? '无昵称' : name; };
const plainMessageId = (messageId) => (messageId === undefined || messageId === '' ? '' : plainNickname(messageId).replace(/[\s：，]/g, ''));
const roleTier = (role, restricted) => restricted ? '受限用户' : role === 'admin' ? '管理员' : '成员';
const plainLead = (seconds, messageId) => { const id = plainMessageId(messageId); return (id === '' ? '' : '[' + id + '] ') + formatClock(seconds); };
const tagLead = (seconds, messageId) => '[' + (messageId === undefined || messageId === '' ? '' : messageId + ' ') + formatClock(seconds);
export function buildDirectMessagePrefix(nickname, userId, seconds, messageId) {
    return tagLead(seconds, messageId) + ' ' + sanitizeNickname(nickname) + ':' + userId + '] ';
}
export function buildGroupMessagePrefix(nickname, userId, mentioned, role, restricted, seconds, messageId) {
    return tagLead(seconds, messageId) + ' (' + roleTier(role, restricted) + ') ' + sanitizeNickname(nickname) + ':' + userId + (mentioned ? ' @你' : '') + '] ';
}
export const RESTRICTED_PREFIX = '[受限用户] ';
export function buildPlainDirectHeader(nickname, userId, seconds, messageId) {
    return plainLead(seconds, messageId) + ' ' + plainNickname(nickname) + ':' + userId + ' 私聊你：';
}
export function buildPlainPokeHeader(nickname, userId, seconds, messageId) {
    return plainLead(seconds, messageId) + ' ' + plainNickname(nickname) + ':' + userId + ' 戳了戳你';
}
export function buildPlainGroupPokeHeader(nickname, userId, role, restricted, seconds, messageId) {
    return plainLead(seconds, messageId) + ' (' + roleTier(role, restricted) + ') ' + plainNickname(nickname) + ':' + userId + ' 群聊@戳了戳你';
}
export function buildPlainGroupHeader(nickname, userId, mentioned, role, restricted, seconds, messageId) {
    return plainLead(seconds, messageId) + ' (' + roleTier(role, restricted) + ') ' + plainNickname(nickname) + ':' + userId + ' ' + (mentioned ? '群聊@你：' : '群聊：');
}
export function indentPlainBody(content) {
    return content.split(/\r\n?|\n|[\u0085\u2028\u2029]/).map(line => PLAIN_INDENT + line).join('\n');
}
export function wrapPlainMessage(header, content) { return header + '\n' + indentPlainBody(content); }
const ENVELOPE_TAG = /<\s*\/?\s*msg(?![a-z])/gi;
export function neutralizeEnvelopeTags(content) { return content.replace(ENVELOPE_TAG, match => match.replace('<', '<\u200b')); }
export function wrapUserMessage(content) { return '<msg>\n' + neutralizeEnvelopeTags(content) + '\n</msg>'; }
const wrapInject = (content, from) => '<inject' + (from === undefined || from === '' ? '' : ' from="' + from.replace(/[^A-Za-z0-9_.-]/g, '-') + '"') + '>\n' + neutralizeEnvelopeTags(content) + '\n</inject>';
export function composeEnvelope(input) {
    const { promptStyle, kind, nickname, userId, mentioned, role, restricted, time, shortMid, poke, imageNote, quoted, injected, injectFrom, content } = input;
    const imageSuffix = imageNote ?? '';
    if (promptStyle === 'plain') {
        let header = poke
            ? (kind === 'group' ? buildPlainGroupPokeHeader(nickname, userId, role, restricted, time, shortMid) : buildPlainPokeHeader(nickname, userId, time, shortMid))
            : imageSuffix !== ''
                ? plainLead(time, shortMid) + (kind === 'group' ? ' (' + roleTier(role, restricted) + ') ' : ' ') + plainNickname(nickname) + ':' + userId + (kind === 'group' ? ' 群聊' : ' ') + imageSuffix
                : kind === 'group'
                    ? buildPlainGroupHeader(nickname, userId, mentioned, role, restricted, time, shortMid)
                    : buildPlainDirectHeader(nickname, userId, time, shortMid);
        if (quoted && !poke && imageSuffix === '') {
            header = kind === 'group' && mentioned
                ? header.replace(/群聊@你：$/, '引用内容@你：')
                : header.replace(/(私聊你|群聊)：$/, '引用内容并说：');
        }
        if (injected === true && !poke)
            return header + '\n' + wrapInject(content, injectFrom);
        if (poke || (imageSuffix !== '' && content.trim() === ''))
            return header;
        return wrapPlainMessage(header, content);
    }
    const prefix = kind === 'group'
        ? buildGroupMessagePrefix(nickname, userId, mentioned, role, restricted, time, shortMid)
        : buildDirectMessagePrefix(nickname, userId, time, shortMid);
    if (poke) {
        return kind === 'group'
            ? prefix.trimEnd().replace(/ @你\]$/, ']').replace(/\]$/, ' 群聊@戳了戳你]')
            : prefix.trimEnd().replace(/\]$/, ' 戳了戳你]');
    }
    if (imageSuffix !== '') {
        const header = kind === 'group'
            ? prefix.trimEnd().replace(/\]$/, ' 群聊' + imageSuffix + ']')
            : prefix.trimEnd().replace(/\]$/, ' ' + imageSuffix + ']');
        return content.trim() === '' ? header : header + '\n' + wrapUserMessage(content);
    }
    if (injected === true)
        return prefix.trimEnd() + '\n' + wrapInject(content, injectFrom);
    return prefix.trimEnd() + '\n' + wrapUserMessage(content);
}
