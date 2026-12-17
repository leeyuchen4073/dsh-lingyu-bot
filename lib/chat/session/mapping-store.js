import { constants } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { atomicWriteJson, DebouncedTask, readJsonFile } from '../../shared/store.js';
import { describeError, sessionIdForChat } from './chat.js';
export const MAPPING_FILE = 'chat-sessions.json';
export const RETIRED_FILE = 'retired-sessions.json';
export const SWITCHABLE_FILE = 'switchable-sessions.json';
export const SWITCHABLE_CAP = 20;
/** 有持久设置写对象，否则写裸字符串；过期静音窗不落盘。 */
function persistEntry(sessionId, s, now) {
    const ws = s?.workspacePath !== undefined && s.workspacePath !== '' ? s.workspacePath : undefined;
    const preset = s?.presetOverride !== undefined && s.presetOverride !== '' ? s.presetOverride : undefined;
    const silent = s?.silentUntil !== undefined && s.silentUntil > now ? s.silentUntil : undefined;
    const lastUserMessageAt = s?.lastUserMessageAt !== undefined && s.lastUserMessageAt > 0 ? s.lastUserMessageAt : undefined;
    if (s === undefined || (preset === undefined && s.interimOverride === undefined && s.goal === undefined && ws === undefined && silent === undefined && lastUserMessageAt === undefined))
        return sessionId;
    return {
        session: sessionId,
        ...(lastUserMessageAt !== undefined ? { lastUserMessageAt } : {}),
        ...(preset !== undefined ? { presetOverride: preset } : {}),
        ...(s.interimOverride !== undefined ? { interimOverride: s.interimOverride } : {}),
        ...(s.goal !== undefined ? { goal: s.goal } : {}),
        ...(ws !== undefined ? { workspacePath: ws } : {}),
        ...(silent !== undefined ? { silentUntil: silent } : {}),
    };
}
export function buildMappingPayload(mapping, chats, settingsByChat, isBlocked, now) {
    const out = {};
    const put = (chatId, sessionId) => { if (!isBlocked(sessionId))
        out[chatId] = persistEntry(sessionId, settingsByChat.get(chatId), now); };
    for (const [chatId, sessionId] of mapping)
        put(chatId, sessionId);
    for (const [chatId, session] of chats)
        put(chatId, String(session.sessionId));
    for (const [chatId, settings] of settingsByChat) {
        if (out[chatId] !== undefined)
            continue;
        const hasOverride = settings.interimOverride !== undefined || settings.goal !== undefined
            || (settings.presetOverride !== undefined && settings.presetOverride !== '')
            || (settings.workspacePath !== undefined && settings.workspacePath !== '') || (settings.silentUntil !== undefined && settings.silentUntil > now);
        if (!hasOverride)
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
    retired = new Set();
    switchable = new Map();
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
            return;
        }
        if (result.value === null || typeof result.value !== 'object' || Array.isArray(result.value)) {
            await this.quarantine(new Error('mapping file is not a JSON object'));
            return;
        }
        for (const [key, raw] of Object.entries(result.value)) {
            const entry = typeof raw === 'string' ? { session: raw } : raw !== null && typeof raw === 'object' ? raw : undefined;
            if (entry === undefined || typeof entry.session !== 'string' || entry.session === '')
                continue;
            const chatId = key;
            apply(chatId, entry);
            this.mapping.set(chatId, entry.session);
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
    async saveMapping() { await this.writeState(MAPPING_FILE, this.options.buildMapping()); }
    scheduleMappingSave() { this.saver.schedule(); }
    cancelScheduledSave() { this.saver.cancel(); }
    async readWarn(name, keep) {
        const result = await this.readState(name);
        if (result.ok)
            return { value: result.value };
        if (result.reason !== 'missing')
            this.options.log('warn', name.replace('.json', '') + ' read failed; keeping the current ' + keep + ': ' + describeError(result.error));
        return undefined;
    }
    async loadRetired() {
        const result = await this.readWarn(RETIRED_FILE, 'set');
        if (result === undefined)
            return;
        if (!Array.isArray(result.value)) {
            this.options.log('warn', 'retired-sessions file is not a JSON array; ignoring');
            return;
        }
        this.retired.clear();
        for (const id of result.value)
            if (typeof id === 'string' && id !== '')
                this.retired.add(id);
    }
    async saveRetired() { await this.writeState(RETIRED_FILE, [...this.retired]); }
    async loadSwitchable() {
        const result = await this.readWarn(SWITCHABLE_FILE, 'lists');
        if (result === undefined)
            return;
        if (result.value === null || typeof result.value !== 'object' || Array.isArray(result.value)) {
            this.options.log('warn', 'switchable-sessions file is not a JSON object; ignoring');
            return;
        }
        const loaded = new Map();
        for (const [chatId, list] of Object.entries(result.value)) {
            if (!Array.isArray(list))
                continue;
            const entries = list
                .filter((entry) => entry !== null && typeof entry === 'object'
                && typeof entry.id === 'string'
                && typeof entry.retiredAt === 'number')
                .sort((a, b) => a.retiredAt - b.retiredAt)
                .slice(-SWITCHABLE_CAP);
            if (entries.length > 0)
                loaded.set(chatId, entries);
        }
        this.switchable = loaded;
    }
    async saveSwitchable() { await this.writeState(SWITCHABLE_FILE, Object.fromEntries(this.switchable)); }
}
