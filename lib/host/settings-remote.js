/**
 * 设置远端服务（remote namespace `lingyuSettings`）：读写插件自己的 settings.json（~/.dsh/lingyu-bot/settings.json，经 settings-store）。
 * 键表 / 类型 / 默认值 / 范围 / 枚举 / 敏感键全部由 config schema 推导；设置页文案与控件元数据也来自 config，
 * 随快照 meta 下发，client 不再自带键表。保存/重启可能打断在途回合：只警告不拒绝，
 * activeTurns 随快照下发供设置页提示（可继续保存/重启）。
 */
import { spawn } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { SETTINGS_FIELDS, SETTINGS_GROUPS, SETTINGS_NOTICES, forwardUrlError, isValidRegex, reverseListenUrlError, settingsDefaults, settingsEnumOf, settingsKeys, settingsKindOf, settingsNumberRange, settingsSecretKeys, settingsSubKeys, } from '../config.js';
import { getAccessibilityState as probeAccessibilityState, syncAndroidAccessibility } from '../platform/index.js';
import { settingsStore } from '../settings-store.js';
export const ENTRY_ID = 'dsh-lingyu-bot';
export const NAMESPACE = 'lingyuSettings';
export const REMOTE_EFFECT = 'restart';
export const EDIT_FAILED_CODE = 'lingyu-settings/edit-failed';
export const CONFLICT_CODE = 'lingyu-settings/conflict';
const BAD_REQUEST_CODE = 'lingyu-settings/bad-request';
export const ALL_KEYS = settingsKeys();
export const SCHEMA_DEFAULTS = settingsDefaults();
export const SECRET_KEYS = settingsSecretKeys();
export const NOTICE_KEYS = settingsSubKeys('notices');
/** 设置页渲染所需的全部元数据（由 config 单源生成，随 getSettings 下发）。 */
export function settingsClientMeta(silentChats = []) {
    const secrets = new Set(SECRET_KEYS);
    const numberRange = {};
    const groups = SETTINGS_GROUPS.map((group) => {
        const fields = [];
        for (const key of group.fields) {
            const ui = SETTINGS_FIELDS[key];
            if (ui === undefined)
                continue;
            const kind = settingsKindOf(key);
            const type = secrets.has(key) ? 'secret' : kind === 'enum' || kind === 'number' || kind === 'boolean' || kind === 'stringArray' || kind === 'string' ? kind : 'string';
            const field = { key, type, label: ui.label };
            if (ui.labelNote !== undefined)
                field.labelNote = ui.labelNote;
            if (ui.hint !== undefined)
                field.hint = ui.hint;
            if (ui.hintByValue !== undefined)
                field.hintByValue = ui.hintByValue;
            if (ui.placeholder !== undefined)
                field.placeholder = ui.placeholder;
            if (ui.optionLabels !== undefined)
                field.optionLabels = ui.optionLabels;
            if (ui.showIf !== undefined)
                field.showIf = ui.showIf;
            if (ui.split !== undefined)
                field.split = ui.split;
            if (ui.oneLine === true)
                field.oneLine = true;
            if (ui.pair === true)
                field.pair = true;
            if (ui.fullWidth === true)
                field.fullWidth = true;
            if (ui.dividerBefore === true)
                field.dividerBefore = true;
            if (ui.noDivider === true)
                field.noDivider = true;
            if (ui.hideLabel === true)
                field.hideLabel = true;
            if (ui.appliesOn !== undefined)
                field.appliesOn = ui.appliesOn;
            if (ui.standalone === true)
                field.standalone = true;
            if (ui.workspace === true)
                field.workspace = true;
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
            if (ui.en !== undefined)
                field.en = ui.en;
            fields.push(field);
        }
        if (group.id === 'general' && silentChats.length > 0) {
            let after = 'botQQ';
            for (const chat of silentChats) {
                const isGroupChat = chat.chatId.startsWith('group:');
                const field = {
                    key: 'silent:' + chat.chatId, type: 'string', label: isGroupChat ? '不想说话（群聊）' : '不想说话（私聊）',
                    readOnly: true, countdown: true, pair: true, noDivider: true, chatId: chat.chatId,
                    en: { label: isGroupChat ? 'Not talking right now (group)' : 'Not talking right now (private)' },
                };
                const at = fields.findIndex(item => item.key === after);
                fields.splice(at >= 0 ? at + 1 : fields.length, 0, field);
                after = field.key;
            }
        }
        const meta = { id: group.id, title: group.title, enTitle: group.enTitle, fields };
        if (group.headerless === true)
            meta.headerless = true;
        if (group.sections !== undefined)
            meta.sections = group.sections.map(section => ({ ...section }));
        return meta;
    });
    return {
        groups,
        notices: SETTINGS_NOTICES.map(notice => ({ ...notice })),
        numberRange,
        defaults: settingsDefaults(),
        secretKeys: [...SECRET_KEYS],
        noticeKeys: [...NOTICE_KEYS],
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
function entryActiveOf(deps) {
    if (typeof deps.entryActive === 'boolean')
        return deps.entryActive;
    const ctx = deps.ctx;
    if (ctx === undefined || ctx === null || typeof ctx.get !== 'function')
        return true;
    try {
        const runtime = ctx.get('lingyuBot');
        return runtime !== undefined && runtime !== null;
    }
    catch {
        return false;
    }
}
function isPlainObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
/** 由 settings-store 生成快照：有效值（schema 默认值 + 盘上覆盖）、脱敏 secret、revision 与插件在线状态。 */
function buildSnapshot(deps = {}, store = settingsStore) {
    const raw = store.readRaw();
    const config = store.read();
    const secrets = SECRET_KEYS.map((key) => {
        const value = raw[key];
        const set = typeof value === 'string' && value.length > 0;
        config[key] = '';
        return { path: [key], set };
    });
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
    return {
        revision: store.revision(),
        entryActive: entryActiveOf(deps),
        config,
        secrets,
        groups: Object.fromEntries(SETTINGS_GROUPS.map(group => [group.id, group.fields.filter(key => !key.includes('.'))])),
        effect: REMOTE_EFFECT,
        meta: settingsClientMeta(silentChats),
        activeTurns: activeTurnsOf(deps.activeTurns),
    };
}
export function validatePatch(patch) {
    if (!isPlainObject(patch)) {
        throw new RemoteError(BAD_REQUEST_CODE, 'patch must be a flat JSON object keyed by setting names', { issues: ['patch 必须是扁平 JSON 对象'] });
    }
    const issues = [];
    const clean = {};
    const known = new Set(ALL_KEYS);
    for (const [key, value] of Object.entries(patch)) {
        if (!known.has(key)) {
            issues.push(`未知设置键 "${key}"（共支持 ${ALL_KEYS.length} 键，完整白名单见 getSettings() 的 config 键集）`);
            continue;
        }
        if (key === 'stateDir') {
            issues.push('stateDir 只能在启动前改：直接改 settings.json 后重启 App，运行中不能热改');
            continue;
        }
        const kind = settingsKindOf(key);
        if (kind === 'object') {
            if (!isPlainObject(value)) {
                issues.push(`${key} 必须是对象`);
                continue;
            }
            const subKeys = settingsSubKeys(key);
            const cleanObject = {};
            for (const [subKey, subValue] of Object.entries(value)) {
                if (!subKeys.includes(subKey)) {
                    issues.push(`未知 ${key} 键 "${subKey}"（仅支持 ${subKeys.join(', ')}）`);
                    continue;
                }
                if (key === 'notices') {
                    if (typeof subValue !== 'boolean' && typeof subValue !== 'string')
                        issues.push(`notices.${subKey} 必须是布尔值或字符串`);
                    else
                        cleanObject[subKey] = subValue;
                    continue;
                }
                const subKind = settingsKindOf(key + '.' + subKey);
                if (subKind === 'boolean') {
                    if (typeof subValue === 'boolean')
                        cleanObject[subKey] = subValue;
                    else
                        issues.push(`${key}.${subKey} 必须是布尔值`);
                }
                else if (subKind === 'number') {
                    const range = settingsNumberRange(key + '.' + subKey);
                    if (typeof subValue === 'number' && Number.isFinite(subValue) && subValue >= range[0] && (range[1] === undefined || subValue <= range[1]))
                        cleanObject[subKey] = subValue;
                    else
                        issues.push(`${key}.${subKey} 必须是 ${rangeText(range)} 的有限数字`);
                }
                else {
                    cleanObject[subKey] = subValue;
                }
            }
            clean[key] = cleanObject;
            continue;
        }
        if (kind === 'enum') {
            const options = settingsEnumOf(key) ?? [];
            if (typeof value === 'string' && options.includes(value))
                clean[key] = value;
            else
                issues.push(`${key} 必须是 ${options.join(' | ')} 之一`);
        }
        else if (kind === 'number') {
            const range = settingsNumberRange(key);
            if (typeof value === 'number' && Number.isFinite(value) && value >= range[0] && (range[1] === undefined || value <= range[1]))
                clean[key] = value;
            else
                issues.push(`${key} 必须是 ${rangeText(range)} 的有限数字`);
        }
        else if (kind === 'boolean') {
            if (typeof value === 'boolean')
                clean[key] = value;
            else
                issues.push(`${key} 必须是布尔值`);
        }
        else if (kind === 'stringArray') {
            if (Array.isArray(value) && value.every(item => typeof item === 'string')) {
                const bad = [];
                if (key === 'sensitivePatterns') {
                    for (const item of value) {
                        try {
                            new RegExp(item, 'i');
                        }
                        catch (error) {
                            bad.push(item + '（' + (error instanceof Error ? error.message : String(error)) + '）');
                        }
                    }
                }
                if (bad.length > 0)
                    issues.push(`${key} 有无法编译的正则：${bad.join('；')}`);
                else
                    clean[key] = value;
            }
            else
                issues.push(`${key} 必须是字符串数组`);
        }
        else {
            if (typeof value !== 'string') {
                issues.push(`${key} 必须是字符串`);
            }
            else if (key === 'reverseUrl') {
                const reason = reverseListenUrlError(value);
                if (reason !== undefined)
                    issues.push(`reverseUrl 必须是 ws://host:port（如 ws://127.0.0.1:8643）：${reason}`);
                else
                    clean[key] = value;
            }
            else if (key === 'url') {
                const reason = forwardUrlError(value);
                if (reason !== undefined)
                    issues.push(`url 必须是 ws:// 或 wss:// 地址（如 ws://127.0.0.1:3001）：${reason}`);
                else
                    clean[key] = value.trim();
            }
            else {
                clean[key] = value;
            }
        }
    }
    if (issues.length > 0)
        throw new RemoteError(BAD_REQUEST_CODE, `invalid settings patch: ${issues.join('; ')}`, { issues });
    return clean;
}
function rangeText(range) {
    return range[1] === undefined ? `≥${range[0]}` : `${range[0]}–${range[1]}`;
}
export function getSettings(deps = {}, store = settingsStore) {
    return buildSnapshot(deps, store);
}
export function describeEditFailure(cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    const code = cause !== null && typeof cause === 'object' && typeof cause.code === 'string'
        ? cause.code
        : '';
    if (code === 'EACCES' || code === 'EPERM' || /EACCES|EPERM|permission denied/i.test(message)) {
        return `写入失败：没有权限写 settings.json（${message}），本次修改未落盘`;
    }
    if (code === 'ENOSPC' || /ENOSPC|no space left/i.test(message)) {
        return `写入失败：磁盘空间不足，写 settings.json 失败（${message}），本次修改未落盘`;
    }
    if (code === 'EROFS' || /EROFS|read-only file system/i.test(message)) {
        return `写入失败：settings.json 所在文件系统只读（${message}），本次修改未落盘`;
    }
    return `写入失败：写 settings.json 失败（${message}），配置保持不变`;
}
/** 嵌套对象（notices / segments）按字段合并，避免部分 patch 把其它子键冲掉。 */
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
const editQueues = new WeakMap();
/** 同一 store 的写操作排队：并发改同一 revision 时后到的那次落地后重判 revision，拿 conflict 而不是覆盖。 */
function serializeEdit(store, run) {
    const prev = editQueues.get(store) ?? Promise.resolve();
    const next = prev.then(run, run);
    editQueues.set(store, next.then(() => undefined, () => undefined));
    return next;
}
export function updateSettings(patch, expectedRevision, deps = {}, store = settingsStore) {
    return serializeEdit(store, () => applySettingsPatch(patch, expectedRevision, deps, store));
}
async function applySettingsPatch(patch, expectedRevision, deps, store) {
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
    if (merged.mode === 'reverse' && String(merged.accessToken ?? '') === '') {
        throw new RemoteError(BAD_REQUEST_CODE, '反向模式必须填 accessToken，否则插件不会启动（避免「显示已启用却没在监听」）');
    }
    if (isDeepStrictEqual(merged, current))
        return buildSnapshot(deps, store);
    try {
        store.write(merged);
    }
    catch (cause) {
        throw new RemoteError(EDIT_FAILED_CODE, describeEditFailure(cause), { path: store.path, causeMessage: cause instanceof Error ? cause.message : String(cause) }, { cause });
    }
    return buildSnapshot(deps, store);
}
export async function applyAndroidAccessibility(enabled, service = '') {
    try {
        return await syncAndroidAccessibility({ enabled, service, log: () => undefined });
    }
    catch {
        return 'failed';
    }
}
export async function getAccessibilityState(service = '') {
    try {
        return await probeAccessibilityState({ service });
    }
    catch {
        return { ok: false, hasOwn: false, accessibilityEnabled: false, raw: '', reason: 'failed' };
    }
}
export function listWorkspaces(registry) {
    if (registry === undefined || typeof registry.list !== 'function')
        return { available: false, workspaces: [] };
    try {
        const workspaces = registry.list().map(workspace => ({
            id: String(workspace?.id ?? ''),
            path: String(workspace?.path ?? ''),
            sessionCount: Array.isArray(workspace?.sessionIds) ? workspace.sessionIds.length : 0,
        }));
        return { available: true, workspaces };
    }
    catch {
        return { available: false, workspaces: [] };
    }
}
const ANDROID_APP_RESTART = 'am start -S -n com.dsharnessmobile.shell/.MainActivity';
/**
 * 重启：最傻的方式——整 App 重启（am start -S），前后端一起刷新，几秒回来。
 * 拿不到 su／执行失败（非 Android 或没 root）时退回 SIGTERM 让 App 自己把宿主拉回。
 */
export function restartHost() {
    const fallback = () => {
        try {
            process.kill(process.pid, 'SIGTERM');
        }
        catch { /* 已退出 */ }
    };
    setTimeout(() => {
        let child;
        try {
            child = spawn('su', ['-c', ANDROID_APP_RESTART], { detached: true, stdio: 'ignore' });
            child.on('error', fallback);
            child.unref();
        }
        catch {
            fallback();
            return;
        }
        // 正常 su 秒杀 App，进程活不到这里；1.2 秒还没死 = su 慢/没授权：先掐掉 su 子进程，再退回 SIGTERM。
        setTimeout(() => {
            try {
                if (child?.pid !== undefined)
                    process.kill(-child.pid, 'SIGKILL');
            }
            catch { /* 已退出 */ }
            fallback();
        }, 1200).unref?.();
    }, 300).unref?.();
    return { restarting: true };
}
function resolveWorkspaceRegistry(ctx) {
    const registry = ctx?.get?.('workspaceRegistry');
    return registry !== undefined && registry !== null && typeof registry.list === 'function' ? registry : undefined;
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
function accessibilityServiceFrom(patch, store = settingsStore) {
    const inPatch = patch['androidAccessibilityService'];
    return typeof inPatch === 'string' ? inPatch : currentAccessibilityService(store);
}
export function createSettingsMethods(deps = {}, store = settingsStore) {
    return {
        getSettings: () => getSettings(deps, store),
        updateSettings: (patch, expectedRevision) => updateSettings(patch, expectedRevision, deps, store),
        listWorkspaces: async () => listWorkspaces(deps.workspaceRegistry),
        getAccessibilityState: async () => getAccessibilityState(currentAccessibilityService(store)),
        restartHost: () => restartHost(),
    };
}
function activeTurnsProbe(ctx) {
    try {
        const runtime = ctx?.get?.('lingyuBot');
        if (runtime === undefined || runtime === null || typeof runtime.activeTurns !== 'function')
            return undefined;
        const fn = runtime.activeTurns;
        return () => fn();
    }
    catch {
        return undefined;
    }
}
/** 从宿主 ctx 提取设置页所需的动态依赖（活跃回合、工作区、lingyuBot 在线状态）。 */
function silentChatsProbe(ctx) {
    try {
        const runtime = ctx.get('lingyuBot');
        const probe = runtime?.silentChats;
        return typeof probe === 'function' ? () => probe.call(runtime) : undefined;
    }
    catch {
        return undefined;
    }
}
function depsForCtx(ctx) {
    if (ctx === undefined || ctx === null || typeof ctx.get !== 'function')
        return {};
    return {
        activeTurns: activeTurnsProbe(ctx),
        workspaceRegistry: resolveWorkspaceRegistry(ctx),
        silentChats: silentChatsProbe(ctx),
        ctx,
    };
}
async function updateWithAccessibility(ownerCtx, patch, expectedRevision) {
    const deps = depsForCtx(ownerCtx);
    const snapshot = await updateSettings(patch, expectedRevision, deps);
    let accessibilityVerdict;
    if (isPlainObject(patch) && typeof patch['androidAccessibilityEnabled'] === 'boolean') {
        const verdict = await applyAndroidAccessibility(patch['androidAccessibilityEnabled'], accessibilityServiceFrom(patch));
        if (verdict !== 'added' && verdict !== 'removed' && verdict !== 'already' && verdict !== 'skipped') {
            accessibilityVerdict = verdict;
            console.warn('[bot] 无障碍开关已保存，但系统侧没改成: ' + verdict);
        }
    }
    return accessibilityVerdict === undefined ? snapshot : { ...snapshot, accessibilityVerdict };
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
// 有 typert-protocol 时用 TypertRemoteService 暴露 Remote 方法；缺失时降级为普通 cordis Service（同样可被 ctx.get 读到）。
const BaseService = (protocol?.TypertRemoteService ?? (await import('@deepseek-ai/cordis')).Service);
/** 默认导出的 cordis 服务类：`settings-remote` 行自注册；方法名/参数名与 client 侧 wire 名一致。 */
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
        return getSettings(this.deps());
    }
    async updateSettings(patch, expectedRevision) {
        return updateWithAccessibility(this.ownerCtx, patch, expectedRevision);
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
}
if (protocol?.TypertRemoteService !== undefined && protocol.Remote !== undefined) {
    markRemote(LingyuSettingsService, 'getSettings');
    markRemote(LingyuSettingsService, 'updateSettings');
    markRemote(LingyuSettingsService, 'getAccessibilityState');
    markRemote(LingyuSettingsService, 'listWorkspaces');
    markRemote(LingyuSettingsService, 'restartHost');
}
else {
    console.warn('[bot] @deepseek-ai/dsh-typert-protocol 不可用：lingyuSettings 降级为普通 cordis 服务');
}
export default LingyuSettingsService;
export { LingyuSettingsService };
