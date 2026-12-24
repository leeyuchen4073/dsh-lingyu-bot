import { constants } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { atomicWriteJson, DebouncedTask, readJsonFile } from '../../shared/store.js';
import { describeError, sessionIdForChat } from './chat.js';
export const MAPPING_FILE = 'chat-sessions.json';
const SENDERS_KEY = '@senders';
function hasOverride(s, now) {
    return s.interimOverride !== undefined
        || (s.presetOverride !== undefined && s.presetOverride !== '')
        || (s.workspacePath !== undefined && s.workspacePath !== '')
        || (s.silentUntil !== undefined && s.silentUntil > now)
        || (s.lastRetryText !== undefined && s.lastRetryText !== '')
        || s.lastRetryRole !== undefined;
}
/** 有持久设置写对象，否则写裸字符串；过期静音窗不落盘。 */
function persistEntry(sessionId, s, now) {
    if (s === undefined)
        return sessionId;
    const ws = s.workspacePath !== undefined && s.workspacePath !== '' ? s.workspacePath : undefined;
    const preset = s.presetOverride !== undefined && s.presetOverride !== '' ? s.presetOverride : undefined;
    const silent = s.silentUntil !== undefined && s.silentUntil > now ? s.silentUntil : undefined;
    const lastUserMessageAt = s.lastUserMessageAt !== undefined && s.lastUserMessageAt > 0 ? s.lastUserMessageAt : undefined;
    const lastRetryText = s.lastRetryText !== undefined && s.lastRetryText !== '' ? s.lastRetryText : undefined;
    const entry = {
        session: sessionId,
        ...(lastUserMessageAt !== undefined ? { lastUserMessageAt } : {}),
        ...(preset !== undefined ? { presetOverride: preset } : {}),
        ...(s.interimOverride !== undefined ? { interimOverride: s.interimOverride } : {}),
        ...(ws !== undefined ? { workspacePath: ws } : {}),
        ...(silent !== undefined ? { silentUntil: silent } : {}),
        ...(lastRetryText !== undefined ? { lastRetryText } : {}),
        ...(lastRetryText !== undefined && s.lastRetryRole !== undefined ? { lastRetryRole: s.lastRetryRole } : {}),
    };
    return Object.keys(entry).length === 1 ? sessionId : entry;
}
/** 把映射条目里的持久设置写回 chat settings；过期静音窗不恢复。 */
export function applyPersistedSettings(settings, entry, now) {
    if (typeof entry.presetOverride === 'string' && entry.presetOverride !== '')
        settings.presetOverride = entry.presetOverride;
    if (typeof entry.interimOverride === 'boolean')
        settings.interimOverride = entry.interimOverride;
    if (typeof entry.workspacePath === 'string' && entry.workspacePath !== '')
        settings.workspacePath = entry.workspacePath;
    if (typeof entry.silentUntil === 'number' && entry.silentUntil > now())
        settings.silentUntil = entry.silentUntil;
    if (typeof entry.lastUserMessageAt === 'number' && entry.lastUserMessageAt > 0)
        settings.lastUserMessageAt = entry.lastUserMessageAt;
    if (typeof entry.lastRetryText === 'string' && entry.lastRetryText !== '')
        settings.lastRetryText = entry.lastRetryText;
    if (entry.lastRetryRole === 'admin' || entry.lastRetryRole === 'member')
        settings.lastRetryRole = entry.lastRetryRole;
}
export function buildMappingPayload(mapping, chats, settingsByChat, now) {
    const out = {};
    const put = (chatId, sessionId) => { out[chatId] = persistEntry(sessionId, settingsByChat.get(chatId), now); };
    for (const [chatId, sessionId] of mapping)
        put(chatId, sessionId);
    for (const [chatId, session] of chats)
        put(chatId, String(session.sessionId));
    for (const [chatId, settings] of settingsByChat) {
        if (out[chatId] !== undefined)
            continue;
        if (!hasOverride(settings, now))
            continue;
        const entry = persistEntry(sessionIdForChat(chatId), settings, now);
        if (typeof entry !== 'string')
            out[chatId] = entry;
    }
    return out;
}
export class MappingStore {
    options;
    mapping = new Map();
    senderIds = new Map();
    saver;
    constructor(options) {
        this.options = options;
        this.saver = new DebouncedTask(options.debounceMs, () => this.saveMapping(), { unref: true });
    }
    async readState(name) {
        const dir = this.options.dir();
        return dir === '' ? { ok: false, reason: 'missing' } : readJsonFile(join(dir, name));
    }
    async writeState(name, payload) {
        const dir = this.options.dir();
        if (dir === '')
            return;
        try {
            await this.options.queue.run(() => atomicWriteJson(join(dir, name), payload));
        }
        catch (error) {
            this.options.log('warn', name + ' save failed: ' + describeError(error));
        }
    }
    async loadMapping(apply) {
        const result = await this.readState(MAPPING_FILE);
        if (!result.ok) {
            if (result.reason === 'invalid')
                await this.quarantine(result.error);
            else if (result.reason === 'io')
                this.options.log('warn', 'mapping read failed; starting fresh: ' + describeError(result.error));
        }
        else if (result.value === null || typeof result.value !== 'object' || Array.isArray(result.value)) {
            await this.quarantine(new Error('mapping file is not a JSON object'));
        }
        else {
            const data = result.value;
            const senders = data[SENDERS_KEY];
            if (senders !== null && typeof senders === 'object' && !Array.isArray(senders)) {
                for (const [id, value] of Object.entries(senders)) {
                    if (typeof value === 'string' && value !== '')
                        this.senderIds.set(id, value);
                }
            }
            for (const [key, raw] of Object.entries(data)) {
                const entry = typeof raw === 'string' ? { session: raw } : raw !== null && typeof raw === 'object' ? raw : undefined;
                if (entry === undefined || typeof entry.session !== 'string' || entry.session === '')
                    continue;
                const chatId = key;
                apply(chatId, entry);
                this.mapping.set(chatId, entry.session);
            }
        }
    }
    async quarantine(error) {
        this.options.log('warn', 'mapping file is corrupt; quarantining to .bak and starting fresh: ' + describeError(error));
        const dir = this.options.dir();
        if (dir === '')
            return;
        const file = join(dir, MAPPING_FILE);
        try {
            await copyFile(file, file + '.bak', constants.COPYFILE_EXCL);
        }
        catch (copyError) {
            if (copyError?.code !== 'EEXIST')
                this.options.log('warn', 'mapping .bak copy failed: ' + describeError(copyError));
        }
    }
    async saveMapping() {
        const payload = { ...this.options.buildMapping() };
        if (this.senderIds.size > 0)
            payload[SENDERS_KEY] = Object.fromEntries(this.senderIds);
        await this.writeState(MAPPING_FILE, payload);
    }
    scheduleMappingSave() { this.saver.schedule(); }
    cancelScheduledSave() { this.saver.cancel(); }
}
