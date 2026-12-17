/**
 * QQ 会话 agent scope 的 15 个 qq_* 工具（不挂插件 root，Web 会话不可见）。
 * 成员门控在 execute 时按当前回合档位判：管理员/无 QQ 绑定全放；none 档只放 12 个白名单且 napcat 仅 delete_msg（撤回自己消息）与 get_forward_msg（合并转发自查）；qq_inject 仅管理员；
 * all 档放所有成员工具（qq_inject 仍仅管理员）；send_forward 不在 none 白名单里。本地媒体根 = mediaDir + 会话工作区 + 自定义素材目录；qq_send_image 外链由插件下载后再发（SSRF/内网过滤走 MediaStore）。
 */
import { mkdir, open, readdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { extname, isAbsolute, join, resolve, sep } from 'node:path';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { bubbleGapMs, clampSegmentsInterval, cleanOutboundText, displayNameOf, formatClock, numericReplyId, parseInbound, parseTarget, stripMarkdown, } from '../chat/index.js';
import { extForUrl, fileToBase64, isUrl } from '../media/index.js';
import { normalizeMessageSnapshot } from '../onebot/normalize.js';
import { checkNapcatAction, checkNapcatParamPaths, napcatActionDescription, napcatApiListing, napcatToolDescription, resolveNapcatRules, NAPCAT_API_LIST_ACTION, } from './napcat-guard.js';
import { SILENT_MAX_MINUTES } from './commands.js';
const ADMIN_ONLY_TOOLS = new Set(['qq_inject']);
export const MEMBER_ALLOWED_TOOLS = new Set([
    'qq_send_text', 'qq_send_image', 'qq_send_voice', 'qq_send_video', 'qq_send_file', 'qq_send_segments', 'qq_poke',
    'qq_group_history', 'qq_history_search', 'qq_napcat_api', 'qq_recall', 'qq_sticker',
]);
export const MEMBER_ALLOWED_NAPCAT_ACTIONS = new Set(['delete_msg', 'get_forward_msg']);
const MEMBER_TOOL_HINT = '群里成员可用文字/图片/语音/视频/文件/分段/戳一戳/撤回/群历史/搜聊天记录/贴图；qq_recall 撤回自己的消息，qq_napcat_api 可 delete_msg（自己的消息）与 get_forward_msg（合并转发自查）；发送合并转发仅管理员';
const IMAGE_MAX = 8 * 1024 * 1024;
const VOICE_MAX = 15 * 1024 * 1024;
const FILE_MAX = 20 * 1024 * 1024;
const RECALL_WINDOW_MS = 2 * 60_000;
const sessionIdOf = (exec) => (exec?.agent?.session?.id === undefined ? undefined : String(exec.agent.session.id));
const describeError = (error) => (error instanceof Error ? (error.message !== '' ? error.message : error.name) : String(error));
function parseHistoryBound(raw, end, label) {
    if (raw === undefined || raw === null)
        return undefined;
    if (typeof raw !== 'string')
        throw new Error('qq_history_search: ' + label + ' 需为日期时间字符串');
    const text = raw.trim();
    if (text === '')
        return undefined;
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(text);
    if (match === null)
        throw new Error('qq_history_search: ' + label + ' 格式应为 YYYY-MM-DD 或 YYYY-MM-DD HH:MM[:SS]（本机时区）');
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hasTime = match[4] !== undefined;
    const hour = hasTime ? Number(match[4]) : end ? 23 : 0;
    const minute = hasTime ? Number(match[5]) : end ? 59 : 0;
    const second = hasTime ? (match[6] !== undefined ? Number(match[6]) : end ? 59 : 0) : end ? 59 : 0;
    const date = new Date(year, month - 1, day, hour, minute, second, end ? 999 : 0);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day || date.getHours() !== hour || date.getMinutes() !== minute || date.getSeconds() !== second) {
        throw new Error('qq_history_search: ' + label + ' 不是有效的日期时间：' + text);
    }
    return date.getTime();
}
function resolveChat(deps, exec, chatIdArg) {
    const sessionId = sessionIdOf(exec);
    const own = sessionId === undefined ? undefined : deps.registry.chatForSession(sessionId);
    const explicit = typeof chatIdArg === 'string' && chatIdArg.trim() !== '' ? chatIdArg.trim() : undefined;
    const chatId = explicit ?? own;
    if (chatId === undefined)
        throw new Error('无法确定目标会话：请传 chat_id（格式 private:<qq> 或 group:<群号>）');
    if (explicit !== undefined && parseTarget(explicit) === undefined)
        throw new Error('目标会话格式不对：' + explicit + '（应为 private:<qq> 或 group:<群号>）');
    const access = deps.registry.toolAccessForSession(sessionId);
    if (access.memberTier && own !== undefined && chatId !== own)
        throw new Error('成员档只能操作当前会话：' + own);
    return chatId;
}
/** 管理员/成员 alike：媒体目录 + 该会话工作区 + 自定义素材目录（成员档不再有单独箱子）。 */
function mediaRoots(deps, chatId) {
    const roots = [deps.media.dir, deps.registry.effectiveCwd(chatId)];
    const asset = String(deps.config.assetDir ?? '').trim();
    if (asset !== '' && !roots.includes(asset))
        roots.push(asset);
    return roots;
}
const STICKER_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
async function imageHeaderOk(path) {
    let handle;
    try {
        handle = await open(path, 'r');
        const buf = Buffer.alloc(12);
        const { bytesRead } = await handle.read(buf, 0, 12, 0);
        if (bytesRead < 4)
            return false;
        if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
            return true;
        if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
            return true;
        if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38)
            return true;
        return bytesRead >= 12 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
    }
    catch {
        return false;
    }
    finally {
        if (handle !== undefined)
            await handle.close().catch(() => undefined);
    }
}
async function stickerRoot(deps) {
    const root = String(deps.config.assetDir ?? '').trim();
    if (root === '')
        throw new Error('qq_sticker: 还没配置素材目录（默认 ~/.dsh/lingyu-bot/stickers）');
    try {
        await mkdir(root, { recursive: true });
    }
    catch (error) {
        throw new Error('qq_sticker: 素材目录创建失败：' + root + '（' + describeError(error) + '）');
    }
    let info;
    try {
        info = await stat(root);
    }
    catch {
        throw new Error('qq_sticker: 素材目录读取失败：' + root);
    }
    if (!info.isDirectory())
        throw new Error('qq_sticker: 素材目录不是目录：' + root);
    return root;
}
async function scanStickers(root, maxBytes, keyword) {
    const out = [];
    const needle = keyword === undefined ? '' : keyword.toLowerCase();
    const walk = async (dir, prefix) => {
        const entries = await readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
            if (entry.name.startsWith('.') || entry.isSymbolicLink())
                continue;
            const abs = join(dir, entry.name);
            const rel = prefix === '' ? entry.name : prefix + '/' + entry.name;
            if (entry.isDirectory()) {
                await walk(abs, rel);
                continue;
            }
            if (!entry.isFile() || !STICKER_EXTS.has(extname(entry.name).toLowerCase()))
                continue;
            if (needle !== '' && !rel.toLowerCase().includes(needle))
                continue;
            let info;
            try {
                info = await stat(abs);
            }
            catch {
                continue;
            }
            if (!info.isFile() || info.size <= 0 || info.size > maxBytes)
                continue;
            if (!(await imageHeaderOk(abs)))
                continue;
            out.push({ rel, abs });
        }
    };
    await walk(root, '');
    out.sort((a, b) => a.rel.localeCompare(b.rel));
    return out;
}
function stickerRelPath(raw) {
    if (typeof raw !== 'string' || raw.trim() === '')
        throw new Error('qq_sticker: path 不能为空');
    const rel = raw.trim().replace(/\\/g, '/');
    if (isAbsolute(rel) || rel.startsWith('/'))
        throw new Error('qq_sticker: path 只能是素材目录里的相对路径');
    const parts = rel.split('/');
    if (parts.some(part => part === '' || part === '.' || part === '..' || part.startsWith('.')))
        throw new Error('qq_sticker: path 不能包含 . / .. 或隐藏路径');
    if (!STICKER_EXTS.has(extname(parts[parts.length - 1]).toLowerCase()))
        throw new Error('qq_sticker: 只支持 png / jpg / jpeg / webp / gif 图片');
    return parts.join('/');
}
async function stickerAbsPath(root, rel, maxBytes) {
    const rootReal = await realpath(root);
    const candidate = resolve(rootReal, rel);
    let real;
    try {
        real = await realpath(candidate);
    }
    catch {
        throw new Error('qq_sticker: 图片不存在：' + rel);
    }
    if (real !== rootReal && !real.startsWith(rootReal + sep))
        throw new Error('qq_sticker: 图片不在素材目录内：' + rel);
    let info;
    try {
        info = await stat(real);
    }
    catch {
        throw new Error('qq_sticker: 图片读取失败：' + rel);
    }
    if (!info.isFile())
        throw new Error('qq_sticker: 不是图片文件：' + rel);
    if (info.size <= 0 || info.size > maxBytes)
        throw new Error('qq_sticker: 图片为空或超过发送上限：' + rel);
    if (!(await imageHeaderOk(real)))
        throw new Error('qq_sticker: 不是有效的图片：' + rel);
    return real;
}
function stickerOutput() {
    return {
        schema: { type: 'json' },
        render: (_args, value) => {
            const v = value;
            if (v?.mode === 'send')
                return [{ type: 'text', text: '已发送贴图：' + String(v.path ?? '') }];
            if (v?.mode === 'categories') {
                const lines = ['共 ' + String(v.total ?? 0) + ' 张图片：'];
                for (const cat of v.categories ?? [])
                    lines.push('- ' + cat.name + '：' + cat.count + ' 张');
                return [{ type: 'text', text: lines.join('\n') }];
            }
            const total = Number(v?.total ?? 0);
            const items = v?.items ?? [];
            if (total === 0)
                return [{ type: 'text', text: '没有匹配的图片' }];
            const lines = ['匹配 ' + total + ' 张' + (v?.keyword != null ? '（关键词：' + v.keyword + '）' : '') + '：'];
            for (const item of items)
                lines.push('- ' + item);
            if (Number(v?.remaining ?? 0) > 0)
                lines.push('…还有 ' + String(v?.remaining) + ' 张，用 offset 或更细的关键词继续');
            return [{ type: 'text', text: lines.join('\n') }];
        },
    };
}
async function fencedMediaFile(path, maxBytes, allowedRoots) {
    try {
        return await fileToBase64(path, { maxBytes, allowedRoots });
    }
    catch (error) {
        if (error instanceof Error && error.message.startsWith('path not allowed or does not exist'))
            throw new Error('本地路径不在允许的媒体目录内（媒体目录或会话工作区），或文件不存在：' + path);
        throw error;
    }
}
function sendOutput() {
    return {
        schema: { type: 'json' },
        render: (_args, value) => [{ type: 'text', text: value?.messageId != null ? '已发送（message_id=' + value.messageId + '）' : '已发送' }],
    };
}
async function sendPath(deps, exec, args, tool, segmentType, maxBytes, withName) {
    if (typeof args.path !== 'string' || args.path === '')
        throw new Error(tool + ': path 必填');
    const chatId = resolveChat(deps, exec, args.chat_id);
    const file = await fencedMediaFile(args.path, maxBytes, mediaRoots(deps, chatId));
    const data = { file };
    if (withName)
        data.name = typeof args.name === 'string' && args.name !== '' ? args.name : args.path.split(/[\\/]/).pop() ?? 'file';
    const messageId = await deps.outbound.sendSegments(chatId, [{ type: segmentType, data }]);
    return { sent: true, messageId: messageId ?? null };
}
function forwardNodeId(raw) {
    if (typeof raw !== 'string')
        return undefined;
    const text = raw.trim();
    const value = numericReplyId(text);
    return value === undefined || value === 0 ? undefined : text;
}
let senderIdLock = Promise.resolve();
function withSenderIdLock(run) {
    const result = senderIdLock.then(run, run);
    senderIdLock = result.then(() => undefined, () => undefined);
    return result;
}
function senderIdRange(chatId) {
    if (chatId.startsWith('group:'))
        return { start: 1001, end: 1999, valid: value => /^1\d{3}$/.test(value) && value !== '1000' };
    return { start: 11000, end: 11999, valid: value => /^11\d{3}$/.test(value) };
}
async function chatSenderId(stateDir, chatId, isAdminPrivate) {
    if (isAdminPrivate)
        return '1000';
    const file = stateDir === '' ? '' : join(stateDir, 'agent-sender-ids.json');
    const readMap = async () => {
        if (file === '')
            return {};
        try {
            const value = JSON.parse(await readFile(file, 'utf8'));
            return typeof value === 'object' && value !== null ? value : {};
        }
        catch {
            return {};
        }
    };
    return withSenderIdLock(async () => {
        const map = await readMap();
        const range = senderIdRange(chatId);
        const existing = map[chatId];
        if (typeof existing === 'string' && range.valid(existing))
            return existing;
        const used = new Set(Object.values(map).map(value => String(value)));
        let hash = 2166136261;
        for (let index = 0; index < chatId.length; index += 1) {
            hash ^= chatId.charCodeAt(index);
            hash = Math.imul(hash, 16777619) >>> 0;
        }
        const count = range.end - range.start + 1;
        const base = range.start + (hash % count);
        let chosen = '';
        for (let offset = 0; offset < count; offset += 1) {
            const candidate = String(range.start + ((base - range.start + offset) % count));
            if (!used.has(candidate)) {
                chosen = candidate;
                break;
            }
        }
        if (chosen === '')
            throw new Error('qq_inject: 没有可用的注入号');
        map[chatId] = chosen;
        if (file !== '') {
            await mkdir(stateDir, { recursive: true });
            await writeFile(file, JSON.stringify(map, null, 2) + '\n');
        }
        return chosen;
    });
}
export function registerTools(agentCtx, deps) {
    const disposers = [];
    const napcatRules = () => deps.napcat ?? resolveNapcatRules({ allow: deps.config.napcatApiAllow, fileRoots: deps.config.napcatApiFileRoots });
    const napcat = napcatRules();
    const wait = deps.wait ?? ((ms) => (ms > 0 ? new Promise(resolve => { setTimeout(resolve, ms); }) : Promise.resolve()));
    const register = (tool) => {
        const execute = tool.execute;
        const toolName = tool.name;
        const gated = {
            ...tool,
            execute: async (args, exec) => {
                const access = deps.registry.toolAccessForSession(sessionIdOf(exec));
                if (!access.admin && ADMIN_ONLY_TOOLS.has(toolName))
                    throw new Error('当前发言人为成员档位，' + toolName + ' 不对成员开放：' + MEMBER_TOOL_HINT);
                if (!access.allTools && !MEMBER_ALLOWED_TOOLS.has(toolName))
                    throw new Error('当前发言人为成员档位，' + toolName + ' 不对成员开放：' + MEMBER_TOOL_HINT);
                return execute(args, exec);
            },
        };
        disposers.push(agentCtx.tools.register(gated));
    };
    register(defineTool({
        name: 'qq_send_image',
        description: '向 QQ 会话发送一张或多张图片（本地文件路径或 http(s) URL，最多 9 张）。用于回复用户时附带截图/生成图等。',
        parameters: {
            sources: { type: 'array', items: { type: 'string' }, required: true, description: '图片来源：本地绝对路径或 http(s) URL，最多 9 个' },
            chat_id: { type: 'string', description: '目标会话，格式 private:<QQ号> 或 group:<群号>；省略时默认当前会话' },
            caption: { type: 'string', description: '图片说明文字（可选，作为图片前的文本发送）' },
        },
        output: sendOutput(),
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const imageMax = deps.config.outboundImageMaxBytes ?? IMAGE_MAX;
            const a = args;
            const sources = Array.isArray(a.sources) ? a.sources.filter((s) => typeof s === 'string' && s.trim() !== '') : [];
            if (sources.length === 0)
                throw new Error('qq_send_image: sources 不能为空');
            if (sources.length > 9)
                throw new Error('qq_send_image: 一次最多 9 张图片');
            const chatId = resolveChat(deps, exec, a.chat_id);
            const segments = [];
            if (typeof a.caption === 'string' && a.caption !== '') {
                const caption = stripMarkdown(a.caption).trim();
                if (caption !== '')
                    segments.push({ type: 'text', data: { text: caption } });
            }
            for (const source of sources) {
                if (isUrl(source)) {
                    let downloaded;
                    try {
                        downloaded = await deps.media.downloadUrl(source, extForUrl(source, 'image'), imageMax);
                    }
                    catch (error) {
                        throw new Error('qq_send_image: 图片来源下载失败或不被允许（' + source + '）：' + describeError(error));
                    }
                    segments.push({ type: 'image', data: { file: await fileToBase64(downloaded, { maxBytes: imageMax, allowedRoots: [deps.media.dir] }) } });
                }
                else
                    segments.push({ type: 'image', data: { file: await fencedMediaFile(source, imageMax, mediaRoots(deps, chatId)) } });
            }
            const messageId = await deps.outbound.sendSegments(chatId, segments);
            return { sent: true, messageId: messageId ?? null };
        },
    }));
    register(defineTool({
        name: 'qq_sticker',
        description: '在素材目录（默认 ~/.dsh/lingyu-bot/stickers）里找图或发图。',
        parameters: {
            keyword: { type: 'string', description: '关键词（匹配分类和文件名）；省略=全部' },
            path: { type: 'string', description: '要发的图片相对路径（列表里拿到的）' },
            random: { type: 'boolean', description: '随机发一张（按 keyword 范围）；不能和 path 同时用' },
            limit: { type: 'number', description: '列表条数（1–50，默认 30）' },
            offset: { type: 'number', description: '列表偏移（默认 0）' },
            chat_id: { type: 'string', description: '目标会话；省略时默认当前会话' },
        },
        output: stickerOutput(),
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const a = args;
            const imageMax = deps.config.outboundImageMaxBytes ?? IMAGE_MAX;
            const limitRaw = a.limit === undefined || a.limit === null || a.limit === '' ? 30 : Number(a.limit);
            const offsetRaw = a.offset === undefined || a.offset === null || a.offset === '' ? 0 : Number(a.offset);
            if (!Number.isInteger(limitRaw) || limitRaw < 1 || limitRaw > 50)
                throw new Error('qq_sticker: limit 需为整数 1–50');
            if (!Number.isInteger(offsetRaw) || offsetRaw < 0)
                throw new Error('qq_sticker: offset 需为非负整数');
            const keyword = typeof a.keyword === 'string' && a.keyword.trim() !== '' ? a.keyword.trim() : undefined;
            const hasPath = a.path !== undefined && a.path !== null && a.path !== '';
            const random = a.random === true;
            if (hasPath && random)
                throw new Error('qq_sticker: path 不能和 random 同时用');
            const root = await stickerRoot(deps);
            if (hasPath) {
                const rel = stickerRelPath(a.path);
                const abs = await stickerAbsPath(root, rel, imageMax);
                const chatId = resolveChat(deps, exec, a.chat_id);
                const file = await fencedMediaFile(abs, imageMax, [root]);
                const messageId = await deps.outbound.sendSegments(chatId, [{ type: 'image', data: { file } }]);
                return { ok: true, mode: 'send', path: rel, messageId: messageId ?? null };
            }
            let entries;
            try {
                entries = await scanStickers(root, imageMax, keyword);
            }
            catch (error) {
                throw new Error('qq_sticker: 读取素材目录失败：' + root + '（' + describeError(error) + '）');
            }
            if (random) {
                if (entries.length === 0)
                    throw new Error(keyword === undefined ? 'qq_sticker: 素材目录里没有可发送的图片' : 'qq_sticker: 没有找到包含「' + keyword + '」的图片');
                const pick = entries[Math.min(entries.length - 1, Math.floor(Math.random() * entries.length))];
                const chatId = resolveChat(deps, exec, a.chat_id);
                const file = await fencedMediaFile(pick.abs, imageMax, [root]);
                const messageId = await deps.outbound.sendSegments(chatId, [{ type: 'image', data: { file } }]);
                return { ok: true, mode: 'send', path: pick.rel, messageId: messageId ?? null };
            }
            if (keyword === undefined) {
                const cats = new Map();
                for (const entry of entries) {
                    const first = entry.rel.includes('/') ? entry.rel.split('/')[0] : '(根目录)';
                    cats.set(first, (cats.get(first) ?? 0) + 1);
                }
                return { ok: true, mode: 'categories', total: entries.length, categories: [...cats].map(([name, count]) => ({ name, count })) };
            }
            const items = entries.slice(offsetRaw, offsetRaw + limitRaw).map(entry => entry.rel);
            return { ok: true, mode: 'list', keyword, total: entries.length, offset: offsetRaw, limit: limitRaw, remaining: Math.max(0, entries.length - offsetRaw - items.length), items };
        },
    }));
    register(defineTool({
        name: 'qq_send_voice',
        description: '向 QQ 会话发送一条语音消息（本地音频文件路径，mp3/wav/silk 等；NapCat 负责转码）。',
        parameters: {
            path: { type: 'string', required: true, description: '本地音频文件绝对路径' },
            chat_id: { type: 'string', description: '目标会话；省略时默认当前会话' },
        },
        output: sendOutput(),
        isConcurrencySafe: () => true,
        execute: (args, exec) => sendPath(deps, exec, args, 'qq_send_voice', 'record', deps.config.maxVoiceBytes ?? VOICE_MAX, false),
    }));
    register(defineTool({
        name: 'qq_send_video',
        description: '向 QQ 会话发送一条视频消息（本地视频文件绝对路径）。',
        parameters: {
            path: { type: 'string', required: true, description: '本地视频文件绝对路径' },
            chat_id: { type: 'string', description: '目标会话；省略时默认当前会话' },
        },
        output: sendOutput(),
        isConcurrencySafe: () => true,
        execute: (args, exec) => sendPath(deps, exec, args, 'qq_send_video', 'video', deps.config.maxFileBytes ?? FILE_MAX, false),
    }));
    register(defineTool({
        name: 'qq_send_file',
        description: '向 QQ 会话发送一个文件（本地文件绝对路径）。',
        parameters: {
            path: { type: 'string', required: true, description: '本地文件绝对路径' },
            name: { type: 'string', description: '文件名（默认取路径文件名）' },
            chat_id: { type: 'string', description: '目标会话；省略时默认当前会话' },
        },
        output: sendOutput(),
        isConcurrencySafe: () => true,
        execute: (args, exec) => sendPath(deps, exec, args, 'qq_send_file', 'file', deps.config.maxFileBytes ?? FILE_MAX, true),
    }));
    register(defineTool({
        name: 'qq_send_forward',
        description: '以「合并转发」形式向 QQ 会话发送多条消息（适合代码+说明、分步报告、把几条聊天记录转给别人等）。每个节点二选一：自己写的 { name, content }；或 { id } 转发一条已有消息（显示原发送者和原内容）。两种可以混排。',
        parameters: {
            messages: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: {
                        id: { type: 'string', description: '要转发的已有消息的 message_id（十进制数字串，如前缀行里的 #12 那个）；填了就转发那条消息，name/content 不用填、填了也不用' },
                        name: { type: 'string', description: '自写节点的显示名（≤24 字，默认「助手」）' },
                        content: { type: 'string', description: '自写节点的消息内容（≤500 字；不带 id 时必填）' },
                    },
                    additionalProperties: true,
                },
                required: true,
                description: '合并转发的消息节点列表，按顺序展示',
            },
            chat_id: { type: 'string', description: '目标会话；省略时默认当前会话' },
        },
        output: sendOutput(),
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const a = args;
            if (!Array.isArray(a.messages) || a.messages.length === 0)
                throw new Error('qq_send_forward: messages 不能为空');
            const nodes = a.messages.map((item, index) => {
                const node = (item ?? {});
                if (node.id !== undefined && node.id !== null && node.id !== '') {
                    const id = forwardNodeId(node.id);
                    if (id === undefined)
                        throw new Error('qq_send_forward: 第 ' + (index + 1) + ' 条的 id 不是有效的消息 id（要十进制数字串，如前缀行里的 #12 那个）');
                    return { id };
                }
                return { name: typeof node.name === 'string' && node.name !== '' ? node.name : '助手', content: typeof node.content === 'string' ? node.content : '' };
            });
            if (nodes.some(node => 'content' in node && node.content === ''))
                throw new Error('qq_send_forward: 每条消息都需要 content（转发已有消息用 id）');
            const chatId = resolveChat(deps, exec, a.chat_id);
            await deps.outbound.sendForward(chatId, nodes);
            return { sent: true, messageId: null };
        },
    }));
    register(defineTool({
        name: 'qq_send_text',
        description: '向 QQ 会话发送一条独立的文字消息，可选地引用某条消息（reply_to=那条消息的 messageId）。对方一次连发多条时用它一条一条答。',
        parameters: {
            text: { type: 'string', required: true, description: '要发送的文字' },
            chat_id: { type: 'string', description: '目标会话，格式 private:<QQ号> 或 group:<群号>；省略时默认当前会话' },
            reply_to: {
                type: 'string',
                description: deps.config.promptStyle === 'plain'
                    ? '要引用的消息 id（消息抬头里「这条编号」后面那串），省略=不引用'
                    : '要引用的消息 id：入站前缀行里的 #12，或真实的 message id；省略=不引用',
            },
        },
        output: sendOutput(),
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const a = args;
            const raw = typeof a.text === 'string' ? a.text : '';
            const text = deps.config.outboundDefenseEnabled === false ? raw : cleanOutboundText(raw, { promptStyle: deps.config.promptStyle });
            if (text.trim() === '')
                throw new Error('qq_send_text: text 不能为空');
            const chatId = resolveChat(deps, exec, a.chat_id);
            const replyTo = typeof a.reply_to === 'string' && a.reply_to.trim() !== '' ? a.reply_to.trim() : undefined;
            const ids = await deps.outbound.sendText(chatId, text, replyTo === undefined ? {} : { replyTo });
            return { sent: true, messageId: ids.length > 0 ? String(ids[ids.length - 1]) : null };
        },
    }));
    register(defineTool({
        name: 'qq_recall',
        description: '撤回我自己刚发的消息（默认最近 1 条，最多 5 条，仅限 2 分钟内）。',
        parameters: {
            count: { type: 'number', description: '撤回最近连续几条（1–5，默认 1）；不能和 match 同时用' },
            match: { type: 'string', description: '按内容找某条再撤；命中多条不撤，会列出来' },
            chat_id: { type: 'string', description: '目标会话，格式 private:<QQ号> 或 group:<群号>；省略时默认当前会话' },
        },
        output: {
            schema: { type: 'object', additionalProperties: true },
            render: (_args, value) => {
                const v = value;
                if (v?.ok !== true) {
                    const done = Array.isArray(v?.recalled) ? v.recalled.length : 0;
                    return [{ type: 'text', text: done > 0 ? '撤回了 ' + done + ' 条，但有一条失败：' + String(v?.error ?? '') : '没撤成：' + String(v?.error ?? '未知错误') }];
                }
                return [{ type: 'text', text: '已撤回 ' + String(v?.recalled?.length ?? 0) + ' 条消息' }];
            },
        },
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const a = args;
            const chatId = resolveChat(deps, exec, a.chat_id);
            const countProvided = a.count !== undefined && a.count !== null && a.count !== '';
            const matchProvided = a.match !== undefined && a.match !== null && a.match !== '';
            const rawCount = countProvided ? Number(a.count) : 1;
            if (!Number.isInteger(rawCount) || rawCount < 1 || rawCount > 5)
                throw new Error('qq_recall: count 需为整数 1–5');
            if (matchProvided && countProvided)
                throw new Error('qq_recall: match 不能和 count 同时用');
            if (a.match !== undefined && a.match !== null && typeof a.match !== 'string')
                throw new Error('qq_recall: match 需为字符串');
            const needle = matchProvided ? String(a.match).trim() : '';
            if (matchProvided && needle === '')
                throw new Error('qq_recall: match 不能为空');
            if (deps.outbound.recentSentMessages === undefined)
                throw new Error('qq_recall: 当前出站不支持撤回记录');
            const now = deps.now?.() ?? Date.now();
            const recent = deps.outbound.recentSentMessages(chatId, 10);
            const eligible = recent.filter(item => now - item.at <= RECALL_WINDOW_MS);
            if (eligible.length === 0)
                throw new Error(recent.length === 0 ? 'qq_recall: 没有可撤回的消息记录' : 'qq_recall: 最近的消息已超过 2 分钟撤回时限');
            let targets;
            if (matchProvided) {
                const lower = needle.toLowerCase();
                const matches = eligible.filter(item => item.text.toLowerCase().includes(lower));
                if (matches.length === 0)
                    throw new Error('qq_recall: 没有内容包含「' + needle + '」的可撤回消息');
                if (matches.length > 1) {
                    const list = matches.slice().reverse().map(item => {
                        const fromNewest = eligible.length - eligible.indexOf(item);
                        const preview = item.text.replace(/\s+/g, ' ').slice(0, 40);
                        return '倒数第' + fromNewest + '条「' + preview + '」';
                    });
                    throw new Error('qq_recall: 有 ' + matches.length + ' 条都包含「' + needle + '」，没撤：' + list.join('；') + '；请给更具体的 match');
                }
                targets = matches;
            }
            else {
                targets = eligible.slice(-rawCount).reverse();
            }
            const recalled = [];
            for (const item of targets) {
                try {
                    await deps.connection.callApi('delete_msg', { message_id: item.id });
                    deps.outbound.forgetSentMessage?.(chatId, item.id);
                    recalled.push(item.id);
                }
                catch (error) {
                    if (recalled.length === 0)
                        throw new Error('qq_recall: 撤回失败：' + describeError(error));
                    return { ok: false, recalled, failed: item.id, error: describeError(error) };
                }
            }
            return { ok: true, recalled };
        },
    }));
    if (deps.config.segments?.enabled === true)
        register(defineTool({
            name: 'qq_send_segments',
            description: '向 QQ 会话按顺序发送多条独立的纯文本气泡（每段一条单独消息）。仅在你明确需要分条呈现时使用——不会自动分段，需自行拆好每段文字；相邻两段的等待默认跟正文分条一个节奏（按下一段的字数算，带随机抖动），插件配置了固定间隔时用它（可用本工具的 intervalMs 参数临时覆盖）。普通回复请直接输出文本即可。',
            parameters: {
                segments: { type: 'array', items: { type: 'string' }, required: true, description: '文本段列表：按顺序逐条发送为独立气泡；最多 9 段，每段 ≤500 字且不能为空' },
                intervalMs: { type: 'number', description: '可选：覆盖全局的相邻段发送间隔（毫秒，0–3000，超界按边界截断）；省略时用插件页配置 segments.intervalMs（默认 1000 = 每段之间隔 1 秒）' },
                chat_id: { type: 'string', description: '目标会话，格式 private:<QQ号> 或 group:<群号>；省略时默认当前会话' },
            },
            output: {
                schema: { type: 'json' },
                render: (_args, value) => {
                    const v = value;
                    return [{ type: 'text', text: '已发送 ' + (v.count ?? 0) + ' 条分段消息' }];
                },
            },
            isConcurrencySafe: () => false,
            execute: async (args, exec) => {
                if (deps.config.segments?.enabled !== true)
                    throw new Error('qq_send_segments: 分段发送已在设置中关闭');
                const a = args;
                const texts = Array.isArray(a.segments) ? a.segments.filter((s) => typeof s === 'string' && s.trim() !== '') : [];
                if (texts.length === 0)
                    throw new Error('qq_send_segments: segments 不能为空（需为非空文本段数组）');
                if (texts.length > 9)
                    throw new Error('qq_send_segments: 一次最多 9 段');
                if (texts.some(t => t.length > 500))
                    throw new Error('qq_send_segments: 每段最多 500 字');
                const override = typeof a.intervalMs === 'number' && Number.isFinite(a.intervalMs);
                const configured = clampSegmentsInterval(deps.config.segments?.intervalMs ?? 0);
                const intervalMs = override ? clampSegmentsInterval(a.intervalMs) : configured;
                const autoGap = !override && configured === 0 && deps.config.bubblesEnabled !== false;
                const cleaned = texts.map(t => stripMarkdown(t).trim()).filter(t => t !== '');
                if (cleaned.length === 0)
                    throw new Error('qq_send_segments: 去掉 Markdown 后没有可发送内容');
                const chatId = resolveChat(deps, exec, a.chat_id);
                if (cleaned.length < texts.length)
                    deps.log('info', 'qq_send_segments: ' + (texts.length - cleaned.length) + '/' + texts.length + ' 段 Markdown 清洗后为空，已丢弃: chat=' + chatId);
                const messageIds = [];
                for (let i = 0; i < cleaned.length; i += 1) {
                    if (i > 0)
                        await wait(autoGap ? bubbleGapMs(cleaned[i], deps.config) : intervalMs);
                    messageIds.push((await deps.outbound.sendSegments(chatId, [{ type: 'text', data: { text: cleaned[i] } }])) ?? null);
                }
                return { sent: true, count: messageIds.length, messageIds };
            },
        }));
    register(defineTool({
        name: 'qq_napcat_api',
        description: napcatToolDescription(napcat),
        parameters: {
            action: { type: 'string', required: true, description: napcatActionDescription(napcat) },
            params: { type: 'object', additionalProperties: true, description: 'action 参数（JSON 对象）' },
        },
        output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }] },
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const a = args;
            const memberTier = !deps.registry.toolAccessForSession(sessionIdOf(exec)).allTools;
            const rules = napcatRules();
            if (!rules.legacy && a.action === NAPCAT_API_LIST_ACTION) {
                if (memberTier)
                    throw new Error('成员档不能查看 napcat 放行清单');
                return napcatApiListing(rules);
            }
            const refused = checkNapcatAction(a.action, rules);
            if (refused !== undefined)
                throw new Error(refused);
            const action = a.action;
            if (memberTier && !MEMBER_ALLOWED_NAPCAT_ACTIONS.has(action)) {
                throw new Error('当前发言人为成员档位，qq_napcat_api 只放行 ' + [...MEMBER_ALLOWED_NAPCAT_ACTIONS].join(', ') + '（撤回、合并转发自查）');
            }
            const params = typeof a.params === 'object' && a.params !== null ? a.params : {};
            const badPath = await checkNapcatParamPaths(params, rules);
            if (badPath !== undefined)
                throw new Error(badPath);
            if (memberTier && action === 'delete_msg') {
                const messageId = params.message_id;
                if (messageId === undefined || messageId === null || messageId === '')
                    throw new Error('成员档撤回需要 message_id');
                let sender = '';
                try {
                    const info = await deps.connection.callApi('get_msg', { message_id: messageId });
                    sender = String(info?.sender?.user_id ?? info?.user_id ?? '');
                }
                catch {
                    throw new Error('成员档只能撤回机器人自己发的消息（查询原消息失败）');
                }
                const selfId = String(deps.connection.selfId ?? '');
                if (selfId === '' || sender !== selfId)
                    throw new Error('成员档只能撤回机器人自己发的消息');
            }
            return await deps.connection.callApi(action, params);
        },
    }));
    const pokeOn = () => deps.config.pokeEnabled !== false;
    register(defineTool({
        name: 'qq_inject',
        description: '向另一个会话注入一条本地消息（不走 QQ）。传 list:true 只列其他活跃会话、不发消息；收到别人的注入消息要回对方时也用这个，普通回复会发到当前 QQ 会话。',
        parameters: {
            text: { type: 'string', description: '消息正文（发送时必填；list:true 时可省略）' },
            nickname: { type: 'string', description: '发送者昵称（发送时必填，自己填）' },
            list: { type: 'boolean', description: '可选：true 时只列出其他活跃会话，不发送' },
            to: { type: 'string', description: '可选：目标 chat（private:... / group:...）或 session id；省略=另一个活跃会话' },
        },
        output: {
            schema: { type: 'json' },
            render: (_args, value) => {
                const result = value;
                if (result?.mode === 'list') {
                    const sessions = Array.isArray(result.sessions) ? result.sessions : [];
                    if (sessions.length === 0)
                        return [{ type: 'text', text: '没有其他活跃会话' }];
                    return [{ type: 'text', text: '其他活跃会话：\n' + sessions.map(item => '- ' + item.chatId + '（' + item.sessionId + (item.lastNickname !== undefined && item.lastNickname !== '' ? '，最近说话：' + item.lastNickname : '') + '）').join('\n') }];
                }
                return [{ type: 'text', text: '已注入到 ' + String(result?.target ?? '') }];
            },
        },
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const a = args;
            const sessionId = sessionIdOf(exec);
            const own = sessionId === undefined ? undefined : deps.registry.chatForSession(sessionId);
            const chats = [...deps.registry.chats.keys()];
            if (a.list === true) {
                const sessions = chats.filter(chatId => chatId !== own).map(chatId => {
                    const session = deps.registry.chats.get(chatId);
                    return { chatId, sessionId: session.sessionId, lastNickname: session.lastNickname };
                });
                return { mode: 'list', sessions };
            }
            if (deps.injectAgent === undefined)
                throw new Error('qq_inject: 注入通道不可用');
            const text = typeof a.text === 'string' ? a.text : '';
            if (text.trim() === '')
                throw new Error('qq_inject: text 不能为空');
            const nickname = typeof a.nickname === 'string' ? a.nickname.trim() : '';
            if (nickname === '')
                throw new Error('qq_inject: nickname 必填');
            const toArg = typeof a.to === 'string' ? a.to.trim() : '';
            let target;
            if (toArg !== '') {
                if (deps.registry.chats.has(toArg))
                    target = toArg;
                else {
                    for (const [chatId, session] of deps.registry.chats)
                        if (session.sessionId === toArg) {
                            target = chatId;
                            break;
                        }
                }
                if (target === undefined)
                    throw new Error('qq_inject: 目标会话不存在：' + toArg);
            }
            else {
                const peers = chats.filter(chatId => chatId !== own);
                if (peers.length === 1)
                    target = peers[0];
                else if (peers.length === 0)
                    throw new Error('qq_inject: 没有其他活跃会话');
                else
                    throw new Error('qq_inject: 有多个其他会话，请用 to 指定：' + peers.map(chatId => chatId + '（' + String(deps.registry.chats.get(chatId)?.sessionId ?? '') + '）').join('、'));
            }
            const ownChat = own ?? target;
            const parsedOwn = parseTarget(ownChat);
            const primaryAdmin = (deps.registry.policy.config.adminUsers ?? []).map(String).find(value => value !== '');
            const adminPrivate = parsedOwn?.kind === 'private' && primaryAdmin !== undefined && parsedOwn.id === primaryAdmin;
            const userId = await chatSenderId(deps.config.stateDir ?? '', ownChat, adminPrivate);
            const now = deps.now?.() ?? Date.now();
            const event = {
                type: 'message', target: target, userId, selfId: deps.connection.selfId,
                messageId: 'agent-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 8),
                time: Math.floor(now / 1000), nickname, segments: [{ type: 'text', data: { text } }],
            };
            await deps.injectAgent(event);
            return { ok: true, target, userId, nickname };
        },
    }));
    register(defineTool({
        name: 'qq_poke',
        description: '戳一戳某人（拍一拍）。当前：' + (pokeOn() ? '开' : '关') + '。',
        parameters: {
            user_id: { type: 'string', required: true, description: '被戳的人的 QQ 号' },
            group_id: { type: 'string', description: '群号；群聊里必填，私聊省略' },
        },
        output: {
            schema: { type: 'json' },
            render: (_args, value) => {
                const v = value;
                return [{ type: 'text', text: v?.ok === false ? '没戳成：' + v.reason : '戳了' }];
            },
        },
        isConcurrencySafe: () => true,
        execute: (async (args, exec) => {
            if (!pokeOn())
                return { ok: false, reason: '戳一戳已关闭（pokeEnabled=false），先在设置里打开' };
            const raw = (args ?? {});
            const userId = String(raw.user_id ?? '').trim();
            let groupId = String(raw.group_id ?? '').trim();
            if (!/^\d+$/.test(userId))
                return { ok: false, reason: 'user_id 得是 QQ 号' };
            if (groupId !== '' && !/^\d+$/.test(groupId))
                return { ok: false, reason: 'group_id 得是群号' };
            if (!deps.registry.toolAccessForSession(sessionIdOf(exec)).allTools) {
                const own = sessionIdOf(exec) === undefined ? undefined : deps.registry.chatForSession(sessionIdOf(exec));
                const target = own === undefined ? undefined : parseTarget(own);
                if (target?.kind === 'group') {
                    if (groupId !== '' && groupId !== target.id)
                        return { ok: false, reason: '成员档只能戳当前群里的成员' };
                    groupId = target.id;
                }
                else if (target?.kind === 'private') {
                    if (groupId !== '')
                        return { ok: false, reason: '私聊里不能带群号戳人' };
                    if (userId !== target.id)
                        return { ok: false, reason: '成员档在私聊里只能戳当前对话的人' };
                }
            }
            const params = groupId !== '' ? { user_id: userId, group_id: groupId } : { user_id: userId };
            try {
                await deps.connection.callApi('send_poke', params);
                return groupId !== '' ? { ok: true, userId, groupId } : { ok: true, userId };
            }
            catch (error) {
                return { ok: false, reason: describeError(error) };
            }
        }),
    }));
    register(defineTool({
        name: 'qq_history_search',
        description: '搜索或列出当前会话最近 7 天的聊天记录（插件自己存的，含群里没 @ 的消息和已经 /new 掉的旧会话）。不给任何条件时列出最近的消息；关键词空格分隔多个词时全部命中才返回，不区分大小写；时间按本机时区，含起止点；可按发送者筛。',
        parameters: {
            keyword: { type: 'string', description: '关键词（也会匹配昵称和 QQ）；空格分隔多个词，全部命中；可省略，省略就是按其他条件列最近' },
            from: { type: 'string', description: '起始时间（YYYY-MM-DD 或 YYYY-MM-DD HH:MM[:SS]，含起点）' },
            to: { type: 'string', description: '结束时间（YYYY-MM-DD 或 YYYY-MM-DD HH:MM[:SS]，含终点；只写日期表示到当天结束）' },
            sender: { type: 'string', description: '发送者筛选：QQ 精确匹配，或昵称包含；省略不筛' },
            chat_id: { type: 'string', description: '目标会话，格式 private:<QQ号> 或 group:<群号>；省略=当前会话；成员只能搜当前会话' },
            limit: { type: 'number', description: '返回条数（1–50，默认 20）' },
            offset: { type: 'number', description: '跳过最新几条匹配（默认 0）' },
        },
        output: {
            schema: { type: 'object', additionalProperties: true },
            render: (_args, value) => {
                const result = value;
                const items = Array.isArray(result.items) ? result.items : [];
                if (items.length === 0)
                    return [{ type: 'text', text: '没有找到匹配的聊天记录' }];
                const group = parseTarget(String(result.chatId ?? ''))?.kind === 'group';
                const lines = items.map(item => {
                    const clock = String(item.time ?? '');
                    const text = String(item.text ?? '').replace(/\r/g, '');
                    if (!group)
                        return '[' + clock + '] ' + text;
                    if (item.role === 'assistant')
                        return '[' + clock + '] ' + String(item.nickname ?? '') + '：' + text;
                    return '[' + clock + '] ' + String(item.nickname ?? '') + '(' + String(item.user_id ?? '') + ')：' + text;
                });
                if (result.more === true)
                    lines.push('（还有更早的匹配，可加 offset 继续翻）');
                return [{ type: 'text', text: lines.join('\n') }];
            },
        },
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const a = args;
            if (a.keyword !== undefined && a.keyword !== null && typeof a.keyword !== 'string')
                throw new Error('qq_history_search: keyword 需为字符串');
            if (a.sender !== undefined && a.sender !== null && typeof a.sender !== 'string')
                throw new Error('qq_history_search: sender 需为字符串');
            const keyword = typeof a.keyword === 'string' ? a.keyword.trim() : '';
            const sender = typeof a.sender === 'string' ? a.sender.trim() : '';
            if (a.limit !== undefined && (typeof a.limit !== 'number' || !Number.isInteger(a.limit) || a.limit < 1 || a.limit > 50))
                throw new Error('qq_history_search: limit 需为整数 1–50');
            if (a.offset !== undefined && (typeof a.offset !== 'number' || !Number.isInteger(a.offset) || a.offset < 0))
                throw new Error('qq_history_search: offset 需为非负整数');
            const from = parseHistoryBound(a.from, false, 'from');
            const to = parseHistoryBound(a.to, true, 'to');
            if (from !== undefined && to !== undefined && from > to)
                throw new Error('qq_history_search: from 不能晚于 to');
            if (deps.history === undefined)
                throw new Error('qq_history_search: 聊天记录未启用');
            const chatId = resolveChat(deps, exec, a.chat_id);
            const result = await deps.history.search(chatId, {
                keyword, sender, limit: a.limit ?? 20, offset: a.offset ?? 0,
                ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}),
            });
            return {
                chatId,
                items: result.items.map(item => ({
                    time: formatClock(Math.floor(item.ts / 1000)), role: item.role, nickname: item.name,
                    user_id: item.userId ?? null, text: item.text,
                })),
                more: result.more,
            };
        },
    }));
    register(defineTool({
        name: 'qq_group_history',
        description: '拉取群聊最近消息历史（供总结群内上下文、查看用户之前的发言）。仅群聊可用。',
        parameters: {
            chat_id: { type: 'string', description: '目标群会话 group:<群号>；省略时默认当前会话（须为群聊）' },
            count: { type: 'number', description: '拉取条数（≤50，默认 20）' },
            message_seq: { type: 'number', description: '翻页锚点：从这条消息 id 往前取（可选；作为 message_id 参数发给协议端）' },
        },
        output: {
            schema: { type: 'array', items: { type: 'object', additionalProperties: true } },
            render: (_args, value) => {
                const list = Array.isArray(value) ? value : [];
                if (list.length === 0)
                    return [{ type: 'text', text: '没有历史消息' }];
                const lines = list.map((item) => {
                    const row = item;
                    const sec = Number(row.time);
                    const d = Number.isFinite(sec) && sec > 0 ? new Date(sec * 1000) : null;
                    const hh = d !== null ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '--:--';
                    return hh + ' ' + displayNameOf(row) + '(' + String(row.user_id ?? '') + ')：' + String(row.text ?? '').replace(/\r/g, '');
                });
                return [{ type: 'text', text: lines.join('\n') }];
            },
        },
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const a = args;
            const chatId = resolveChat(deps, exec, a.chat_id);
            const target = parseTarget(chatId);
            if (target?.kind !== 'group')
                throw new Error('qq_group_history: 仅支持群聊');
            const count = Math.min(Math.max(typeof a.count === 'number' ? Math.floor(a.count) : 20, 1), 50);
            const params = { group_id: Number(target.id), count };
            if (typeof a.message_seq === 'number')
                params.message_id = a.message_seq;
            const data = await deps.connection.callApi('get_group_msg_history', params);
            const messages = Array.isArray(data?.messages) ? data.messages : [];
            return messages.map((item) => {
                const snapshot = normalizeMessageSnapshot(item);
                return {
                    message_id: snapshot !== undefined && snapshot.messageId !== '' ? snapshot.messageId : null,
                    time: snapshot !== undefined && snapshot.time > 0 ? String(snapshot.time) : null,
                    user_id: snapshot !== undefined && snapshot.userId !== '' ? snapshot.userId : null,
                    nickname: snapshot !== undefined && snapshot.nickname !== '' ? snapshot.nickname : String(snapshot?.userId ?? ''),
                    text: parseInbound(snapshot?.segments).text,
                };
            });
        },
    }));
    register(defineTool({
        name: 'qq_silent',
        description: '临时免打扰（不想说话）：当前会话在 N 分钟内不处理普通消息；期间发来的消息会攒成留言，到期自动按原时间补投给你；斜杠命令不受影响。分钟数必须填，传 0 = 提前解除。',
        parameters: {
            minutes: { type: 'number', description: '静音分钟数（1–1440）；0 = 解除；必填' },
        },
        output: {
            schema: { type: 'object', additionalProperties: true },
            render: (_args, value) => {
                const v = value;
                if (v?.ok !== true)
                    return [{ type: 'text', text: '没设成：' + String(v?.reason ?? '未知错误') }];
                if (v.lifted === true)
                    return [{ type: 'text', text: v.wasOn === true ? '已解除静音' : '本来就没在静音' }];
                return [{ type: 'text', text: '已静音 ' + String(v.minutes ?? '') + ' 分钟（至 ' + String(v.until ?? '') + '）' }];
            },
        },
        execute: async (args, exec) => {
            const a = args;
            try {
                const chatId = resolveChat(deps, exec, undefined);
                const settings = deps.registry.getSettings(chatId);
                const now = Date.now();
                if (a.minutes === 0 || a.minutes === '0') {
                    const wasOn = (settings.silentUntil ?? 0) > now;
                    delete settings.silentUntil;
                    deps.registry.saveMappingDebounced();
                    deps.log('info', 'qq_silent lifted ' + chatId);
                    return { ok: true, lifted: true, wasOn };
                }
                if (a.minutes === undefined || a.minutes === null || a.minutes === '')
                    return { ok: false, reason: '要写分钟数（1–' + SILENT_MAX_MINUTES + '；0 = 解除）' };
                const minutes = Number(a.minutes);
                if (!Number.isInteger(minutes) || minutes < 1 || minutes > SILENT_MAX_MINUTES)
                    return { ok: false, reason: '分钟数无效（有效范围 1–' + SILENT_MAX_MINUTES + '）' };
                const until = now + minutes * 60_000;
                settings.silentUntil = until;
                deps.registry.saveMappingDebounced();
                deps.log('info', 'qq_silent ' + minutes + 'm for ' + chatId);
                return { ok: true, minutes, until: new Date(until).toLocaleString('zh-CN', { hour12: false }) };
            }
            catch (error) {
                return { ok: false, reason: describeError(error) };
            }
        },
    }));
    return () => {
        for (const dispose of disposers.splice(0)) {
            try {
                dispose();
            }
            catch {
                // 已释放/重复释放不影响摘除
            }
        }
    };
}
