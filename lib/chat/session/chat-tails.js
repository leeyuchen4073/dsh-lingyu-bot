/**
 * 上下文尾巴：/new 时把上一会话最后几句带进新会话。落盘 stateDir/chat-tails.json；
 * 每 chat 最近 N 条、每条 300 字符、防抖 800ms；缓存未加载时 push 先进队列，load 完成后补进。
 */
import { join } from 'node:path';
import { atomicWriteJson, DebouncedTask, readJsonFile, SerialQueue } from '../../shared/store.js';
export const TAIL_MAX_MESSAGES = 8;
export const TAIL_MAX_MESSAGES_LIMIT = 50;
export const TAIL_TEXT_MAX = 300;
export const TAILS_FILE = 'chat-tails.json';
export const TAIL_SAVE_DEBOUNCE_MS = 800;
const SAME_TURN_MS = 30_000;
export const NEW_SESSION_GREETING_PROMPT = '（可自然接话；不想说就写 [[不回]]。）';
export const NEW_SESSION_GREETING_BARE = '（新会话。可自然接话；不想说就写 [[不回]]。）';
const INDENT = String.fromCharCode(0x3000, 0x3000);
const CLOCK = '\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}';
const SHORT_ID = '#[^\\s\\]]{1,40}';
const PLAIN_PRIVATE_RE = new RegExp('^(?:\\[(?:' + SHORT_ID + ')\\] )?' + CLOCK + ' [^\\n：]{1,40}(?::\\d{1,20})?(?:（语音）)? 私聊你：$');
const PLAIN_GROUP_RE = new RegExp('^(?:\\[(?:' + SHORT_ID + ')\\] )?' + CLOCK + ' \\((?:管理员|成员|受限用户)\\) [^\\n]{1,40}:\\d{1,20} (?:群聊@你|群聊)：$');
function plainBody(text) {
    const lines = text.split('\n');
    if (lines.length < 2 || (!PLAIN_PRIVATE_RE.test(lines[0]) && !PLAIN_GROUP_RE.test(lines[0])))
        return undefined;
    const rest = lines.slice(1);
    if (!rest.every(line => line === '' || line.startsWith(INDENT)))
        return undefined;
    return rest.map(line => (line.startsWith(INDENT) ? line.slice(INDENT.length) : line)).join('\n').trim();
}
/** 只留人读的原话：剥 tag（<msg>/<user_message>）与 plain（抬头+缩进）信封及可信元数据前缀，两种格式都认。 */
export function normalizeTailText(text) {
    const source = String(text ?? '');
    const plain = plainBody(source);
    if (plain !== undefined)
        return plain;
    let out = source
        .replace(/<user_message\b[^>]*>([\s\S]*?)<\/user_message>/g, '$1')
        .replace(/<msg\b[^>]*>([\s\S]*?)<\/msg>/g, '$1');
    for (let index = 0; index < 3; index += 1) {
        if (!/^\[[^\]\n]{1,40}\] ?/.test(out))
            break;
        out = out.replace(/^\[[^\]\n]{1,40}\] ?/, '');
    }
    return out.trim();
}
export function buildGreetingPrompt(tail) {
    if (!Array.isArray(tail) || tail.length === 0)
        return NEW_SESSION_GREETING_BARE;
    const lines = tail.map(item => {
        if (item.role === 'assistant')
            return '我：' + item.text;
        return (typeof item.from === 'string' && item.from !== '' ? item.from : '你') + '：' + item.text;
    });
    return '（新会话。之前几句：）\n' + lines.join('\n') + '\n\n' + NEW_SESSION_GREETING_PROMPT;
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
    turnAt = new Map();
    turnSeq = new Map();
    constructor(options) {
        this.stateDir = options.stateDir;
        this.log = options.log ?? (() => undefined);
        this.now = options.now ?? (() => Date.now());
        const wanted = options.maxMessages;
        this.maxMessages = typeof wanted === 'number' && Number.isFinite(wanted) && wanted > 0 ? Math.min(TAIL_MAX_MESSAGES_LIMIT, Math.floor(wanted)) : TAIL_MAX_MESSAGES;
        this.saver = new DebouncedTask(options.saveDebounceMs ?? TAIL_SAVE_DEBOUNCE_MS, () => this.save(), { unref: true });
    }
    get path() {
        return this.stateDir === '' ? '' : join(this.stateDir, TAILS_FILE);
    }
    applyConfig(maxMessages) {
        this.maxMessages = typeof maxMessages === 'number' && Number.isFinite(maxMessages) && maxMessages > 0 ? Math.min(TAIL_MAX_MESSAGES_LIMIT, Math.floor(maxMessages)) : TAIL_MAX_MESSAGES;
    }
    /** 启动预热：提前读盘；加载完成前的 push 会先进队列，由 load 补进。 */
    preload() { void this.load(); }
    async read(chatId) {
        await this.load();
        const list = this.cache?.[chatId];
        return Array.isArray(list) ? list : [];
    }
    load() {
        this.loading ??= (async () => {
            let parsed;
            const file = this.path;
            if (file !== '') {
                const result = await readJsonFile(file);
                if (result.ok)
                    parsed = result.value;
            }
            this.cache ??= parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
            for (const item of this.pending.splice(0))
                this.push(item.chatId, item.role, item.text, item.from);
            return this.cache;
        })();
        return this.loading;
    }
    /** 同一回合连着来的 assistant 输出并成一条（留最长的）；超上限淘汰最旧。 */
    push(chatId, role, text, from) {
        const body = normalizeTailText(text);
        if (body === '')
            return;
        if (this.cache === undefined) {
            this.pending.push({ chatId, role, text: body, ...(from !== undefined ? { from } : {}) });
            return;
        }
        const now = this.now();
        const sameTurn = (this.turnAt.get(chatId) ?? 0) > now - SAME_TURN_MS;
        const list = Array.isArray(this.cache[chatId]) ? this.cache[chatId] : [];
        const last = list[list.length - 1];
        const seq = this.turnSeq.get(chatId) ?? 0;
        if (role === 'assistant' && sameTurn && last !== undefined && last.role === 'assistant' && last.turn === seq) {
            if (body.length > last.text.length)
                last.text = body.slice(0, TAIL_TEXT_MAX);
        }
        else {
            const next = seq + 1;
            const entry = { role, text: body.slice(0, TAIL_TEXT_MAX), turn: next };
            if (from !== undefined && from !== '')
                entry.from = from;
            list.push(entry);
            this.turnSeq.set(chatId, next);
        }
        while (list.length > this.maxMessages)
            list.shift();
        this.cache[chatId] = list;
        this.turnAt.set(chatId, now);
        this.saver.schedule();
    }
    drop(chatId) {
        if (this.cache === undefined || this.cache[chatId] === undefined)
            return;
        this.cache[chatId] = [];
        this.saver.schedule();
    }
    async save() {
        if (this.cache === undefined || this.path === '')
            return;
        try {
            await this.queue.run(() => atomicWriteJson(this.path, this.cache));
        }
        catch (error) {
            this.log('warn', 'chat-tails 落盘失败: ' + String(error instanceof Error ? error.message : error));
        }
    }
    async stop() {
        this.saver.cancel();
        await this.save();
        await this.queue.idle();
    }
}
