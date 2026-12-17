import { appendFile, mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SerialQueue } from '../../shared/store.js';
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_TEXT = 4000;
const SEARCH_LIMIT = 20;
const SEARCH_MAX = 50;
const RETENTION_DAYS = 7;
const DEFAULT_ASSISTANT = '我';
const PRUNE_INTERVAL_MS = 60 * 60 * 1000;
const describeError = (error) => (error instanceof Error ? (error.message !== '' ? error.message : error.name) : String(error));
const clampInt = (value, min, max, fallback) => typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.floor(value))) : fallback;
const baseName = (chatId) => String(chatId).replace(/[^A-Za-z0-9_-]/g, '-');
export function historyFilePath(dir, chatId) {
    return join(dir, baseName(chatId) + '.jsonl');
}
function parseEntry(line) {
    let value;
    try {
        value = JSON.parse(line);
    }
    catch {
        return undefined;
    }
    if (value === null || typeof value !== 'object' || Array.isArray(value))
        return undefined;
    const row = value;
    if (typeof row.text !== 'string' || row.text === '')
        return undefined;
    if (row.role !== 'user' && row.role !== 'assistant')
        return undefined;
    if (typeof row.ts !== 'number' || !Number.isFinite(row.ts))
        return undefined;
    return {
        ts: row.ts, role: row.role, name: typeof row.name === 'string' ? row.name : '', text: row.text,
        ...(typeof row.userId === 'string' && row.userId !== '' ? { userId: row.userId } : {}),
        ...(typeof row.messageId === 'string' && row.messageId !== '' ? { messageId: row.messageId } : {}),
    };
}
function lineTs(line) {
    try {
        const value = JSON.parse(line);
        return value !== null && typeof value === 'object' && typeof value.ts === 'number' && Number.isFinite(value.ts) ? value.ts : undefined;
    }
    catch {
        return undefined;
    }
}
async function listChatFiles(dir, chatId) {
    const base = baseName(chatId);
    let names;
    try {
        names = await readdir(dir);
    }
    catch {
        return [];
    }
    const active = base + '.jsonl';
    const rotated = [];
    for (const name of names) {
        if (name === active || !name.startsWith(base + '.') || !name.endsWith('.jsonl'))
            continue;
        const stamp = Number(name.slice(base.length + 1, -'.jsonl'.length));
        if (Number.isFinite(stamp))
            rotated.push({ name, stamp });
    }
    rotated.sort((a, b) => b.stamp - a.stamp);
    return [active, ...rotated.map(item => item.name)];
}
export class ChatHistory {
    dir;
    log;
    now;
    maxBytes;
    maxText;
    retentionMs;
    queue = new SerialQueue();
    sizes = new Map();
    rotationSeq = 0;
    lastPruneAt = 0;
    constructor(options) {
        this.dir = options.dir;
        this.log = options.log ?? (() => undefined);
        this.now = options.now ?? (() => Date.now());
        this.maxBytes = Math.max(1024, Math.floor(options.maxBytes ?? MAX_BYTES));
        this.maxText = Math.max(1, Math.floor(options.maxText ?? MAX_TEXT));
        this.retentionMs = RETENTION_DAYS * 24 * 60 * 60 * 1000;
    }
    record(input) {
        const text = String(input.text ?? '').replace(/\u0000/g, '').trim();
        if (text === '' || this.dir === '')
            return;
        const group = String(input.chatId).startsWith('group:');
        const userId = input.role === 'user' && group && input.userId !== undefined && input.userId !== '' ? String(input.userId) : undefined;
        const fallbackName = input.role === 'assistant' ? DEFAULT_ASSISTANT : input.userId ?? '';
        const rawName = input.name ?? fallbackName;
        const cleaned = String(rawName).replace(/\s+/g, ' ').trim().slice(0, 64);
        const name = cleaned !== '' ? cleaned : fallbackName;
        const entry = {
            ts: typeof input.ts === 'number' && Number.isFinite(input.ts) ? input.ts : this.now(),
            role: input.role, name,
            text: text.length > this.maxText ? text.slice(0, this.maxText) : text,
            ...(userId !== undefined ? { userId } : {}),
            ...(input.messageId !== undefined && input.messageId !== '' ? { messageId: input.messageId } : {}),
        };
        this.maybePrune();
        this.enqueue(input.chatId, entry);
    }
    enqueue(chatId, entry) {
        void this.queue.run(() => this.append(chatId, entry)).catch(error => this.log('warn', '历史记录写入失败: ' + describeError(error)));
    }
    async append(chatId, entry) {
        await mkdir(this.dir, { recursive: true });
        const file = historyFilePath(this.dir, chatId);
        let size = this.sizes.get(file);
        if (size === undefined) {
            try {
                size = (await stat(file)).size;
            }
            catch {
                size = 0;
            }
        }
        const line = JSON.stringify(entry) + '\n';
        const bytes = Buffer.byteLength(line);
        if (size > 0 && size + bytes > this.maxBytes) {
            const rotated = join(this.dir, baseName(chatId) + '.' + (this.now() * 1000 + this.rotationSeq) + '.jsonl');
            this.rotationSeq += 1;
            await rename(file, rotated);
            size = 0;
        }
        await appendFile(file, line, { encoding: 'utf8', mode: 0o600 });
        this.sizes.set(file, size + bytes);
    }
    maybePrune() {
        const now = this.now();
        if (this.lastPruneAt !== 0 && now - this.lastPruneAt < PRUNE_INTERVAL_MS)
            return;
        this.lastPruneAt = now;
        void this.queue.run(() => this.pruneNow()).catch(error => this.log('warn', '历史记录清理失败: ' + describeError(error)));
    }
    prune() {
        if (this.dir === '')
            return Promise.resolve();
        return this.queue.run(() => this.pruneNow());
    }
    async pruneNow() {
        const cutoff = this.now() - this.retentionMs;
        let names;
        try {
            names = await readdir(this.dir);
        }
        catch {
            return;
        }
        let changed = false;
        for (const name of names) {
            if (!/^(?:private|group)-.+\.jsonl$/.test(name))
                continue;
            const file = join(this.dir, name);
            let raw;
            try {
                raw = await readFile(file, 'utf8');
            }
            catch {
                continue;
            }
            const lines = raw.split(/\r?\n/).filter(line => line.trim() !== '');
            const kept = lines.filter(line => { const ts = lineTs(line); return ts !== undefined && ts >= cutoff; });
            if (kept.length === lines.length)
                continue;
            changed = true;
            if (kept.length === 0) {
                await unlink(file).catch(() => undefined);
                continue;
            }
            const temp = file + '.tmp';
            try {
                await writeFile(temp, kept.join('\n') + '\n', { encoding: 'utf8', mode: 0o600 });
                await rename(temp, file);
            }
            catch (error) {
                await unlink(temp).catch(() => undefined);
                throw error;
            }
        }
        if (changed)
            this.sizes.clear();
    }
    async search(chatId, query = {}) {
        if (this.dir === '')
            return { items: [], more: false };
        const terms = String(query.keyword ?? '').trim().toLowerCase().split(/\s+/).filter(term => term !== '');
        const sender = String(query.sender ?? '').trim().toLowerCase();
        const cutoff = this.now() - this.retentionMs;
        const privatePeer = chatId.startsWith('private:') ? chatId.slice('private:'.length) : '';
        const take = clampInt(query.limit, 1, SEARCH_MAX, SEARCH_LIMIT);
        const skip = clampInt(query.offset, 0, Number.MAX_SAFE_INTEGER, 0);
        const items = [];
        let matched = 0;
        for (const name of await listChatFiles(this.dir, chatId)) {
            let raw;
            try {
                raw = await readFile(join(this.dir, name), 'utf8');
            }
            catch {
                continue;
            }
            const lines = raw.split(/\r?\n/);
            for (let index = lines.length - 1; index >= 0; index -= 1) {
                const line = lines[index];
                if (line === undefined || line.trim() === '')
                    continue;
                const entry = parseEntry(line);
                if (entry === undefined || entry.ts < cutoff)
                    continue;
                if (query.from !== undefined && entry.ts < query.from)
                    continue;
                if (query.to !== undefined && entry.ts > query.to)
                    continue;
                const uid = entry.userId ?? (privatePeer !== '' && entry.role === 'user' ? privatePeer : '');
                if (sender !== '' && uid.toLowerCase() !== sender && !entry.name.toLowerCase().includes(sender))
                    continue;
                if (terms.length > 0) {
                    const haystack = (entry.text + '\n' + entry.name + '\n' + uid).toLowerCase();
                    if (!terms.every(term => haystack.includes(term)))
                        continue;
                }
                matched += 1;
                if (matched <= skip)
                    continue;
                if (items.length >= take)
                    return { items, more: true };
                items.push(entry);
            }
        }
        return { items, more: false };
    }
    async flush() {
        await this.queue.idle();
    }
}
