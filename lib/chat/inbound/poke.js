import { formatShortClock, sanitizeNickname } from './message.js';
export const POKE_THROTTLE_MS = 3_000;
export const POKE_THROTTLE_MAX = 200;
export const POKE_THROTTLE_KEEP_MS = 60_000;
const whoOf = (nickname, id) => { const name = sanitizeNickname(nickname ?? ''); return name !== '' ? name + ':' + id : id; };
export class PokeHandler {
    throttle = new Map();
    selfId;
    now;
    log;
    constructor(options) { this.selfId = options.selfId; this.now = options.now ?? (() => Date.now()); this.log = options.log ?? (() => undefined); }
    handle(notice) {
        const self = this.selfId() !== '' ? this.selfId() : notice.selfId;
        if (notice.userId === '' || notice.userId === self)
            return null;
        const targetId = notice.targetId ?? '';
        const targetIsBot = targetId === '' || targetId === self;
        const groupMatch = /^group:(\d+)$/.exec(notice.target);
        if (!targetIsBot) {
            if (groupMatch === null)
                return null;
            return { ambient: formatShortClock(notice.time) + ' ' + whoOf(notice.nickname, notice.userId) + ' 戳了 ' + whoOf(notice.targetNickname, targetId) };
        }
        const at = this.now();
        const key = (groupMatch !== null ? 'group:' + groupMatch[1] : 'private:' + notice.userId) + ':' + notice.userId;
        const last = this.throttle.get(key);
        if (last !== undefined && at - last < POKE_THROTTLE_MS) {
            this.log('debug', '戳一戳节流中，已忽略: ' + key);
            return null;
        }
        if (this.throttle.size > POKE_THROTTLE_MAX)
            for (const [k, seenAt] of this.throttle)
                if (at - seenAt >= POKE_THROTTLE_KEEP_MS)
                    this.throttle.delete(k);
        this.throttle.set(key, at);
        const segments = [{ type: 'text', data: { text: '[戳一戳]' } }];
        if (groupMatch !== null && self !== '')
            segments.push({ type: 'at', data: { qq: self } });
        return {
            pseudo: {
                type: 'message', target: notice.target, userId: notice.userId, selfId: self, messageId: 'poke-' + at,
                time: Math.floor(at / 1000), nickname: notice.nickname ?? '', segments,
            },
        };
    }
}
