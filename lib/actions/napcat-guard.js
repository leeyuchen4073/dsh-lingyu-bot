import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { describeError, expandHome } from '../chat/index.js';
import { resolveContainedPath } from '../media/index.js';
import { cqUnescape } from '../onebot/cq.js';
import { DEFAULT_NAPCAT_API_ALLOW } from '../onebot/napcat.js';
export { DEFAULT_NAPCAT_API_ALLOW } from '../onebot/napcat.js';
export const NAPCAT_API_DENY = [
    'get_cookies', 'get_cookie', 'get_credentials', 'get_clientkey', 'get_client_key', 'get_csrf_token',
    'get_csrf', 'request_decrypt_key', 'send_packet', 'bot_exit', 'set_restart', 'set_restart_plugin',
    'handle_quick_operation',
];
export const NAPCAT_API_LIST_ACTION = 'list';
export function normalizeActionName(action) {
    let name = action.trim().toLowerCase();
    for (;;) {
        const next = name.replace(/^[._]+/, '').replace(/^nc_/, '').replace(/(?:_async|_rate_limited)$/, '');
        if (next === name)
            return name;
        name = next;
    }
}
export function isDeniedAction(action) {
    return NAPCAT_API_DENY.includes(normalizeActionName(action));
}
export function resolveNapcatRules(config) {
    const rawAllow = config?.allow ?? DEFAULT_NAPCAT_API_ALLOW;
    const rawRoots = config?.fileRoots ?? [];
    const trimmed = rawAllow.filter((a) => typeof a === 'string').map(a => a.trim()).filter(a => a !== '');
    const all = trimmed.includes('*');
    const allow = [...new Set(trimmed.filter(a => a !== '*'))];
    const fileRoots = rawRoots
        .filter((r) => typeof r === 'string' && r.trim() !== '')
        .map(r => resolve(expandHome(r.trim())));
    const legacy = !all && fileRoots.length === 0
        && rawAllow.length === DEFAULT_NAPCAT_API_ALLOW.length
        && rawAllow.every((a, i) => a === DEFAULT_NAPCAT_API_ALLOW[i]);
    return { legacy, all, allow, fileRoots };
}
export function napcatConfigWarnings(config) {
    const rules = resolveNapcatRules(config);
    return rules.all && rules.fileRoots.length === 0
        ? ['napcatApiAllow 含 * 但没配 napcatApiFileRoots：本机文件路径不受检查，协议端可能被诱导读任意本机文件；建议配置 napcatApiFileRoots']
        : [];
}
const LEGACY_TOOL_DESCRIPTION = '调用 NapCat 白名单内的 OneBot 扩展 API（群成员/文件/OCR/语音等）。非白名单 action 会被拒绝。';
const DENY_SUMMARY = '禁区（配置也改不了）：取凭据/密钥（get_cookies、get_credentials、get_clientkey、get_csrf_token、request_decrypt_key）、发原始包（send_packet）、退出/重启（bot_exit、set_restart）、.handle_quick_operation';
export function napcatToolDescription(r) {
    if (r.legacy)
        return LEGACY_TOOL_DESCRIPTION;
    const head = r.all
        ? '调用除禁区外的 OneBot 11 / NapCat 扩展动作。'
        : '调用白名单内的 OneBot 11 / NapCat 扩展 API（群成员/文件/OCR/语音等）。非白名单 action 会被拒绝。';
    const files = r.fileRoots.length > 0 ? '参数里的本机文件（绝对路径或 file://）必须在放行目录内，否则整次调用被拒。' : '';
    return head + DENY_SUMMARY + '。' + files + 'action 填 "' + NAPCAT_API_LIST_ACTION + '" 可查看当前放行规则（不调协议端）。';
}
export function napcatActionDescription(r) {
    if (r.legacy)
        return '白名单 action：' + DEFAULT_NAPCAT_API_ALLOW.join(' / ');
    const list = '；"' + NAPCAT_API_LIST_ACTION + '" = 查看当前放行规则';
    if (r.all)
        return '除禁区外的 OneBot 11 / NapCat 扩展动作名' + list;
    return '白名单 action：' + r.allow.join(' / ') + list;
}
export function napcatApiListing(r) {
    return {
        allow: r.all ? '*' : [...r.allow],
        deny: [...NAPCAT_API_DENY],
        denyMatching: '比较前 trim、转小写、去掉前导点/下划线、nc_ 前缀和 _async / _rate_limited 后缀',
        fileRoots: [...r.fileRoots],
        fileCheck: r.fileRoots.length > 0
            ? '参数里的本机文件（绝对路径、file://、CQ 码里的）必须在 fileRoots 内且存在；./ 和 ../ 相对路径一律不认'
            : '未配置放行目录，不检查参数里的本机文件路径',
    };
}
export function checkNapcatAction(action, r) {
    if (r.legacy) {
        if (typeof action !== 'string' || !DEFAULT_NAPCAT_API_ALLOW.includes(action)) {
            return 'qq_napcat_api: action 不在白名单内（' + DEFAULT_NAPCAT_API_ALLOW.join(', ') + '）';
        }
        return undefined;
    }
    if (typeof action !== 'string' || action.trim() === '') {
        return 'qq_napcat_api: action 必填（"' + NAPCAT_API_LIST_ACTION + '" 可查看当前放行规则）';
    }
    if (isDeniedAction(action)) {
        return 'qq_napcat_api: action「' + action.slice(0, 64) + '」在禁区内，配置也不能放行。' + DENY_SUMMARY;
    }
    if (r.all)
        return undefined;
    if (!r.allow.includes(action)) {
        return 'qq_napcat_api: action 不在白名单内（' + r.allow.join(', ') + '）；"' + NAPCAT_API_LIST_ACTION + '" 可查看当前放行规则';
    }
    return undefined;
}
const GROUP_FS_KEYS = new Set(['folder', 'folder_id', 'parent_id', 'parent_directory', 'target_directory', 'current_parent_directory']);
const TEXT_KEYS = new Set(['text', 'content', 'message', 'raw_message']);
const MAX_DEPTH = 32;
const MAX_STRINGS = 4096;
export function looksLikeLocalPath(value) {
    const v = value.trim();
    if (v === '')
        return false;
    if (/^file:/i.test(v))
        return true;
    if (/^[a-z][a-z0-9+.-]+:\/\//i.test(v))
        return false;
    return /^[a-z]:/i.test(v) || v.startsWith('/') || v.startsWith('\\') || v === '.' || v === '..' || /^\.\.?[\\/]/.test(v);
}
function cqParamValues(text) {
    const values = [];
    for (const m of text.matchAll(/\[CQ:[^\],]*((?:,[^\]]*)?)\]/gi)) {
        for (const pair of m[1].split(',')) {
            const eq = pair.indexOf('=');
            if (eq > 0)
                values.push(cqUnescape(pair.slice(eq + 1)));
        }
    }
    return values;
}
export function collectLocalPathCandidates(params) {
    const out = [];
    let seen = 0;
    const visit = (value, where, key, depth) => {
        if (depth > MAX_DEPTH)
            throw new Error('qq_napcat_api: params 嵌套太深，无法核对本机文件路径');
        if (typeof value === 'string') {
            seen += 1;
            if (seen > MAX_STRINGS)
                throw new Error('qq_napcat_api: params 里的字符串太多，无法核对本机文件路径');
            if (/\[CQ:/i.test(value)) {
                for (const inner of cqParamValues(value)) {
                    if (looksLikeLocalPath(inner))
                        out.push({ where: where + '（CQ 码）', value: inner });
                }
            }
            if (TEXT_KEYS.has(key) || GROUP_FS_KEYS.has(key))
                return;
            if (looksLikeLocalPath(value))
                out.push({ where, value });
            return;
        }
        if (Array.isArray(value)) {
            value.forEach((item, index) => visit(item, where + '[' + index + ']', key, depth + 1));
            return;
        }
        if (typeof value === 'object' && value !== null) {
            for (const [k, v] of Object.entries(value))
                visit(v, where + '.' + k, k.toLowerCase(), depth + 1);
        }
    };
    visit(params, 'params', '', 0);
    return out;
}
function pathReadings(value) {
    const v = value.trim();
    if (!/^file:/i.test(v))
        return [v];
    try {
        const viaUrl = fileURLToPath(new URL(v));
        const raw = decodeURIComponent(v.replace(/^file:/i, '').replace(/^\/\/\/(?=[a-z]:)/i, '').replace(/^\/\//, ''));
        return [viaUrl, raw];
    }
    catch {
        return undefined;
    }
}
function acceptableShape(path) {
    if (path.includes('\0'))
        return false;
    if (/^[\\/]{2}/.test(path) || path.startsWith('\\??\\'))
        return false;
    const isDrive = /^[a-z]:[\\/]/i.test(path);
    const isPosixAbs = path.startsWith('/') || (process.platform === 'win32' && path.startsWith('\\'));
    if (!isDrive && !isPosixAbs)
        return false;
    const rest = isDrive ? path.slice(2) : path;
    if (rest.includes(':'))
        return false;
    return true;
}
async function pathAllowed(value, roots) {
    const readings = pathReadings(value);
    if (readings === undefined)
        return false;
    for (const reading of readings) {
        if (!acceptableShape(reading) || (await resolveContainedPath(roots, resolve(reading))) === null)
            return false;
    }
    return true;
}
export async function checkNapcatParamPaths(params, r) {
    if (r.fileRoots.length === 0)
        return undefined;
    let candidates;
    try {
        candidates = collectLocalPathCandidates(params);
    }
    catch (error) {
        return describeError(error);
    }
    for (const candidate of candidates) {
        if (await pathAllowed(candidate.value, r.fileRoots))
            continue;
        const shown = JSON.stringify(candidate.value.slice(0, 256));
        return 'qq_napcat_api: ' + candidate.where + ' 的本机文件 ' + shown
            + ' 不在放行目录（napcatApiFileRoots）内、不存在或写法不接受（网络共享/设备路径/NTFS 流/相对路径）；只能用放行目录里已存在文件的绝对路径';
    }
    return undefined;
}
