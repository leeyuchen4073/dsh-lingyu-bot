/**
 * 媒体取回与落盘：url / base64:// / file:// / hash 回调、SSRF / 大小上限、TTL 清理、路径边界。
 * 不读配置、不调 OneBot：hash 由调用方以 resolveHash 注入；放行哪些目录由 actions 决定，这里只按传入 roots 校验。
 */
import { copyFile, mkdir, open, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { shrinkImage } from './image-shrink.js';
export const MEDIA_SUBDIRS = ['pictures', 'voices', 'videos', 'files'];
const DOWNLOAD_TIMEOUT_MS = 30_000;
const MAX_REDIRECTS = 3;
const consoleLog = (level, message) => {
    const line = '[bot] ' + message;
    if (level === 'warn')
        console.warn(line);
    else if (level === 'error')
        console.error(line);
    else
        console.log(line);
};
function describeError(error) {
    return error instanceof Error ? error.message || error.name : String(error);
}
// BlockList 会把 IPv4 规则应用到 ::ffff: 映射地址，IPv4 私有网段/白名单不必再手写 IPv6 映射分支。
const PRIVATE_NETWORKS = new BlockList();
for (const [network, prefix] of [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
    ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['240.0.0.0', 4],
])
    PRIVATE_NETWORKS.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of [['::', 128], ['::1', 128], ['64:ff9b::', 32], ['fc00::', 7], ['fe80::', 10]]) {
    PRIVATE_NETWORKS.addSubnet(network, prefix, 'ipv6');
}
function addressFamily(address) {
    const family = isIP(address);
    return family === 4 ? 'ipv4' : family === 6 ? 'ipv6' : undefined;
}
function isPrivateAddress(address) {
    const family = addressFamily(address);
    return family !== undefined && PRIVATE_NETWORKS.check(address, family);
}
function inAllowList(list, address) {
    const family = addressFamily(address);
    return family !== undefined && list.check(address, family);
}
function parseAllowList(entries) {
    const list = new BlockList();
    for (const entry of entries) {
        const [address, prefixText, ...rest] = entry.split('/');
        const family = address === undefined ? undefined : addressFamily(address);
        // /^\d+$/：Number('') === 0、Number('+8') === 8，否则空/带符号前缀会被当成 0/8 前缀放行一切。
        if (family === undefined || prefixText === undefined || rest.length > 0 || !/^\d+$/.test(prefixText) || Number(prefixText) > (family === 'ipv6' ? 128 : 32)) {
            throw new Error('invalid allowCidrs entry: ' + entry);
        }
        list.addSubnet(address, Number(prefixText), family);
    }
    return list;
}
/** 把 inbound 里的 file:// 引用写成单行有界日志：ref 来自对方载荷，不能原样透传控制字符。 */
function quotedRef(source) {
    return JSON.stringify('file://' + source.slice(0, 512))
        .replace(/[\u007f-\u009f\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}
/** 扩展名白名单：只认点 + 字母数字，含点最长 6 字符；路径分隔符等一律拒绝。 */
function cleanExt(ext) {
    const lower = ext.toLowerCase();
    return lower.length <= 6 && /^\.[a-z0-9]+$/.test(lower) ? lower : undefined;
}
const KIND_EXT = { image: '.jpg', voice: '.mp3', video: '.mp4', file: '.bin' };
export function extForKind(kind) {
    return KIND_EXT[kind] ?? '.bin';
}
export function mediaSubdirForExt(ext) {
    const value = cleanExt(ext) ?? '.bin';
    if (/\.(jpe?g|png|gif|webp|bmp|heic|avif)$/.test(value))
        return 'pictures';
    if (/\.(mp4|webm|mov|mkv|avi)$/.test(value))
        return 'videos';
    if (/\.(silk|amr|mp3|wav|ogg|m4a|aac|flac|opus)$/.test(value))
        return 'voices';
    return 'files';
}
export function extForUrl(url, kind) {
    try {
        const pathname = new URL(url).pathname;
        const dot = pathname.lastIndexOf('.');
        const ext = dot >= 0 ? cleanExt(pathname.slice(dot)) : undefined;
        if (ext !== undefined)
            return ext;
    }
    catch {
        // 非法 URL：按 kind 的默认扩展名落盘
    }
    return extForKind(kind);
}
/** 入站文件名只取尾部白名单扩展名；原文件名绝不参与落盘路径。 */
export function extForInboundName(name) {
    const dot = name.lastIndexOf('.');
    return (dot >= 0 ? cleanExt(name.slice(dot)) : undefined) ?? '.bin';
}
export function sniffImageExt(head) {
    if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)
        return '.jpg';
    if (head.length >= 8 && head.readUInt32BE(0) === 0x89504e47 && head.readUInt32BE(4) === 0x0d0a1a0a)
        return '.png';
    if (head.length >= 6 && /^GIF8[79]a$/.test(head.toString('latin1', 0, 6)))
        return '.gif';
    if (head.length >= 12 && head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP')
        return '.webp';
    return undefined;
}
/** 下载的图片按魔数改名：QQ 下载 URL 常不带扩展名，全按 .jpg 落盘会让宿主的 read_image 拒读。 */
export async function matchImageExt(path, log = consoleLog) {
    try {
        const head = Buffer.alloc(12);
        const handle = await open(path, 'r');
        let read = 0;
        try {
            read = (await handle.read(head, 0, head.length, 0)).bytesRead;
        }
        finally {
            await handle.close();
        }
        const ext = sniffImageExt(head.subarray(0, read));
        const current = extname(path).toLowerCase();
        if (ext === undefined || current === ext || (ext === '.jpg' && current === '.jpeg'))
            return path;
        const renamed = path.slice(0, path.length - current.length) + ext;
        await rename(path, renamed);
        return renamed;
    }
    catch (error) {
        log('warn', 'image type check failed, keeping name: ' + describeError(error));
        return path;
    }
}
/** 按 realpath 判断 target 是否落在 roots 内（分隔符边界，root /foo 不包含 /foobar）；缺失或越界返回 null。 */
export async function resolveContainedPath(allowedRoots, target) {
    let resolved;
    try {
        resolved = await realpath(target);
    }
    catch {
        return null;
    }
    for (const root of allowedRoots) {
        let rootReal;
        try {
            rootReal = await realpath(root);
        }
        catch {
            continue;
        }
        const prefix = rootReal.endsWith(sep) ? rootReal : rootReal + sep;
        if (resolved === rootReal || resolved.startsWith(prefix))
            return resolved;
    }
    return null;
}
/** 读本地文件为 base64://，受 maxBytes 与 allowedRoots 双重约束。 */
export async function fileToBase64(path, options) {
    const real = await resolveContainedPath(options.allowedRoots, path);
    if (real === null)
        throw new Error('path not allowed or does not exist: ' + path);
    const info = await stat(real);
    if (info.size > options.maxBytes) {
        throw new Error('file too large: ' + info.size + ' bytes (limit ' + options.maxBytes + ')');
    }
    return 'base64://' + (await readFile(real)).toString('base64');
}
export function isUrl(value) {
    return /^https?:\/\//.test(value);
}
function isHttpUrl(rawUrl) {
    try {
        const { protocol } = new URL(rawUrl);
        return protocol === 'http:' || protocol === 'https:';
    }
    catch {
        return false;
    }
}
function isRedirectStatus(status) {
    return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}
async function assertDownloadableUrl(rawUrl, allowPrivate, allowCidrs) {
    let parsed;
    try {
        parsed = new URL(rawUrl);
    }
    catch {
        throw new Error('download refused: invalid URL: ' + rawUrl);
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('download refused: protocol not allowed (' + parsed.protocol + '): ' + rawUrl);
    }
    if (allowPrivate)
        return;
    const host = parsed.hostname.replace(/^\[|\]$/g, '');
    if (isPrivateAddress(host) && !inAllowList(allowCidrs, host)) {
        throw new Error('download refused: private/loopback address not allowed: ' + rawUrl);
    }
    // IP 字面量已按归一化地址判过；不再 lookup，免去无意义的 DNS 依赖（URL 解析已把十六进制/十进制写法归一）。
    if (addressFamily(host) !== undefined)
        return;
    let addresses;
    try {
        addresses = await lookup(host, { all: true });
    }
    catch (cause) {
        throw new Error('download refused: DNS lookup failed for ' + host + ': ' + describeError(cause));
    }
    if (addresses.some(entry => isPrivateAddress(entry.address) && !inAllowList(allowCidrs, entry.address))) {
        throw new Error('download refused: ' + host + ' resolves to a private/loopback address: ' + rawUrl);
    }
}
export class MediaStore {
    dir;
    ttlMs;
    imageMaxSize;
    maxBytes;
    allowPrivateHosts;
    fileRefRoots;
    allowCidrs;
    log;
    constructor(options) {
        this.dir = options.dir;
        const ttl = options.ttlHours;
        this.ttlMs = (typeof ttl === 'number' && ttl > 0 ? ttl : 6) * 3600_000;
        this.imageMaxSize = options.imageMaxSize ?? 0;
        this.maxBytes = options.maxBytes ?? 0;
        this.allowPrivateHosts = options.allowPrivateHosts ?? false;
        this.fileRefRoots = (options.fileRefRoots ?? []).map(root => resolve(root));
        this.allowCidrs = parseAllowList(options.allowCidrs ?? []);
        this.log = options.log ?? consoleLog;
    }
    /** 设置热应用：原地换选项（dir/过期/图片压缩上限/下载限制白名单）。 */
    applyConfig(options) {
        this.dir = options.dir;
        const ttl = options.ttlHours;
        this.ttlMs = (typeof ttl === 'number' && ttl > 0 ? ttl : 6) * 3600_000;
        this.imageMaxSize = options.imageMaxSize ?? 0;
        this.maxBytes = options.maxBytes ?? 0;
        this.allowPrivateHosts = options.allowPrivateHosts ?? false;
        this.fileRefRoots = (options.fileRefRoots ?? []).map(root => resolve(root));
        this.allowCidrs = parseAllowList(options.allowCidrs ?? []);
    }
    async ensure() {
        await mkdir(this.dir, { recursive: true });
    }
    /** 新落盘路径：media_<时间戳>_<uuid8><白名单扩展名>，按类型放子目录；扩展名先过白名单，路径不接收外部文件名。 */
    async freshPath(ext) {
        const safeExt = cleanExt(ext) ?? '.bin';
        const path = join(this.dir, mediaSubdirForExt(safeExt), 'media_' + Date.now() + '_' + randomUUID().slice(0, 8) + safeExt);
        await mkdir(dirname(path), { recursive: true });
        return path;
    }
    /** 只清 media_* 与 stt_*（状态文件如 chat-sessions.json 同目录，不能碰）；stt_* 是 asr 工作目录的命名约定。 */
    async cleanupExpired() {
        const cutoff = Date.now() - this.ttlMs;
        for (const dir of [this.dir, ...MEDIA_SUBDIRS.map(sub => join(this.dir, sub))]) {
            let names;
            try {
                names = await readdir(dir);
            }
            catch {
                continue;
            }
            for (const name of names) {
                if (!name.startsWith('media_') && !name.startsWith('stt_'))
                    continue;
                const path = join(dir, name);
                try {
                    const info = await stat(path);
                    if (info.mtimeMs < cutoff)
                        await rm(path, { recursive: info.isDirectory(), force: true });
                }
                catch {
                    // 扫描期间被删除/仍被占用：留给下轮清理
                }
            }
        }
    }
    async resolve(ref, resolveHash) {
        const result = await this.resolveInner(ref, resolveHash);
        if (result === undefined || result.kind !== 'image')
            return result;
        result.path = await matchImageExt(result.path, this.log);
        if (this.imageMaxSize > 0) {
            try {
                const shrunk = await shrinkImage(result.path, this.imageMaxSize);
                if (shrunk !== undefined)
                    result.path = shrunk;
            }
            catch (error) {
                this.log('warn', 'image shrink failed, keeping original: ' + describeError(error));
            }
        }
        return result;
    }
    async resolveInner(ref, resolveHash) {
        const kind = ref.kind;
        await this.ensure();
        try {
            const file = ref.file ?? '';
            // NapCat 在取不到下载地址时会把本地路径塞进 voice 段的 url；非 http(s) 且带 file 时让 hash 解析接手。
            if (ref.url !== undefined && ref.url !== '' && (isHttpUrl(ref.url) || file === '')) {
                return { kind, path: await this.downloadUrl(ref.url, extForUrl(ref.url, kind), this.maxBytes) };
            }
            if (file.startsWith('base64://') || file.startsWith('file://'))
                return await this.resolveValue(kind, file);
            if (file === '')
                return undefined;
            const resolved = await resolveHash(kind, file);
            if (resolved === undefined)
                return undefined;
            if (resolved.url !== undefined && resolved.url !== '') {
                return { kind, path: await this.downloadUrl(resolved.url, extForUrl(resolved.url, kind), this.maxBytes) };
            }
            if (resolved.file !== undefined && resolved.file !== '')
                return await this.resolveValue(kind, resolved.file);
            return undefined;
        }
        catch (error) {
            this.log('warn', 'media resolve failed: ' + describeError(error));
            return undefined;
        }
    }
    async resolveValue(kind, value) {
        if (value.startsWith('base64://'))
            return await this.writeBase64(kind, value.slice('base64://'.length));
        if (value.startsWith('file://')) {
            const path = await this.copyFileRef(kind, value.slice('file://'.length));
            return path === undefined ? undefined : { kind, path };
        }
        return undefined;
    }
    exceedsCap(bytes) {
        return this.maxBytes > 0 && bytes > this.maxBytes;
    }
    refuseCap(what) {
        this.log('warn', 'media resolve refused: ' + what + ' (limit ' + this.maxBytes + ')');
    }
    async writeBase64(kind, encoded) {
        // 先按长度估算再解码：超限载荷不分配解码缓冲，也不建目录。
        const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
        const estimate = Math.floor((encoded.length * 3) / 4) - padding;
        if (this.exceedsCap(estimate)) {
            this.refuseCap('base64 payload is about ' + estimate + ' bytes');
            return undefined;
        }
        const data = Buffer.from(encoded, 'base64');
        if (this.exceedsCap(data.length)) {
            this.refuseCap('base64 payload is ' + data.length + ' bytes');
            return undefined;
        }
        const path = await this.freshPath(extForKind(kind));
        await writeFile(path, data);
        return { kind, path };
    }
    async copyFileRef(kind, source) {
        const shown = quotedRef(source);
        if (this.fileRefRoots.length === 0) {
            this.log('warn', 'media resolve refused: ' + shown + ' (fileRefRoots is empty, which refuses every file:// ref; only if your OneBot implementation really serves media from this path, add that directory to fileRefRoots)');
            return undefined;
        }
        try {
            const real = await resolveContainedPath(this.fileRefRoots, source);
            if (real === null) {
                this.log('warn', 'media resolve refused: ' + shown + ' is missing or outside fileRefRoots');
                return undefined;
            }
            const info = await stat(real);
            if (this.exceedsCap(info.size)) {
                this.refuseCap(shown + ' is ' + info.size + ' bytes');
                return undefined;
            }
            const path = await this.freshPath(extForKind(kind));
            await copyFile(real, path);
            return path;
        }
        catch {
            return undefined;
        }
    }
    /**
     * 下载到临时目录：仅 http/https；私网/环回默认拒绝（allowPrivateHosts 或 allowCidrs 例外）；
     * 重定向逐跳复检（最多 3 跳）；整次下载共用 30s 时限；边读边按 maxBytes 截断（<=0/undefined 不限）。
     */
    async downloadUrl(url, ext, maxBytes) {
        await this.ensure();
        const cap = maxBytes !== undefined && maxBytes > 0 ? maxBytes : undefined;
        const deadline = Date.now() + DOWNLOAD_TIMEOUT_MS;
        let current = url;
        for (let hops = 0;; hops += 1) {
            await assertDownloadableUrl(current, this.allowPrivateHosts, this.allowCidrs);
            const response = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(Math.max(0, deadline - Date.now())) });
            if (isRedirectStatus(response.status)) {
                const location = response.headers.get('location');
                void response.body?.cancel().catch(() => undefined);
                if (location === null)
                    throw new Error('redirect without location header: ' + current);
                if (hops >= MAX_REDIRECTS)
                    throw new Error('too many redirects (> ' + MAX_REDIRECTS + '): ' + url);
                current = new URL(location, current).toString();
                continue;
            }
            if (!response.ok || response.body === null)
                throw new Error('download failed: HTTP ' + response.status + ' for ' + url);
            const chunks = [];
            let total = 0;
            const reader = response.body.getReader();
            for (;;) {
                const { done, value } = await reader.read();
                if (done)
                    break;
                if (value === undefined)
                    continue;
                total += value.byteLength;
                if (cap !== undefined && total > cap) {
                    reader.cancel().catch(() => undefined);
                    throw new Error('download exceeds ' + cap + ' bytes: ' + url);
                }
                chunks.push(value);
            }
            const path = await this.freshPath(ext);
            await writeFile(path, Buffer.concat(chunks));
            return path;
        }
    }
}
