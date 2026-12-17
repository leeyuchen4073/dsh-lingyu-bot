import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
export const REPLY_MIDS_FILE = 'reply-mids.json';
export const REPLY_MID_MAX_PER_CHAT = 200;
export const REPLY_MID_MAX_CHATS = 100;
export const REPLY_MID_SAVE_DEBOUNCE_MS = 1_000;
const trimIds = (ids) => { while (ids.size > REPLY_MID_MAX_PER_CHAT) {
    const oldest = ids.keys().next();
    if (oldest.done === true)
        break;
    ids.delete(oldest.value);
} };
export class ReplyMidLedger {
    chats = new Map();
    file;
    io = {};
    timer;
    dirty = false;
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
            trimIds(ids);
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
        trimIds(entry.ids);
        this.prune();
        this.touch();
        return seq;
    }
    resolve(chatId, token) {
        const raw = typeof token === 'string' ? token.trim() : '';
        if (raw === '')
            return undefined;
        if (!raw.startsWith('#'))
            return raw;
        const seq = Number(raw.slice(1));
        return Number.isInteger(seq) && seq > 0 ? this.chats.get(chatId)?.ids.get(seq) : undefined;
    }
    forget(chatId) { if (this.chats.delete(chatId))
        this.touch(); }
    reset() { this.chats.clear(); this.dirty = true; this.flush(); }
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
        }
    }
    stop() { this.flush(); this.chats.clear(); this.dirty = false; }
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
    clearTimer() { if (this.timer === undefined)
        return; clearTimeout(this.timer); this.timer = undefined; }
    touch() { this.dirty = true; this.schedule(); }
}
export function formatShortMid(seq) { return '#' + String(seq); }
export const replyMidLedger = new ReplyMidLedger();
