import { parsePlainEnvelope } from '../../shared/plain-envelope.js';
import { formatShortClock, neutralizeEnvelopeTags, whoOf, wrapPlainMessage } from './format.js';
export const AMBIENT_MAX = 12;
export class AmbientStore {
    max;
    byChat = new Map();
    constructor(max = AMBIENT_MAX) { this.max = max; }
    push(chatId, line) {
        const text = String(line ?? '').replace(/\r?\n/g, ' ').trim();
        if (text === '')
            return;
        const list = this.byChat.get(chatId) ?? [];
        list.push(text);
        while (list.length > this.max)
            list.shift();
        this.byChat.set(chatId, list);
    }
    drain(chatId) {
        const list = this.byChat.get(chatId);
        if (list === undefined || list.length === 0)
            return [];
        this.byChat.delete(chatId);
        return list;
    }
    get(chatId) { return this.byChat.get(chatId) ?? []; }
    size() { let n = 0; for (const list of this.byChat.values())
        n += list.length; return n; }
}
export function formatAmbientBlock(lines) {
    return lines === undefined || lines.length === 0 ? '' : '\n[你不在的时候]\n' + lines.map(line => '- ' + line).join('\n');
}
export function injectAmbientBlock(text, lines) {
    const block = formatAmbientBlock(lines).trim();
    if (block === '')
        return null;
    const close = text.lastIndexOf('</msg>');
    if (close >= 0) {
        const head = text.slice(0, close).replace(/\s+$/, '');
        return head + '\n\n' + neutralizeEnvelopeTags(block) + '\n' + text.slice(close);
    }
    const plain = parsePlainEnvelope(text);
    return plain === null ? null : wrapPlainMessage(plain.header, plain.body === '' ? block : plain.body + '\n' + block);
}
export function ambientLineForNotice(notice, selfId) {
    if (!notice.target.startsWith('group:') || notice.userId === '' || notice.userId === selfId)
        return null;
    if (notice.operatorId !== undefined && notice.operatorId === selfId)
        return null;
    const clock = formatShortClock(notice.time);
    const who = whoOf(notice.nickname, notice.userId);
    const op = notice.operatorId !== undefined && notice.operatorId !== notice.userId ? whoOf(undefined, notice.operatorId) : '';
    const say = (suffix) => clock + ' ' + who + suffix;
    switch (notice.kind) {
        case 'recall': return op !== '' ? clock + ' ' + op + ' 撤回了 ' + who + ' 的一条消息' : say(' 撤回了一条消息');
        case 'member_join': return say(op !== '' ? ' 被 ' + op + ' 邀请加入了群聊' : ' 加入了群聊');
        case 'member_leave': return notice.subType === 'kick' || notice.subType === 'kick_me'
            ? say(op !== '' ? ' 被 ' + op + ' 移出了群聊' : ' 被移出了群聊') : say(' 退出了群聊');
        case 'group_admin': return say(notice.subType === 'unset' ? ' 被取消了管理员' : ' 成为了管理员');
        case 'group_ban':
            if (notice.subType === 'lift_ban')
                return say(' 的禁言被解除了');
            return say(notice.duration !== undefined && notice.duration > 0 ? ' 被禁言 ' + notice.duration + ' 秒' : ' 被禁言了');
        case 'group_upload': return say(' 上传了文件' + (notice.fileName !== undefined && notice.fileName !== '' ? ' ' + notice.fileName : ''));
        case 'group_card': return say(' 修改了群名片');
        default: return null;
    }
}
