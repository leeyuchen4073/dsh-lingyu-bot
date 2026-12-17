import { join } from 'node:path';
import { parsePlainEnvelope } from '../../shared/plain-envelope.js';
import { atomicWriteJson, DebouncedTask, readJsonFile, SerialQueue } from '../../shared/store.js';
import { describeError } from './chat.js';
export const TAIL_MAX_MESSAGES = 8;
export const TAIL_MAX_MESSAGES_LIMIT = 50;
export const TAIL_TEXT_MAX = 300;
export const TAILS_FILE = 'chat-tails.json';
export const TAIL_SAVE_DEBOUNCE_MS = 800;
const SAME_TURN_MS = 30_000;
export const NEW_SESSION_GREETING_PROMPT = '（可自然接话；不想说就写 [[不回]]。）';
export const NEW_SESSION_GREETING_BARE = '（新会话。可自然接话；不想说就写 [[不回]]。）';
export function normalizeTailText(text) {
    const source = String(text ?? '');
    const plain = parsePlainEnvelope(source);
    if (plain !== null)
        return plain.body.trim();
    return source
        .replace(/<msg\b[^>]*>([\s\S]*?)<\/msg>/g, '$1')
        .replace(/<inject\b[^>]*>([\s\S]*?)<\/inject>/g, '$1')
        .replace(/^(?:\[[^\]\n]{1,40}\] ?){1,3}/, '')
        .trim();
}
export function buildGreetingPrompt(tail) {
    if (!Array.isArray(tail) || tail.length === 0)
        return NEW_SESSION_GREETING_BARE;
    const lines = tail.map(item => item.role === 'assistant'
        ? '我：' + item.text
        : (item.from !== undefined && item.from !== '' ? item.from : '你') + '：' + item.text);
    return '（新会话。之前几句：）\n' + lines.join('\n') + '\n\n' + NEW_SESSION_GREETING_PROMPT;
}
function clampTailMax(value) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.min(TAIL_MAX_MESSAGES_LIMIT, Math.floor(value)) : TAIL_MAX_MESSAGES;
}
export class ChatTails {
    stateDir;
    log;
    maxMessages;
    now;
    queue = new SerialQueue();
    saver;
    cache;
    loading;
    pending = [];
    turns = new Map();
    constructor(options) {
        this.stateDir = options.stateDir;
        this.log = options.log ?? (() => undefined);
        this.now = options.now ?? (() => Date.now());
        this.maxMessages = clampTailMax(options.maxMessages);
        this.saver = new DebouncedTask(options.saveDebounceMs ?? TAIL_SAVE_DEBOUNCE_MS, () => this.save(), { unref: true });
    }
    get path() { return this.stateDir === '' ? '' : join(this.stateDir, TAILS_FILE); }
    applyConfig(maxMessages) { this.maxMessages = clampTailMax(maxMessages); }
    preload() { void this.load(); }
    async read(chatId) {
        const list = (await this.load())[chatId];
        return Array.isArray(list) ? list : [];
    }
    load() {
        return this.loading ??= (async () => {
            const file = this.path;
            const result = file === '' ? undefined : await readJsonFile(file);
            const parsed = result?.ok === true ? result.value : null;
            this.cache ??= typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : {};
            for (const item of this.pending.splice(0))
                this.append(this.cache, item.chatId, item.role, item.text, item.from);
            return this.cache;
        })();
    }
    push(chatId, role, text, from) {
        const body = normalizeTailText(text);
        if (body === '')
            return;
        if (this.cache === undefined) {
            this.pending.push({ chatId, role, text: body, ...(from !== undefined ? { from } : {}) });
            return;
        }
        this.append(this.cache, chatId, role, body, from);
    }
    append(cache, chatId, role, body, from) {
        const now = this.now();
        const list = Array.isArray(cache[chatId]) ? cache[chatId] : [];
        const last = list[list.length - 1];
        const turn = this.turns.get(chatId) ?? { seq: 0, at: 0 };
        if (role === 'assistant' && last?.role === 'assistant' && last.turn === turn.seq && turn.at > now - SAME_TURN_MS) {
            if (body.length > last.text.length)
                last.text = body.slice(0, TAIL_TEXT_MAX);
        }
        else {
            turn.seq += 1;
            const entry = { role, text: body.slice(0, TAIL_TEXT_MAX), turn: turn.seq };
            if (from !== undefined && from !== '')
                entry.from = from;
            list.push(entry);
        }
        while (list.length > this.maxMessages)
            list.shift();
        cache[chatId] = list;
        turn.at = now;
        this.turns.set(chatId, turn);
        this.saver.schedule();
    }
    drop(chatId) {
        if (this.cache === undefined || this.cache[chatId] === undefined)
            return;
        this.cache[chatId] = [];
        this.turns.delete(chatId);
        this.saver.schedule();
    }
    async save() {
        if (this.cache === undefined || this.path === '')
            return;
        try {
            await this.queue.run(() => atomicWriteJson(this.path, this.cache));
        }
        catch (error) {
            this.log('warn', 'chat-tails 落盘失败: ' + describeError(error));
        }
    }
    async stop() {
        this.saver.cancel();
        await this.save();
        await this.queue.idle();
    }
}
