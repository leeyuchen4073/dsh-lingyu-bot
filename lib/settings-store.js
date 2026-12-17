/**
 * 设置存储：插件自己的 settings.json（~/.dsh/lingyu-bot/settings.json），不再走宿主 cordis.patch.yml。
 * 读：盘上原始对象 → schema 默认值补齐（notices/segments 子键按默认补）；写：原子写 0600、revision++、通知订阅者。
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { defaultPluginRoot, isValidRegex, settingsDefaults } from './config.js';
function stableStringify(value) {
    if (value === null || typeof value !== 'object')
        return JSON.stringify(value) ?? 'null';
    if (Array.isArray(value))
        return '[' + value.map(stableStringify).join(',') + ']';
    const record = value;
    return '{' + Object.keys(record).sort().map(key => JSON.stringify(key) + ':' + stableStringify(record[key])).join(',') + '}';
}
function plainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}
/** schema 默认值 + 盘上覆盖；顶层键只认 schema 有的，嵌套对象（notices/segments）按子键合并。 */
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
        else if (plainObject(base) && plainObject(value))
            out[key] = { ...base, ...value };
        else
            out[key] = value;
    }
    return out;
}
export function createSettingsStore(path) {
    let lastFingerprint = '';
    let rev = 1;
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
        const fp = stableStringify(readRaw());
        if (lastFingerprint !== '' && fp !== lastFingerprint)
            rev += 1;
        lastFingerprint = fp;
        return rev;
    }
    function write(nextRaw) {
        mkdirSync(dirname(path), { recursive: true });
        const tmp = path + '.tmp-' + process.pid;
        writeFileSync(tmp, JSON.stringify(nextRaw, null, 2) + '\n', { mode: 0o600 });
        chmodSync(tmp, 0o600);
        renameSync(tmp, path);
        const fp = stableStringify(nextRaw);
        if (lastFingerprint === '')
            lastFingerprint = fp;
        else if (fp !== lastFingerprint)
            rev += 1;
        lastFingerprint = fp;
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
    // 旧版 sttModel 被 openai / whisper.cpp 共用：值是 .bin 路径时挪给 sttModelCpp，openai 侧恢复默认。
    const legacy = readRaw();
    if (typeof legacy.sttModel === 'string' && legacy.sttModelCpp === undefined && /\.bin$/i.test(legacy.sttModel.trim())) {
        try {
            write({ ...legacy, sttModelCpp: legacy.sttModel, sttModel: String(settingsDefaults().sttModel ?? 'small') });
        }
        catch { /* 迁移写失败不影响读取 */ }
    }
    revision();
    return { path, readRaw, read, revision, write, onChange };
}
export const SETTINGS_PATH = join(defaultPluginRoot(), 'settings.json');
export const settingsStore = createSettingsStore(SETTINGS_PATH);
