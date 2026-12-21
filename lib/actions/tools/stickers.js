import { mkdir, open, readdir, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, resolve, sep } from 'node:path';
import { describeError } from '../../chat/index.js';
import { sniffImageExt, webpToPngBase64 } from '../../media/index.js';
import { CHAT_ID, fencedMediaFile, IMAGE_MAX, resolveChat, textOutput } from './shared.js';
const STICKER_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
async function imageHeaderOk(path) {
    let handle;
    try {
        handle = await open(path, 'r');
        const buf = Buffer.alloc(12);
        const { bytesRead } = await handle.read(buf, 0, 12, 0);
        return sniffImageExt(buf.subarray(0, bytesRead)) !== undefined;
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
    return textOutput({ type: 'json' }, (value) => {
        const v = value;
        if (v?.mode === 'send')
            return '已发送贴图：' + String(v.path ?? '');
        if (v?.mode === 'categories') {
            const lines = ['共 ' + String(v.total ?? 0) + ' 张图片：'];
            for (const cat of v.categories ?? [])
                lines.push('- ' + cat.name + '：' + cat.count + ' 张');
            return lines.join('\n');
        }
        const total = Number(v?.total ?? 0);
        if (total === 0)
            return '没有匹配的图片';
        const lines = ['匹配 ' + total + ' 张' + (v?.keyword != null ? '（关键词：' + v.keyword + '）' : '') + '：'];
        for (const item of v?.items ?? [])
            lines.push('- ' + item);
        if (Number(v?.remaining ?? 0) > 0)
            lines.push('…还有 ' + String(v?.remaining) + ' 张，用 offset 或更细的关键词继续');
        return lines.join('\n');
    });
}
export function registerStickerTools(register, deps, define) {
    const sendStickerFile = async (root, abs, rel, imageMax, exec, chatIdArg) => {
        const chatId = resolveChat(deps, exec, chatIdArg);
        const converted = /\.webp$/i.test(abs) ? await webpToPngBase64(abs, imageMax) : undefined;
        const file = converted ?? await fencedMediaFile(abs, imageMax, [root]);
        const messageId = await deps.outbound.sendSegments(chatId, [{ type: 'image', data: { file } }]);
        return { ok: true, mode: 'send', path: rel, messageId: messageId ?? null };
    };
    register(define({
        name: 'qq_sticker',
        description: '在素材目录（' + (String(deps.config.assetDir ?? '').trim() || '~/.dsh/lingyu-bot/stickers') + '）里找图或发图',
        parameters: {
            keyword: { type: 'string', description: '关键词，匹配分类和文件名' },
            path: { type: 'string', description: '要发的图片相对路径' },
            random: { type: 'boolean', description: '随机发一张；不能和 path 同时用' },
            limit: { type: 'number', description: '列表条数（≤50，默认 30）' },
            offset: { type: 'number', description: '列表偏移（默认 0）' },
            chat_id: CHAT_ID,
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
                return sendStickerFile(root, await stickerAbsPath(root, rel, imageMax), rel, imageMax, exec, a.chat_id);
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
                return sendStickerFile(root, pick.abs, pick.rel, imageMax, exec, a.chat_id);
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
}
