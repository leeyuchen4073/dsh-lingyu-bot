import { formatShortClock, neutralizeEnvelopeTags, parsePlainEnvelope, sanitizeNickname, wrapPlainMessage } from './message.js';
export const AMBIENT_MAX = 12;
export class AmbientStore {
    max;
    byChat = new Map();
    constructor(max = AMBIENT_MAX) { this.max = max; }
    push(chatId, line) {
        const text = String(line ?? '').replace(/\r?\n/g, ' ').trim();
        if (text === '')
            return;
        const list = this.byChat.get(chatId);
        if (list === undefined) {
            this.byChat.set(chatId, [text]);
            return;
        }
        list.push(text);
        while (list.length > this.max)
            list.shift();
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
/** 封套内注入：tag 插在最后一个 </msg> 前；plain 并进缩进正文；认不出信封返回 null（调用方留着下次带）。 */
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
const whoOf = (nickname, userId) => {
    const id = userId ?? '';
    const name = sanitizeNickname(nickname ?? '');
    return name !== '' ? name + ':' + id : id;
};
/** 撤回/进退群/管理/禁言/上传 → 一行 ambient；非群聊、自己参与的、无信息的事件返回 null。 */
export function ambientLineForNotice(notice, selfId) {
    if (!notice.target.startsWith('group:') || notice.userId === '' || notice.userId === selfId)
        return null;
    if (notice.operatorId !== undefined && notice.operatorId === selfId)
        return null;
    const clock = formatShortClock(notice.time);
    const who = whoOf(notice.nickname, notice.userId);
    const op = notice.operatorId !== undefined && notice.operatorId !== notice.userId ? whoOf(undefined, notice.operatorId) : '';
    switch (notice.kind) {
        case 'recall': return clock + ' ' + (op !== '' ? op + ' 撤回了 ' + who + ' 的一条消息' : who + ' 撤回了一条消息');
        case 'member_join': return clock + ' ' + who + (op !== '' ? ' 被 ' + op + ' 邀请加入了群聊' : ' 加入了群聊');
        case 'member_leave': return notice.subType === 'kick' || notice.subType === 'kick_me'
            ? clock + ' ' + who + (op !== '' ? ' 被 ' + op + ' 移出了群聊' : ' 被移出了群聊') : clock + ' ' + who + ' 退出了群聊';
        case 'group_admin': return clock + ' ' + who + (notice.subType === 'unset' ? ' 被取消了管理员' : ' 成为了管理员');
        case 'group_ban': {
            if (notice.subType === 'lift_ban')
                return clock + ' ' + who + ' 的禁言被解除了';
            const seconds = notice.duration !== undefined && notice.duration > 0 ? notice.duration : 0;
            return clock + ' ' + who + (seconds > 0 ? ' 被禁言 ' + seconds + ' 秒' : ' 被禁言了');
        }
        case 'group_upload': return clock + ' ' + who + ' 上传了文件' + (notice.fileName !== undefined && notice.fileName !== '' ? ' ' + notice.fileName : '');
        case 'group_card': return clock + ' ' + who + ' 修改了群名片';
        default: return null;
    }
}
