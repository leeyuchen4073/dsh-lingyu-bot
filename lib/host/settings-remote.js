import { spawn, spawnSync } from 'node:child_process';
import { describeError } from '../shared/error.js';
import { SETTINGS_REMOTE_METHODS } from '../shared/settings-remote-methods.js';
import { isDeepStrictEqual } from 'node:util';
import { workspaceDirectory } from '../shared/workspace.js';
import { forwardUrlError, isValidRegex, resolveStateDir, reverseListenUrlError, settingsDefaults, settingsEnumOf, settingsKeys, settingsKindOf, settingsNumberRange, settingsSecretKeys, settingsSubKeys, } from '../config.js';
import { DEFAULT_NAPCAT_WEBUI_URL, SETTINGS_FIELDS, SETTINGS_GROUPS, SETTINGS_NOTICES, SETTINGS_RESET_KEEP_KEYS, } from '../settings-meta.js';
import { accessibilitySyncPending, getAccessibilityState as probeAccessibilityState, hostFromPath, syncAndroidAccessibility } from '../platform/index.js';
import { settingsStore } from '../settings-store.js';
import { pluginVersion } from './health.js';
import { getQqLoginState, refreshQqLoginQrcode } from './napcat-login.js';
import { webuiOpenUrl } from './webui-url.js';
import { getBiliState as readBiliState, importBiliCookie, logoutBili as clearBiliCredential, refreshBiliQr } from '../social/bili/session.js';
import { getTiebaState as readTiebaState, importTiebaCookie, logoutTieba as clearTiebaCredential } from '../social/tieba/session.js';
const NOTICE_URLS = ['https://bot.leeyuchen.top/notice.json', 'https://raw.githubusercontent.com/leeyuchen4073/dsh-lingyu-bot/main/notice.json'];
export const ENTRY_ID = 'dsh-lingyu-bot';
export const NAMESPACE = 'lingyuSettings';
export const EDIT_FAILED_CODE = 'lingyu-settings/edit-failed';
export const CONFLICT_CODE = 'lingyu-settings/conflict';
const BAD_REQUEST_CODE = 'lingyu-settings/bad-request';
const ANDROID_SERVICE_RE = /^[A-Za-z0-9._]+\/[A-Za-z0-9._$]+$/;
export const ALL_KEYS = settingsKeys();
const ALL_KEY_SET = new Set(ALL_KEYS);
export const SCHEMA_DEFAULTS = settingsDefaults();
export const SECRET_KEYS = settingsSecretKeys();
export const SECRET_MASK = '••••••••';
export const NOTICE_KEYS = settingsSubKeys('notices');
export function insertAfter(fields, anchorKey, inserted) {
    const at = fields.findIndex(item => item.key === anchorKey);
    fields.splice(at >= 0 ? at + 1 : fields.length, 0, ...inserted);
}
export function settingsClientMeta(silentChats = [], sessionBadges) {
    const numberRange = {};
    const groups = SETTINGS_GROUPS.map((group) => {
        const fields = [];
        for (const key of group.fields) {
            const ui = SETTINGS_FIELDS[key];
            if (ui === undefined)
                continue;
            const kind = settingsKindOf(key);
            const type = SECRET_KEYS.includes(key) ? 'secret' : kind === 'enum' || kind === 'number' || kind === 'boolean' || kind === 'stringArray' || kind === 'string' ? kind : 'string';
            const { desc: _desc, range: _range, ...rest } = ui;
            const field = { key, type, ...rest };
            if (type === 'enum') {
                const options = settingsEnumOf(key);
                if (options !== undefined)
                    field.options = options;
            }
            if (type === 'number') {
                const range = settingsNumberRange(key);
                const normalized = [range[0], range[1] ?? null];
                field.range = normalized;
                numberRange[key] = normalized;
            }
            fields.push(field);
        }
        if (group.id === 'general' && sessionBadges !== undefined) {
            insertAfter(fields, 'adminUsers', ['private', 'group'].map(kind => ({
                key: 'session:' + kind, type: 'string', label: kind === 'private' ? '私聊会话' : '群聊会话',
                readOnly: true, copyable: true,
                en: { label: kind === 'private' ? 'DM session' : 'Group session' },
            })));
        }
        if (group.id === 'connection' && silentChats.length > 0) {
            insertAfter(fields, 'botQQ', silentChats.map((chat) => {
                const isGroupChat = chat.chatId.startsWith('group:');
                return {
                    key: 'silent:' + chat.chatId, type: 'string', label: isGroupChat ? '不想说话（群聊）' : '不想说话（私聊）',
                    readOnly: true, countdown: true, pair: true, noDivider: true, chatId: chat.chatId,
                    en: { label: isGroupChat ? 'Not talking right now (group)' : 'Not talking right now (private)' },
                };
            }));
        }
        const meta = { id: group.id, title: group.title, enTitle: group.enTitle, fields };
        if (group.headerless === true)
            meta.headerless = true;
        if (group.notices === true)
            meta.notices = true;
        if (group.noticeExtraKeys !== undefined)
            meta.noticeExtraKeys = [...group.noticeExtraKeys];
        if (group.sections !== undefined)
            meta.sections = group.sections.map(section => ({
                ...section,
                ...(section.modeGroups !== undefined ? { modeGroups: { restricted: [...section.modeGroups.restricted], global: [...section.modeGroups.global] } } : {}),
            }));
        return meta;
    });
    return {
        groups,
        notices: SETTINGS_NOTICES.map(notice => ({ ...notice })),
        numberRange,
        defaults: settingsDefaults(),
        resetKeepKeys: [...SETTINGS_RESET_KEEP_KEYS],
    };
}
class FallbackRemoteError extends Error {
    code;
    details;
    isDSHRemoteError = true;
    constructor(code, message, details, options) {
        super(message, options);
        this.code = code;
        this.details = details;
        this.name = 'RemoteError';
    }
}
let protocol = null;
try {
    protocol = await import('@deepseek-ai/dsh-typert-protocol');
}
catch {
    protocol = null;
}
const RemoteError = (protocol?.RemoteError ?? FallbackRemoteError);
function activeTurnsOf(probe) {
    if (probe === undefined)
        return [];
    try {
        const turns = probe();
        return Array.isArray(turns) ? turns.map(String) : [];
    }
    catch {
        return [];
    }
}
function ctxGet(ctx, key) {
    try {
        return typeof ctx?.get === 'function' ? ctx.get(key) : undefined;
    }
    catch {
        return undefined;
    }
}
function connectedOf(ctx) {
    const runtime = ctxGet(ctx, 'lingyuBot');
    return runtime?.connected === true;
}
function hasCtx(ctx) {
    return ctx !== undefined && ctx !== null && typeof ctx.get === 'function';
}
function entryActiveOf(deps) {
    if (typeof deps.entryActive === 'boolean')
        return deps.entryActive;
    return hasCtx(deps.ctx) ? ctxGet(deps.ctx, 'lingyuBot') != null : true;
}
function isPlainObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function getSettings(deps = {}, store = settingsStore) {
    const raw = store.readRaw();
    const config = store.read();
    for (const key of SECRET_KEYS) {
        const value = raw[key];
        if (value !== undefined && value !== null && value !== '')
            config[key] = SECRET_MASK;
    }
    let silentChats = [];
    if (typeof deps.silentChats === 'function') {
        try {
            const list = deps.silentChats();
            if (Array.isArray(list))
                silentChats = list
                    .filter(item => item != null && typeof item.chatId === 'string' && item.chatId !== '')
                    .map(item => ({ chatId: item.chatId, until: typeof item.until === 'number' && Number.isFinite(item.until) ? Math.max(0, Math.round(item.until)) : 0 }));
        }
        catch { /* 读不到运行时不填 */ }
    }
    for (const chat of silentChats)
        config['silent:' + chat.chatId] = chat.until;
    let sessionBadges;
    if (typeof deps.sessionBadges === 'function') {
        sessionBadges = {};
        try {
            const raw = deps.sessionBadges();
            const pick = (value) => {
                if (value == null || typeof value !== 'object')
                    return undefined;
                const entry = value;
                if (typeof entry.chatId !== 'string' || entry.chatId === '' || typeof entry.sessionId !== 'string' || entry.sessionId === '')
                    return undefined;
                return { chatId: entry.chatId, sessionId: entry.sessionId };
            };
            const privateEntry = pick(raw?.private);
            const groupEntry = pick(raw?.group);
            if (privateEntry !== undefined)
                sessionBadges.private = privateEntry;
            if (groupEntry !== undefined)
                sessionBadges.group = groupEntry;
        }
        catch { /* 读不到运行时不填 */ }
    }
    if (sessionBadges !== undefined) {
        config['session:private'] = sessionBadges.private?.sessionId ?? '';
        config['session:group'] = sessionBadges.group?.sessionId ?? '';
    }
    const rawNapcatUrl = typeof raw.napcatUrl === 'string' ? raw.napcatUrl.trim() : '';
    const napcatUrl = rawNapcatUrl === '' ? DEFAULT_NAPCAT_WEBUI_URL : rawNapcatUrl;
    const napcatToken = typeof raw.napcatToken === 'string' ? raw.napcatToken : '';
    const webuiLoginUrl = webuiOpenUrl(napcatUrl, napcatToken);
    return {
        revision: store.revision(),
        entryActive: entryActiveOf(deps),
        config,
        meta: settingsClientMeta(silentChats, sessionBadges),
        activeTurns: activeTurnsOf(deps.activeTurns),
        accessibilityPending: accessibilitySyncPending(),
        ...(webuiLoginUrl != null ? { webuiLoginUrl } : {}),
        pluginVersion: pluginVersion(),
        platform: process.platform,
    };
}
export function validatePatch(patch) {
    if (!isPlainObject(patch))
        throw new RemoteError(BAD_REQUEST_CODE, 'patch 必须是扁平 JSON 对象', { issues: ['patch 必须是扁平 JSON 对象'] });
    const issues = [];
    const clean = {};
    for (const [key, value] of Object.entries(patch)) {
        if (!ALL_KEY_SET.has(key)) {
            issues.push(`未知设置键 "${key}"`);
            continue;
        }
        if (key === 'stateDir') {
            issues.push('stateDir 只能在启动前改（改 settings.json 后重启 App）');
            continue;
        }
        if (settingsKindOf(key) === 'object') {
            if (!isPlainObject(value)) {
                issues.push(`${key} 必须是对象`);
                continue;
            }
            const subKeys = settingsSubKeys(key);
            const cleanObject = {};
            for (const [subKey, subValue] of Object.entries(value)) {
                if (!subKeys.includes(subKey)) {
                    issues.push(`未知 ${key} 键 "${subKey}"`);
                    continue;
                }
                if (key === 'notices') {
                    if (typeof subValue === 'boolean' || typeof subValue === 'string')
                        cleanObject[subKey] = subValue;
                    else
                        issues.push(`notices.${subKey} 必须是布尔值或字符串`);
                    continue;
                }
                const checked = validateValue(key + '.' + subKey, subValue, issues);
                if (checked.ok)
                    cleanObject[subKey] = checked.value;
            }
            clean[key] = cleanObject;
            continue;
        }
        const checked = validateValue(key, value, issues);
        if (checked.ok)
            clean[key] = checked.value;
    }
    if (issues.length > 0)
        throw new RemoteError(BAD_REQUEST_CODE, `设置无效：${issues.join('；')}`, { issues });
    return clean;
}
function validateValue(label, value, issues) {
    const kind = settingsKindOf(label);
    if (kind === 'boolean') {
        if (typeof value === 'boolean')
            return { ok: true, value };
        issues.push(`${label} 必须是布尔值`);
    }
    else if (kind === 'number') {
        const range = settingsNumberRange(label);
        if (inRange(value, range))
            return { ok: true, value };
        issues.push(`${label} 必须是 ${rangeText(range)}`);
    }
    else if (kind === 'enum') {
        const options = settingsEnumOf(label) ?? [];
        if (typeof value === 'string' && options.includes(value))
            return { ok: true, value };
        issues.push(`${label} 必须是 ${options.join(' | ')} 之一`);
    }
    else if (kind === 'stringArray') {
        if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) {
            issues.push(`${label} 必须是字符串数组`);
            return { ok: false };
        }
        if (label === 'sensitivePatterns') {
            const bad = [];
            for (const item of value) {
                try {
                    new RegExp(item, 'i');
                }
                catch (error) {
                    bad.push(item + '（' + describeError(error) + '）');
                }
            }
            if (bad.length > 0) {
                issues.push(`${label} 有非法正则：${bad.join('；')}`);
                return { ok: false };
            }
        }
        return { ok: true, value };
    }
    else {
        if (typeof value !== 'string') {
            issues.push(`${label} 必须是字符串`);
            return { ok: false };
        }
        if (label === 'reverseUrl') {
            const reason = reverseListenUrlError(value);
            if (reason !== undefined) {
                issues.push(`reverseUrl 须为 ws://host:port：${reason}`);
                return { ok: false };
            }
            return { ok: true, value: value.trim() };
        }
        else if (label === 'url') {
            const reason = forwardUrlError(value);
            if (reason !== undefined) {
                issues.push(`url 须为 ws:// 或 wss://：${reason}`);
                return { ok: false };
            }
            return { ok: true, value: value.trim() };
        }
        else if (label === 'androidAccessibilityService') {
            const trimmed = value.trim();
            if (trimmed !== '' && !ANDROID_SERVICE_RE.test(trimmed)) {
                issues.push('androidAccessibilityService 须为 包名/类名（如 com.example/.MyService）或留空');
                return { ok: false };
            }
            return { ok: true, value: trimmed };
        }
        return { ok: true, value };
    }
    return { ok: false };
}
function rangeText(range) {
    return range[1] === undefined ? `≥${range[0]}` : `${range[0]}–${range[1]}`;
}
function inRange(value, range) {
    return typeof value === 'number' && Number.isFinite(value) && value >= range[0] && (range[1] === undefined || value <= range[1]);
}
export function describeEditFailure(cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    const code = cause !== null && typeof cause === 'object' && typeof cause.code === 'string'
        ? cause.code
        : '';
    if (code === 'EACCES' || code === 'EPERM' || /EACCES|EPERM|permission denied/i.test(message)) {
        return `写入失败：没有权限写 settings.json（${message}，未落盘）`;
    }
    if (code === 'ENOSPC' || /ENOSPC|no space left/i.test(message)) {
        return `写入失败：磁盘空间不足（${message}，未落盘）`;
    }
    if (code === 'EROFS' || /EROFS|read-only file system/i.test(message)) {
        return `写入失败：settings.json 所在盘只读（${message}，未落盘）`;
    }
    return `写入失败：写 settings.json 失败（${message}）`;
}
function mergePatch(current, clean) {
    const merged = { ...current };
    for (const [key, value] of Object.entries(clean)) {
        if (key === 'notices' || key === 'segments') {
            const currentNested = isPlainObject(current[key]) ? current[key] : {};
            merged[key] = { ...currentNested, ...value };
        }
        else {
            merged[key] = value;
        }
    }
    return merged;
}
export async function updateSettings(patch, expectedRevision, deps = {}, store = settingsStore) {
    const actual = store.revision();
    if (expectedRevision !== undefined && (!Number.isInteger(expectedRevision) || expectedRevision !== actual)) {
        throw new RemoteError(CONFLICT_CODE, `expectedRevision ${String(expectedRevision)} does not match current revision ${actual}; re-read getSettings() and replay`, { expected: expectedRevision, actual });
    }
    const clean = validatePatch(patch);
    const raw = store.readRaw();
    const current = { ...raw };
    if ('sensitivePatterns' in current) {
        current.sensitivePatterns = Array.isArray(current.sensitivePatterns) ? current.sensitivePatterns.filter(isValidRegex) : [];
    }
    const merged = mergePatch(current, clean);
    if (merged.mode === 'reverse' && String(merged.accessToken ?? '') === '')
        throw new RemoteError(BAD_REQUEST_CODE, '反向模式必须填 accessToken（否则不会启动）');
    if (isDeepStrictEqual(merged, current))
        return getSettings(deps, store);
    try {
        store.write(merged);
    }
    catch (cause) {
        throw new RemoteError(EDIT_FAILED_CODE, describeEditFailure(cause), { path: store.path, causeMessage: cause instanceof Error ? cause.message : String(cause) }, { cause });
    }
    return getSettings(deps, store);
}
export function applyAndroidAccessibility(enabled, service = '') {
    return syncAndroidAccessibility({ enabled, service, log: () => undefined });
}
export async function getAccessibilityState(service = '') {
    try {
        return await probeAccessibilityState({ service });
    }
    catch {
        return { ok: false, hasOwn: false, accessibilityEnabled: false, raw: '' };
    }
}
export function listWorkspaces(registry) {
    if (registry === undefined || typeof registry.list !== 'function')
        return { available: false, workspaces: [] };
    try {
        const workspaces = registry.list().map(workspace => ({
            id: String(workspace?.id ?? ''),
            path: String(workspaceDirectory(registry, workspace) ?? ''),
            sessionCount: Array.isArray(workspace?.sessionIds) ? workspace.sessionIds.length : 0,
        }));
        return { available: true, workspaces };
    }
    catch {
        return { available: false, workspaces: [] };
    }
}
export async function hotReloadHost(ctx) {
    const hmr = ctxGet(ctx, 'hmr');
    if (hmr == null || typeof hmr.runExclusive !== 'function' || typeof hmr.reconcileProfile !== 'function') {
        return { restarting: false, hot: true, reason: '当前宿主不支持热重载（hmr 不可用）' };
    }
    try {
        await hmr.runExclusive(() => hmr.reconcileProfile());
        return { restarting: true, hot: true };
    }
    catch (error) {
        return { restarting: false, hot: true, reason: describeError(error) };
    }
}
export function openQqGroup(platform = process.platform) {
    return new Promise(function (resolve) {
        try {
            if (platform === 'android') {
                resolve({ ok: false, error: 'unsupported platform' });
                return;
            }
            if (platform === 'win32') {
                const probe = spawnSync('tasklist', ['/FI', 'IMAGENAME eq QQ.exe', '/NH'], { windowsHide: true, encoding: 'utf8' });
                if (probe.error != null || probe.status !== 0 || !/qq\.exe/i.test(probe.stdout ?? '')) {
                    resolve({ ok: false, error: 'qq not running' });
                    return;
                }
            }
            const payload = JSON.stringify({ groupUin: 1101635930, timeStamp: Math.floor(Date.now() / 1000) });
            const scheme = 'tencent://groupwpa/?subcmd=all&param=' + Buffer.from(payload, 'utf8').toString('hex');
            const command = platform === 'win32' ? 'rundll32.exe' : platform === 'darwin' ? 'open' : platform === 'linux' ? 'xdg-open' : '';
            if (command === '') {
                resolve({ ok: false, error: 'unsupported platform' });
                return;
            }
            const args = platform === 'win32' ? ['url.dll,FileProtocolHandler', scheme] : [scheme];
            const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
            let done = false;
            const finish = function (result) {
                if (done)
                    return;
                done = true;
                if (result.ok)
                    child.unref();
                resolve(result);
            };
            if (platform === 'win32')
                child.once('spawn', function () { finish({ ok: true }); });
            else
                child.once('exit', function (code) { finish(code === 0 ? { ok: true } : { ok: false, error: 'open failed: ' + String(code) }); });
            child.once('error', function (cause) { finish({ ok: false, error: describeError(cause) }); });
            setTimeout(function () { finish({ ok: false, error: 'open timeout' }); }, 2000).unref?.();
        }
        catch (cause) {
            resolve({ ok: false, error: describeError(cause) });
        }
    });
}
export function restartHost(platform = process.platform, argv0 = process.argv0) {
    const fallback = () => { process.kill(process.pid, 'SIGKILL'); };
    const pkg = platform === 'android' ? hostFromPath(argv0) : undefined;
    if (pkg !== undefined) {
        setTimeout(() => {
            try {
                const child = spawn('su', ['-c', 'am start -S -n ' + pkg + '/.MainActivity'], { detached: true, stdio: 'ignore' });
                child.on('error', fallback);
                child.on('exit', (code) => { if (code !== 0)
                    fallback(); });
                child.unref();
            }
            catch {
                fallback();
            }
        }, 100).unref?.();
    }
    else
        setTimeout(fallback, 100).unref?.();
    return { restarting: true };
}
function resolveWorkspaceRegistry(ctx) {
    const registry = ctxGet(ctx, 'workspaceRegistry');
    return registry != null && typeof registry.list === 'function' ? registry : undefined;
}
function currentNapcatWebui(store = settingsStore) {
    try {
        const config = store.read();
        const url = typeof config['napcatUrl'] === 'string' ? config['napcatUrl'].trim() : '';
        return {
            url: url === '' ? DEFAULT_NAPCAT_WEBUI_URL : url,
            token: typeof config['napcatToken'] === 'string' ? config['napcatToken'] : '',
        };
    }
    catch {
        return { url: '', token: '' };
    }
}
function currentStateDir(store = settingsStore) {
    try {
        const config = store.read();
        return resolveStateDir(typeof config['stateDir'] === 'string' ? config['stateDir'] : '');
    }
    catch {
        return resolveStateDir('');
    }
}
function currentAccessibilityService(store = settingsStore) {
    try {
        const value = store.read()['androidAccessibilityService'];
        return typeof value === 'string' ? value : '';
    }
    catch {
        return '';
    }
}
function runtimeProbe(ctx, name, bind = false) {
    const runtime = ctxGet(ctx, 'lingyuBot');
    const fn = runtime?.[name];
    if (typeof fn !== 'function')
        return undefined;
    return bind ? () => fn.call(runtime) : () => fn();
}
function depsForCtx(ctx) {
    if (!hasCtx(ctx))
        return {};
    return {
        activeTurns: runtimeProbe(ctx, 'activeTurns'),
        workspaceRegistry: resolveWorkspaceRegistry(ctx),
        silentChats: runtimeProbe(ctx, 'silentChats', true),
        sessionBadges: runtimeProbe(ctx, 'sessionBadges', true),
        ctx,
    };
}
async function updateWithAccessibility(ownerCtx, patch, expectedRevision) {
    const deps = depsForCtx(ownerCtx);
    const snapshot = await updateSettings(patch, expectedRevision, deps);
    if (isPlainObject(patch) && (typeof patch['androidAccessibilityEnabled'] === 'boolean' || typeof patch['androidAccessibilityService'] === 'string')) {
        const enabled = snapshot.config['androidAccessibilityEnabled'] === true;
        const service = typeof snapshot.config['androidAccessibilityService'] === 'string' ? snapshot.config['androidAccessibilityService'] : '';
        void applyAndroidAccessibility(enabled, service).then(verdict => {
            if (verdict !== 'added' && verdict !== 'removed' && verdict !== 'already' && verdict !== 'skipped')
                console.warn('[bot] 无障碍开关已保存，但系统侧没改成: ' + verdict);
        });
        snapshot.accessibilityPending = accessibilitySyncPending();
    }
    return snapshot;
}
function markRemote(klass, methodName) {
    if (protocol?.Remote === undefined)
        return;
    const initializers = [];
    const decorator = protocol.Remote(methodName);
    decorator(undefined, {
        name: methodName,
        private: false,
        static: false,
        addInitializer(fn) { initializers.push(fn); },
    });
    const receiver = Object.create(klass.prototype);
    for (const fn of initializers)
        fn.call(receiver);
}
const BaseService = (protocol?.TypertRemoteService ?? (await import('@deepseek-ai/cordis')).Service);
const BUILT_IN_PRESET_NAMES = {
    standard: { zh: '标准模式', en: 'Standard mode' },
    ptc: { zh: 'PTC 模式', en: 'PTC mode' },
    minimal: { zh: '极简模式', en: 'Minimal mode' },
    cordis: { zh: '创造模式', en: 'Creator mode' },
};
async function agentPresetOptionsFrom(ctx) {
    const service = ctxGet(ctx, 'agentPresets');
    if (service == null || typeof service.list !== 'function')
        return { rows: [], defaultId: '' };
    const defaultId = typeof service.defaultId === 'string' ? service.defaultId : '';
    try {
        const rows = await service.list();
        if (!Array.isArray(rows))
            return { rows: [], defaultId };
        return { rows: rows.flatMap(row => row != null && typeof row === 'object' && typeof row.id === 'string' && row.id !== '' && row.broken === undefined
                ? [{ id: row.id, ...(typeof row.name === 'string' && row.name !== '' ? { name: row.name } : {}) }]
                : []), defaultId };
    }
    catch {
        return { rows: [], defaultId };
    }
}
export function withAgentPresetOptions(snapshot, presets, defaultId = '') {
    if (defaultId === '')
        return snapshot;
    const config = snapshot.config;
    const rows = new Map();
    for (const row of presets)
        rows.set(row.id, row.name);
    for (const key of ['agentPreset', 'agentPresetGroup']) {
        const current = config[key];
        if (typeof current === 'string' && current !== '' && !rows.has(current))
            rows.set(current, undefined);
    }
    if (rows.size === 0)
        return snapshot;
    if (!rows.has(defaultId))
        rows.set(defaultId, undefined);
    const ids = [];
    const zh = {};
    const en = {};
    for (const [id, name] of rows) {
        ids.push(id);
        const builtin = BUILT_IN_PRESET_NAMES[id];
        const label = name ?? builtin?.zh ?? id;
        zh[id] = label;
        en[id] = builtin?.en ?? label;
    }
    for (const group of snapshot.meta.groups) {
        for (const field of group.fields) {
            if (field.key !== 'agentPreset' && field.key !== 'agentPresetGroup')
                continue;
            field.options = ids;
            field.optionLabels = zh;
            field.emptyOption = defaultId;
            field.en = { ...(field.en ?? {}), optionLabels: en };
        }
    }
    return snapshot;
}
class LingyuSettingsService extends BaseService {
    static inject = [];
    ownerCtx;
    constructor(ctx) {
        super(ctx, NAMESPACE);
        this.ownerCtx = ctx;
    }
    deps() {
        return depsForCtx(this.ownerCtx);
    }
    async getSettings() {
        const presets = await agentPresetOptionsFrom(this.ownerCtx);
        return withAgentPresetOptions(getSettings(this.deps()), presets.rows, presets.defaultId);
    }
    async getActiveTurns() {
        return { activeTurns: activeTurnsOf(this.deps().activeTurns) };
    }
    async updateSettings(patch, expectedRevision) {
        const presets = await agentPresetOptionsFrom(this.ownerCtx);
        return withAgentPresetOptions(await updateWithAccessibility(this.ownerCtx, patch, expectedRevision), presets.rows, presets.defaultId);
    }
    async getAccessibilityState() {
        return getAccessibilityState(currentAccessibilityService());
    }
    async listWorkspaces() {
        return listWorkspaces(resolveWorkspaceRegistry(this.ownerCtx));
    }
    async restartHost() {
        return restartHost();
    }
    async reloadPlugin() {
        return hotReloadHost(this.ownerCtx);
    }
    async openQqGroup() {
        return await openQqGroup();
    }
    async getNotice() {
        let lastError;
        for (const url of NOTICE_URLS) {
            try {
                const response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
                if (!response.ok)
                    throw new Error('获取版本公告失败：HTTP ' + response.status);
                const data = await response.json();
                if (data == null || typeof data !== 'object' || !Array.isArray(data.announcements))
                    throw new Error('版本公告格式无效');
                return data;
            }
            catch (cause) {
                lastError = cause;
            }
        }
        throw lastError instanceof Error ? lastError : new Error('获取版本公告失败');
    }
    async getQqLoginState() {
        return { ...(await getQqLoginState(currentNapcatWebui())), connected: connectedOf(this.ownerCtx) };
    }
    async refreshQqLoginQrcode() {
        return { ...(await refreshQqLoginQrcode(currentNapcatWebui())), connected: connectedOf(this.ownerCtx) };
    }
    async getBiliState() {
        return readBiliState(currentStateDir());
    }
    async saveBiliCookie(cookie) {
        return importBiliCookie(currentStateDir(), String(cookie ?? ''));
    }
    async refreshBiliQrcode() {
        return refreshBiliQr(currentStateDir());
    }
    async logoutBili() {
        return clearBiliCredential(currentStateDir());
    }
    async getTiebaState() {
        return readTiebaState(currentStateDir());
    }
    async saveTiebaCookie(cookie) {
        return importTiebaCookie(currentStateDir(), String(cookie ?? ''));
    }
    async logoutTieba() {
        return clearTiebaCredential(currentStateDir());
    }
}
if (protocol?.TypertRemoteService !== undefined && protocol.Remote !== undefined) {
    for (const method of SETTINGS_REMOTE_METHODS)
        markRemote(LingyuSettingsService, method);
}
else {
    console.warn('[bot] @deepseek-ai/dsh-typert-protocol 不可用：lingyuSettings 降级为普通 cordis 服务');
}
export default LingyuSettingsService;
export { LingyuSettingsService };
