import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
export const NICKNAMES_FILE = 'chat-nicknames.json';
const SAVE_DEBOUNCE_MS = 1_000;
export class NicknameStore {
    file;
    chats = new Map();
    loaded = false;
    dirty = false;
    timer;
    constructor(file) { this.file = file; }
    get(chatId, userId) {
        this.load();
        return this.chats.get(chatId)?.get(userId) ?? '';
    }
    remember(chatId, userId, nickname) {
        const name = typeof nickname === 'string' ? nickname.trim() : '';
        if (chatId === '' || userId === '' || name === '')
            return;
        this.load();
        let users = this.chats.get(chatId);
        if (users === undefined) {
            users = new Map();
            this.chats.set(chatId, users);
        }
        if (users.get(userId) === name)
            return;
        users.set(userId, name);
        this.touch();
    }
    flush() {
        this.clearTimer();
        if (!this.dirty || this.file === '')
            return;
        const payload = {};
        for (const [chatId, users] of this.chats)
            payload[chatId] = Object.fromEntries(users);
        try {
            mkdirSync(dirname(this.file), { recursive: true });
            writeFileSync(this.file + '.tmp', JSON.stringify(payload, null, 2), 'utf8');
            renameSync(this.file + '.tmp', this.file);
            this.dirty = false;
        }
        catch { /* 落盘失败不影响入站 */ }
    }
    stop() { this.flush(); }
    load() {
        if (this.loaded)
            return;
        this.loaded = true;
        if (this.file === '')
            return;
        let parsed;
        try {
            parsed = JSON.parse(readFileSync(this.file, 'utf8'));
        }
        catch {
            return;
        }
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))
            return;
        for (const [chatId, users] of Object.entries(parsed)) {
            if (chatId === '' || users === null || typeof users !== 'object' || Array.isArray(users))
                continue;
            const map = new Map();
            for (const [userId, value] of Object.entries(users)) {
                if (userId === '' || typeof value !== 'string')
                    continue;
                const name = value.trim();
                if (name !== '')
                    map.set(userId, name);
            }
            if (map.size > 0)
                this.chats.set(chatId, map);
        }
    }
    touch() {
        this.dirty = true;
        if (this.timer !== undefined || this.file === '')
            return;
        this.timer = setTimeout(() => { this.timer = undefined; this.flush(); }, SAVE_DEBOUNCE_MS);
        this.timer.unref?.();
    }
    clearTimer() {
        if (this.timer === undefined)
            return;
        clearTimeout(this.timer);
        this.timer = undefined;
    }
}
