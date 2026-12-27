/** 插件 settings.json：读补 schema 默认值，写原子写 0600 并通知订阅者。 */
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { defaultPluginRoot, isValidRegex, orderSettingsData, settingsDefaults } from './config.js';
function stableStringify(value) {
    if (value === null || typeof value !== 'object')
        return JSON.stringify(value) ?? 'null';
    if (Array.isArray(value))
        return '[' + value.map(stableStringify).join(',') + ']';
    const record = value;
    return '{' + Object.keys(record).sort().map(key => JSON.stringify(key) + ':' + stableStringify(record[key])).join(',') + '}';
}
function revisionOf(raw) {
    const text = stableStringify(raw);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1)
        hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return hash >>> 0;
}
function plainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}
const CARD_COLOR_KEYS = new Set(['cardBackgroundColor', 'cardStatusBarColor']);
const CARD_COLOR_RE = /^#?(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
export function mergeDefaults(raw) {
    const out = settingsDefaults();
    for (const key of Object.keys(out)) {
        if (!Object.prototype.hasOwnProperty.call(raw, key))
            continue;
        const value = raw[key];
        if (value === undefined)
            continue;
        const base = out[key];
        if (key === 'sensitivePatterns')
            out[key] = Array.isArray(value) ? value.filter(isValidRegex) : [];
        else if (CARD_COLOR_KEYS.has(key))
            out[key] = typeof value === 'string' && CARD_COLOR_RE.test(value.trim()) ? value.trim() : base;
        else if (Array.isArray(base))
            out[key] = Array.isArray(value) ? value.filter(item => typeof item === 'string') : base;
        else if (plainObject(base) && plainObject(value))
            out[key] = { ...base, ...value };
        else
            out[key] = value;
    }
    return out;
}
export function createSettingsStore(path) {
    const listeners = new Set();
    function readRaw() {
        if (!existsSync(path))
            return {};
        let text;
        try {
            text = readFileSync(path, 'utf8');
        }
        catch {
            return {};
        }
        if (text.trim() === '')
            return {};
        try {
            const parsed = JSON.parse(text);
            return plainObject(parsed) ? parsed : {};
        }
        catch {
            try {
                renameSync(path, path + '.bak-' + Date.now());
            }
            catch {
            }
            return {};
        }
    }
    function read() {
        return mergeDefaults(readRaw());
    }
    function revision() {
        return revisionOf(readRaw());
    }
    function write(nextRaw) {
        mkdirSync(dirname(path), { recursive: true });
        const ordered = orderSettingsData(nextRaw);
        const tmp = path + '.tmp-' + process.pid;
        writeFileSync(tmp, JSON.stringify(ordered, null, 2) + '\n', { mode: 0o600 });
        chmodSync(tmp, 0o600);
        renameSync(tmp, path);
        const rev = revisionOf(ordered);
        const effective = read();
        for (const listener of [...listeners]) {
            try {
                listener(effective);
            }
            catch {
            }
        }
        return rev;
    }
    function onChange(listener) {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    }
    return { path, readRaw, read, revision, write, onChange };
}
const SETTINGS_PATH = join(defaultPluginRoot(), 'settings.json');
export const settingsStore = createSettingsStore(SETTINGS_PATH);
