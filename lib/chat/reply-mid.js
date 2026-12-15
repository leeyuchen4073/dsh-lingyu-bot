/**
 * #N 短号账本：入站记「#N → 真实 message_id」（record/formatShortMid），出站/actions 解析 [[reply:#N]]/reply_to（resolve）。
 * 落盘 stateDir/reply-mids.json；每 chat 200 条、100 chat、去抖 1s 原子写；数据不进 shared。
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
export const REPLY_MIDS_FILE = 'reply-mids.json';
export const REPLY_MID_MAX_PER_CHAT = 200;
export const REPLY_MID_MAX_CHATS = 100;
export const REPLY_MID_SAVE_DEBOUNCE_MS = 1_000;
export class ReplyMidLedger {
    chats = new Map();
    file;
    io = {};
    timer;
    dirty = false;
    /** 绑定持久文件并读回；损坏/不存在都当空账本。 */
    attach(file, io = {}) { this.file = file; this.io = io; this.load(); }
    load() {
        if (this.file === undefined)
            return;
        let parsed;
        try {
            parsed = JSON.parse((this.io.readText ?? (path => readFileSync(path, 'utf8')))(this.file));
        }
        catch {
            return;
        }
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))
            return;
        for (const [chatId, value] of Object.entries(parsed)) {
            if (chatId === '' || value === null || typeof value !== 'object' || Array.isArray(value))
                continue;
            const entry = value;
            const ids = new Map();
            for (const pair of Array.isArray(entry.ids) ? entry.ids : []) {
                if (!Array.isArray(pair) || pair.length !== 2)
                    continue;
                const seq = Number(pair[0]);
                const id = pair[1];
                if (Number.isInteger(seq) && seq > 0 && typeof id === 'string' && id.trim() !== '' && id.length <= 64)
                    ids.set(seq, id);
            }
            while (ids.size > REPLY_MID_MAX_PER_CHAT) {
                const oldest = ids.keys().next();
                if (oldest.done === true)
                    break;
                ids.delete(oldest.value);
            }
            // 重开时 next 必须大于已有最大序号（避免重号）；坏值从 1 重来
            let next = Number(entry.next);
            if (!Number.isInteger(next) || next < 1)
                next = 1;
            for (const seq of ids.keys())
                if (seq >= next)
                    next = seq + 1;
            const at = Number(entry.at);
            this.chats.set(chatId, { next, ids, at: Number.isFinite(at) && at > 0 ? at : 0 });
        }
        this.prune();
    }
    /** 记一条收到的消息，返回短号；空 message_id 不占号。 */
    record(chatId, messageId, at = Date.now()) {
        const id = typeof messageId === 'string' ? messageId.trim() : '';
        if (id === '')
            return undefined;
        let entry = this.chats.get(chatId);
        if (entry === undefined) {
            entry = { next: 1, ids: new Map(), at };
            this.chats.set(chatId, entry);
        }
        const seq = entry.next;
        entry.next += 1;
        entry.ids.set(seq, id);
        entry.at = at;
        if (entry.ids.size > REPLY_MID_MAX_PER_CHAT) {
            const oldest = entry.ids.keys().next();
            if (oldest.done !== true)
                entry.ids.delete(oldest.value);
        }
        this.prune();
        this.dirty = true;
        this.schedule();
        return seq;
    }
    /** 解析引用目标：`#N` 查本 chat 账本；真实 message_id（不带 #）原样放行；解不出返回 undefined。 */
    resolve(chatId, token) {
        const raw = typeof token === 'string' ? token.trim() : '';
        if (raw === '')
            return undefined;
        if (!raw.startsWith('#'))
            return raw;
        const seq = Number(raw.slice(1));
        return Number.isInteger(seq) && seq > 0 ? this.chats.get(chatId)?.ids.get(seq) : undefined;
    }
    forget(chatId) { if (this.chats.delete(chatId)) {
        this.dirty = true;
        this.schedule();
    } }
    reset() { this.chats.clear(); this.dirty = true; this.flush(); }
    /** 立即原子落盘；没改过不写；写盘失败不影响记账（保持 dirty，下次再试）。 */
    flush() {
        this.clearTimer();
        if (this.file === undefined || !this.dirty)
            return;
        const payload = {};
        for (const [chatId, entry] of this.chats)
            payload[chatId] = { next: entry.next, ids: [...entry.ids.entries()], at: entry.at };
        const text = JSON.stringify(payload);
        try {
            if (this.io.writeText !== undefined)
                this.io.writeText(this.file, text);
            else {
                mkdirSync(dirname(this.file), { recursive: true });
                writeFileSync(this.file + '.tmp', text, 'utf8');
                renameSync(this.file + '.tmp', this.file);
            }
            this.dirty = false;
        }
        catch {
            // 写盘失败：保持 dirty，下次 record/forget 或 stop 再试
        }
    }
    stop() { this.flush(); this.clearTimer(); this.chats.clear(); this.dirty = false; }
    prune() {
        if (this.chats.size <= REPLY_MID_MAX_CHATS)
            return;
        const keep = [...this.chats.entries()].sort((a, b) => b[1].at - a[1].at).slice(0, REPLY_MID_MAX_CHATS);
        this.chats.clear();
        for (const [chatId, entry] of keep)
            this.chats.set(chatId, entry);
        this.dirty = true;
    }
    schedule() {
        if (this.timer !== undefined || this.file === undefined)
            return;
        this.timer = setTimeout(() => { this.timer = undefined; this.flush(); }, REPLY_MID_SAVE_DEBOUNCE_MS);
        this.timer.unref?.();
    }
    clearTimer() {
        if (this.timer === undefined)
            return;
        clearTimeout(this.timer);
        this.timer = undefined;
    }
}
export function formatShortMid(seq) { return '#' + String(seq); }
/** 进程级单例：bridge 启动时 attach(join(stateDir, REPLY_MIDS_FILE))、停止 stop()；测试用独立实例。 */
export const replyMidLedger = new ReplyMidLedger();
