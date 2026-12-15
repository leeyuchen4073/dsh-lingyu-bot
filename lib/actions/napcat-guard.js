/**
 * qq_napcat_api 安全策略：默认白名单、写死禁区、本机文件放行目录（按 realpath 落在 napcatApiFileRoots 内）。
 * 纯规则与校验，不调协议端；禁区和比较规则写死，配置打不开。
 */
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { expandHome } from '../chat/index.js';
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
        ? ['napcatApiAllow 含 *（禁区以外全部放行）但没有配置 napcatApiFileRoots：qq_napcat_api 参数里的本机文件路径不受检查，协议端可按模型给的路径读取本机任意文件；建议配置 napcatApiFileRoots']
        : [];
}
const LEGACY_TOOL_DESCRIPTION = '调用 NapCat 白名单内的 OneBot 扩展 API（群成员列表/信息、文件、OCR、AI 语音等）。非白名单 action 会被拒绝。';
const DENY_SUMMARY = '禁区（配置也打不开）：取登录凭据和密钥（get_cookies、get_credentials、get_clientkey、get_csrf_token、request_decrypt_key）、发原始协议包（send_packet）、让协议端退出或重启（bot_exit、set_restart）、.handle_quick_operation';
export function napcatToolDescription(r) {
    if (r.legacy)
        return LEGACY_TOOL_DESCRIPTION;
    const head = r.all
        ? '调用 OneBot 11 / NapCat 扩展 API：除禁区外的 OneBot 11 / NapCat 扩展动作都可以调用。'
        : '调用白名单内的 OneBot 11 / NapCat 扩展 API（群成员列表/信息、文件、OCR、AI 语音等）。非白名单 action 会被拒绝。';
    const files = r.fileRoots.length > 0 ? '参数里的本机文件（绝对路径或 file:// 地址）必须在放行目录内，否则整次调用被拒绝。' : '';
    return head + DENY_SUMMARY + '。' + files + 'action 填 "' + NAPCAT_API_LIST_ACTION + '" 可查看当前放行规则（不调用协议端）。';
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
        denyMatching: '比较前去掉首尾空白、统一小写、去掉前导的点和下划线、nc_ 前缀和 _async / _rate_limited 后缀',
        fileRoots: [...r.fileRoots],
        fileCheck: r.fileRoots.length > 0
            ? '参数里的本机文件（绝对路径、file:// 地址、CQ 码里的这两种）必须在 fileRoots 内且存在；./ 和 ../ 开头的相对路径一律不认'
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
    if (/^base64:\/\//i.test(v))
        return false;
    if (/^[a-z]:/i.test(v))
        return true;
    if (v.startsWith('/') || v.startsWith('\\'))
        return true;
    if (v === '.' || v === '..' || /^\.\.?[\\/]/.test(v))
        return true;
    return false;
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
    if (/^file:/i.test(v)) {
        let viaUrl;
        try {
            viaUrl = fileURLToPath(new URL(v));
        }
        catch {
            return undefined;
        }
        let raw;
        try {
            raw = decodeURIComponent(v.replace(/^file:/i, '').replace(/^\/\/\/(?=[a-z]:)/i, '').replace(/^\/\//, ''));
        }
        catch {
            return undefined;
        }
        return [viaUrl, raw];
    }
    return [v];
}
/** 只认「像绝对路径」的写法：UNC / 设备路径 / NTFS 流 / 相对路径 / 盘符相对路径（C:foo）一律不认。 */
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
export async function checkNapcatParamPaths(params, r) {
    if (r.fileRoots.length === 0)
        return undefined;
    let candidates;
    try {
        candidates = collectLocalPathCandidates(params);
    }
    catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    for (const candidate of candidates) {
        const shown = JSON.stringify(candidate.value.slice(0, 256));
        const readings = pathReadings(candidate.value);
        let ok = readings !== undefined;
        if (readings !== undefined) {
            for (const reading of readings) {
                if (!acceptableShape(reading) || (await resolveContainedPath(r.fileRoots, resolve(reading))) === null) {
                    ok = false;
                    break;
                }
            }
        }
        if (!ok) {
            return 'qq_napcat_api: ' + candidate.where + ' 的本机文件 ' + shown
                + ' 不在放行目录（napcatApiFileRoots）内、不存在，或是不接受的写法（网络共享 / 设备路径 / NTFS 流 / 相对路径）；只能用放行目录里已存在文件的绝对路径';
        }
    }
    return undefined;
}
