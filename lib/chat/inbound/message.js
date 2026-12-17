/**
 * 入站消息层：段 → 文本/媒体/表情（单表 QQ_FACES）/卡片、@ / 唤醒词（开头 startsWith）/引用核验、
 * tag/plain 信封（与 prompt/outbound 同一套格式）、消息短编号、媒体落盘与 STT、引用/合并转发展开（嵌套深 2 防环）。
 * 本模块不碰回合忙闲/命令执行；只被入站 pipeline 与 actions 的纯 helper 复用。
 */
import { writeFile } from 'node:fs/promises';
import { transcriptLabel } from '../../asr/index.js';
import { extForInboundName, gifFramesNote } from '../../media/index.js';
import { cqUnescape } from '../../onebot/cq.js';
import { normalizeForwardNodes, normalizeMessageSnapshot } from '../../onebot/normalize.js';
import { QQ_FACES } from '../../onebot/qq-faces.js';
export const VOICE_TURN_PREFIX = '[小爱语音]';
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
// ── 表情（391 条单表，未知 id 由上层兜底）与卡片
export function faceDisplay(id) { const key = String(id ?? ''); return QQ_FACES[key] ?? '[表情' + key + ']'; }
const CARD_TEXT_KEYS = ['tag', 'source', 'title', 'nickname', 'name', 'desc', 'contact', 'address', 'text', 'content'];
const CARD_LINK_KEYS = ['qqdocurl', 'jumpUrl', 'jumpurl', 'jump_url', 'doc_url', 'url'];
const CARD_LINK_RE = /^https?:\/\/[^\s<>"\[\]\p{Cc}\p{Cf}]+$/iu;
const cardStrings = (source, keys) => source === undefined ? [] : keys.map(key => source[key]).filter((value) => typeof value === 'string');
const capChars = (text, max) => { const chars = [...text]; return chars.length <= max ? text : chars.slice(0, max).join('').trimEnd(); };
const cardUnescape = (value) => cqUnescape(value.replace(/&(?:amp;)+/g, '&')).replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&apos;', "'");
const cardPlain = (value) => capChars(cardUnescape(value.replace(/\p{Cf}/gu, '')).replace(/\p{Cc}/gu, ' ')
    .replaceAll('<', '＜').replaceAll('>', '＞').replaceAll('[', '（').replaceAll(']', '）').replace(/\s+/g, ' ').trim(), 160);
/** 卡片文本一律转全角括号/尖括号，避免伪造信封或 [图片] 占位；只保留一条 http(s) 链接。 */
function cardText(fields, links) {
    const kept = [...new Set(fields)].filter(field => field !== '').slice(0, 5);
    const link = links.map(cardUnescape).find(url => url.length <= 200 && CARD_LINK_RE.test(url));
    const body = [capChars(kept.join(' · '), 360), link ?? ''].filter(part => part !== '').join(' ');
    return body === '' ? '[卡片]' : '[卡片:' + body + ']';
}
function cardFromJson(raw) {
    let card = raw;
    if (typeof card === 'string') {
        try {
            card = JSON.parse(card);
        }
        catch {
            return '[卡片]';
        }
    }
    if (!isRecord(card))
        return '[卡片]';
    const block = isRecord(card.meta) ? Object.values(card.meta).find(isRecord) : undefined;
    const inner = block !== undefined ? Object.values(block).find(isRecord) : undefined;
    const plain = (source, keys) => cardStrings(source, keys).map(cardPlain).filter(field => field !== '');
    const fields = [plain(block, CARD_TEXT_KEYS), plain(inner, CARD_TEXT_KEYS), plain(card, ['prompt']), plain(card, ['desc'])].find(list => list.length > 0) ?? [];
    return cardText(fields, [...cardStrings(block, CARD_LINK_KEYS), ...cardStrings(inner, CARD_LINK_KEYS)]);
}
function cardFromXml(raw) {
    if (typeof raw !== 'string')
        return '[卡片]';
    const attr = (name) => { const m = new RegExp('(?:\\s|^)' + name + '=(?:"([^"]*)"|\'([^\']*)\')').exec(raw); return m?.[1] ?? m?.[2]; };
    const tag = (name) => new RegExp('<' + name + '\\b[^<>]*>([^<]*)</' + name + '>').exec(raw)?.[1];
    return cardText([attr('brief'), tag('title'), tag('summary')].map(value => cardPlain(value ?? '')), [attr('url') ?? '']);
}
// ── 段解析
export function parseInbound(segments) {
    const parts = [];
    const media = [];
    let replyId;
    let forwardId;
    for (const seg of segments ?? []) {
        const data = seg.data ?? {};
        switch (seg.type) {
            case 'text':
                if (data.text !== '')
                    parts.push(data.text);
                break;
            case 'image': {
                const subType = data.sub_type ?? data['sub-type'];
                const ref = { kind: 'image', url: data.url || undefined, file: data.file || undefined, subType };
                if (String(subType) === '1') {
                    const label = data.file || data.url;
                    ref.stickerLabel = label ? '[表情包:' + label + ']' : '[表情包]';
                    parts.push(ref.stickerLabel);
                }
                else
                    parts.push('[图片]');
                media.push(ref);
                break;
            }
            case 'mface':
                if (data.url) {
                    const stickerLabel = '[表情包:' + data.url + ']';
                    media.push({ kind: 'image', url: data.url, file: data.file || undefined, stickerLabel });
                    parts.push(stickerLabel);
                }
                else
                    parts.push('[表情包]');
                break;
            case 'face':
                parts.push(faceDisplay(data.id ?? ''));
                break;
            case 'record':
                media.push({ kind: 'voice', url: data.url || undefined, file: data.file || undefined });
                parts.push('[语音]');
                break;
            case 'video':
                media.push({ kind: 'video', url: data.url || undefined, file: data.file || undefined });
                parts.push('[视频]');
                break;
            case 'file': {
                const name = data.name || data.file || '';
                media.push({ kind: 'file', url: data.url || undefined, file: data.file || undefined, fileId: data.file_id || undefined, name: name || undefined });
                parts.push(name ? '[文件:' + name + ']' : '[文件]');
                break;
            }
            case 'at':
                parts.push(data.qq === 'all' ? '@全体成员' : '@' + (data.qq ?? ''));
                break;
            case 'reply':
                if (data.id !== undefined) {
                    replyId = data.id;
                    parts.push('[引用]');
                }
                ;
                break;
            case 'forward':
                if (data.id !== undefined || data.resId !== undefined) {
                    forwardId = data.id ?? data.resId;
                    parts.push('[合并转发]');
                }
                ;
                break;
            case 'json':
                parts.push(cardFromJson(data.data));
                break;
            case 'xml':
                parts.push(cardFromXml(data.data));
                break;
            case 'poke':
                parts.push('[戳一戳]');
                break;
            case 'contact':
                parts.push(data.name ? '[联系人:' + data.name + ']' : '[联系人]');
                break;
            case 'location':
                parts.push('[位置]');
                break;
            case 'share':
                parts.push(data.title ? '[分享:' + data.title + ']' : '[分享]');
                break;
            default: parts.push('[' + seg.type + ']');
        }
    }
    return { text: parts.join('').trim(), media, ...(replyId !== undefined ? { replyId } : {}), ...(forwardId !== undefined ? { forwardId } : {}) };
}
// ── 昵称/时钟/信封
export function sanitizeNickname(nickname) {
    const printable = String(nickname ?? '').replace(/[\u0000-\u001f\u007f-\u009f<>&"']/g, '').replace(/\s+/g, ' ').trim();
    const chars = [...printable];
    return chars.length <= 32 ? printable : chars.slice(0, 32).join('');
}
/** 秒（Unix）→ 本地 YYYY-MM-DD HH:MM；无效时间退回现在。 */
export function formatClock(seconds) {
    const sec = Number(seconds);
    const date = Number.isFinite(sec) && sec > 0 ? new Date(sec * 1000) : new Date();
    return String(date.getFullYear()) + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0')
        + ' ' + String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
}
export function formatShortClock(seconds) { return formatClock(seconds).slice(11); }
export function displayNameOf(source, fallback = '未知') {
    let raw = '';
    if (source !== undefined && source !== null) {
        if (typeof source.card === 'string' && source.card !== '')
            raw = source.card;
        else if (typeof source.nickname === 'string' && source.nickname !== '')
            raw = source.nickname;
        else {
            const id = source.user_id ?? source.userId;
            if (id !== undefined && id !== null)
                raw = String(id);
        }
    }
    const cleaned = sanitizeNickname(raw).replace(/[\[\]【】]/g, '');
    return cleaned !== '' ? cleaned : fallback;
}
const plainNickname = (nickname) => { const name = sanitizeNickname(String(nickname ?? '').replace(/[（）]/g, '')); return name === '' ? '无昵称' : name; };
const plainMessageId = (messageId) => (messageId === undefined || messageId === '' ? '' : plainNickname(messageId).replace(/[\s：，]/g, ''));
export function buildDirectMessagePrefix(nickname, userId, seconds, messageId, voice = false) {
    const id = messageId === undefined || messageId === '' ? '' : messageId + ' ';
    return '[' + id + formatClock(seconds) + ' ' + sanitizeNickname(nickname) + (voice ? '（语音）' : ':' + userId) + '] ';
}
export function buildGroupMessagePrefix(nickname, userId, mentioned, role, restricted, seconds, messageId) {
    const tier = restricted ? '受限用户' : role === 'admin' ? '管理员' : '成员';
    const id = messageId === undefined || messageId === '' ? '' : messageId + ' ';
    return '[' + id + formatClock(seconds) + ' (' + tier + ') ' + sanitizeNickname(nickname) + ':' + userId + (mentioned ? ' @你' : '') + '] ';
}
export const RESTRICTED_PREFIX = '[受限用户] ';
export function buildPlainDirectHeader(nickname, userId, seconds, messageId, voice = false) {
    const id = plainMessageId(messageId);
    return (id === '' ? '' : '[' + id + '] ') + formatClock(seconds) + ' ' + plainNickname(nickname) + (voice ? '（语音）' : ':' + userId) + ' 私聊你：';
}
export function buildPlainPokeHeader(nickname, userId, seconds, messageId) {
    const id = plainMessageId(messageId);
    return (id === '' ? '' : '[' + id + '] ') + formatClock(seconds) + ' ' + plainNickname(nickname) + ':' + userId + ' 戳了戳你';
}
export function buildPlainGroupPokeHeader(nickname, userId, role, restricted, seconds, messageId) {
    const tier = restricted ? '受限用户' : role === 'admin' ? '管理员' : '成员';
    const id = plainMessageId(messageId);
    return (id === '' ? '' : '[' + id + '] ') + formatClock(seconds) + ' (' + tier + ') ' + plainNickname(nickname) + ':' + userId + ' 群聊@戳了戳你';
}
export function buildPlainGroupHeader(nickname, userId, mentioned, role, restricted, seconds, messageId) {
    const tier = restricted ? '受限用户' : role === 'admin' ? '管理员' : '成员';
    const id = plainMessageId(messageId);
    return (id === '' ? '' : '[' + id + '] ') + formatClock(seconds) + ' (' + tier + ') ' + plainNickname(nickname) + ':' + userId + ' ' + (mentioned ? '群聊@你：' : '群聊：');
}
export const PLAIN_INDENT = '\u3000\u3000';
export function indentPlainBody(content) {
    return content.split(/\r\n?|\n|[\u0085\u2028\u2029]/).map(line => PLAIN_INDENT + line).join('\n');
}
export function wrapPlainMessage(header, content) { return header + '\n' + indentPlainBody(content); }
const CLOCK_SRC = '\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}';
const SHORT_ID_SRC = '#[^\\s\\]]{1,40}';
const PLAIN_PRIVATE_RE = new RegExp('^(?:\\[(?:' + SHORT_ID_SRC + ')\\] )?' + CLOCK_SRC + ' [^\\n：]{1,40}(?::\\d{1,20})?(?:（语音）)? 私聊你：$');
const PLAIN_GROUP_RE = new RegExp('^(?:\\[(?:' + SHORT_ID_SRC + ')\\] )?' + CLOCK_SRC + ' \\((?:管理员|成员|受限用户)\\) [^\\n]{1,40}:\\d{1,20} (?:群聊@你|群聊)：$');
export function isPlainHeader(line) { return PLAIN_PRIVATE_RE.test(line) || PLAIN_GROUP_RE.test(line); }
export function parsePlainEnvelope(text) {
    const lines = String(text ?? '').split('\n');
    if (lines.length < 2 || !isPlainHeader(lines[0]))
        return null;
    const rest = lines.slice(1);
    if (!rest.every(line => line === '' || line.startsWith(PLAIN_INDENT)))
        return null;
    return { header: lines[0], body: rest.map(line => line.startsWith(PLAIN_INDENT) ? line.slice(PLAIN_INDENT.length) : line).join('\n') };
}
const ENVELOPE_TAG = /<\s*\/?\s*msg(?![a-z])/gi;
export function neutralizeEnvelopeTags(content) { return content.replace(ENVELOPE_TAG, match => match.replace('<', '<\u200b')); }
export function wrapUserMessage(content) { return '<msg>\n' + neutralizeEnvelopeTags(content) + '\n</msg>'; }
/** 生成最终信封文本（tag/plain 与 outbound/chat-tails 的识别格式一致）；正文数据总在边界内。 */
export function composeEnvelope(input) {
    const { promptStyle, kind, nickname, userId, mentioned, role, restricted, time, shortMid, voiceTurn, poke, quoted, content } = input;
    if (promptStyle === 'plain') {
        let header = poke
            ? (kind === 'group' ? buildPlainGroupPokeHeader(nickname, userId, role, restricted, time, shortMid) : buildPlainPokeHeader(nickname, userId, time, shortMid))
            : kind === 'group'
                ? buildPlainGroupHeader(nickname, userId, mentioned, role, restricted, time, shortMid)
                : buildPlainDirectHeader(nickname, userId, time, shortMid, voiceTurn);
        if (quoted && !poke)
            header = header.replace(/(私聊你|群聊@你|群聊)：$/, '引用对话$1：');
        return poke ? header : wrapPlainMessage(header, content);
    }
    const prefix = kind === 'group'
        ? buildGroupMessagePrefix(nickname, userId, mentioned, role, restricted, time, shortMid)
        : buildDirectMessagePrefix(nickname, userId, time, shortMid, voiceTurn);
    if (poke) {
        return kind === 'group'
            ? prefix.trimEnd().replace(/ @你\]$/, ']').replace(/\]$/, ' 群聊@戳了戳你]')
            : prefix.trimEnd().replace(/\]$/, ' 戳了戳你]');
    }
    return prefix.trimEnd() + '\n' + wrapUserMessage(content);
}
// ── @ / 唤醒 / 引用核验
const botOf = (selfId, botQQ) => (selfId !== '' ? selfId : botQQ);
/** 显式 @ 机器人（atAll 仅当配置开启）；私聊返回 false。 */
export function detectExplicitMention(segments, selfId, botQQ, atAll = false) {
    const bot = botOf(selfId, botQQ);
    if (bot === '')
        return false;
    return (segments ?? []).some(seg => seg.type === 'at' && (String(seg.data.qq ?? '') === bot || (atAll && seg.data.qq === 'all')));
}
/** 是否算叫到机器人：显式 @、引用（引用即叫 / reply 段自称 qq=bot）、@全体；引用作者核验由调用方做。 */
export function detectMention(segments, selfId, botQQ, options = {}) {
    if (detectExplicitMention(segments, selfId, botQQ, options.atAll === true))
        return true;
    const bot = botOf(selfId, botQQ);
    if (bot === '')
        return false;
    const list = segments ?? [];
    if (options.reply === true)
        return list.some(seg => seg.type === 'reply');
    return list.some(seg => seg.type === 'reply' && String(seg.data.qq ?? '') === bot);
}
/** 唤醒词只认消息开头（startsWith，大小写不敏感、两端去空白）；句中偶然出现不误唤醒。 */
export function detectWakeName(text, names) {
    const haystack = String(text ?? '').trim().toLowerCase();
    if (haystack === '')
        return false;
    return names.some(name => { const wake = String(name ?? '').trim().toLowerCase(); return wake !== '' && haystack.startsWith(wake); });
}
/** 去掉开头的 @机器人（按首段判断，不靠文本前缀切）；没有则原样返回。 */
export function stripLeadingBotMention(text, segments, selfId, botQQ) {
    const bot = botOf(selfId, botQQ);
    if (bot === '')
        return text;
    const first = (segments ?? [])[0];
    if (first?.type !== 'at' || String(first.data.qq ?? '') !== bot)
        return text;
    return text.slice(bot.length + 1).replace(/^\s+/, '');
}
/** 十进制消息 id 严格校验（负数/大整数保留，非法/溢出返回 undefined，不发 get_msg）。 */
export function numericReplyId(messageId) {
    const raw = String(messageId);
    if (raw.trim() !== raw || !/^-?\d+$/.test(raw))
        return undefined;
    const value = Number(raw);
    return Number.isSafeInteger(value) ? value : undefined;
}
// ── 媒体落盘 / STT / 引用 / 合并转发
function placeholderFor(ref) {
    switch (ref.kind) {
        case 'image': return ref.stickerLabel ?? '[图片]';
        case 'voice': return '[语音]';
        case 'video': return '[视频]';
        default: return ref.name !== undefined ? '[文件:' + ref.name + ']' : '[文件]';
    }
}
const traceOf = (ctx, event) => { try {
    ctx.trace?.(event);
}
catch { /* trace 失败不影响入站 */ } };
/** 把段文本里的媒体占位符替换成本地路径标注；语音等 STT 完成再返回（只派发一次）。 */
export async function buildBody(ctx, text, media, chatId) {
    if (media.length === 0)
        return text;
    let out = text;
    for (const ref of media) {
        const placeholder = placeholderFor(ref);
        const index = out.indexOf(placeholder);
        const annotation = await resolveMediaRef(ctx, ref, chatId);
        if (index >= 0 && annotation !== '')
            out = out.slice(0, index) + annotation + out.slice(index + placeholder.length);
        else if (index >= 0) {
            ctx.log('debug', '媒体解析失败，占位符保留原文: ' + placeholder);
            traceOf(ctx, { stage: 'media', ok: false, reason: 'media-resolve-failed' });
            if (ref.stickerLabel !== undefined)
                out = out.slice(0, index) + '[表情包]' + out.slice(index + placeholder.length);
        }
    }
    return out;
}
async function resolveMediaRef(ctx, ref, chatId) {
    if (ref.kind === 'file')
        return await resolveNasFile(ctx, ref, chatId);
    const resolved = await ctx.media.resolve({ kind: ref.kind, url: ref.url, file: ref.file }, async (kind, file) => {
        if (kind === 'image') {
            const got = await ctx.call('get_image', { file });
            return { url: got?.url, file: got?.file };
        }
        if (kind !== 'voice')
            return undefined;
        const got = await ctx.call('get_record', { file, out_format: 'mp3' });
        return got?.base64 !== undefined && got.base64 !== '' ? { file: 'base64://' + got.base64 } : { file: got?.file };
    });
    if (resolved === undefined)
        return '';
    if (resolved.kind === 'image') {
        if (ctx.settings !== undefined) {
            ctx.settings.lastImagePath = resolved.path;
            ctx.settings.pendingImageRef = undefined;
        }
        return (ref.stickerLabel !== undefined ? '[表情包:' : '[图片:') + resolved.path + ']' + await gifFramesNote(resolved.path, { enabled: ctx.gifFramesEnabled });
    }
    if (resolved.kind === 'voice') {
        if (ctx.transcriber.enabled) {
            try {
                const label = transcriptLabel(await ctx.transcriber.transcribe(resolved.path));
                if (label !== '')
                    return '[语音:' + resolved.path + ']' + label;
                ctx.log('debug', '语音转写结果为空: ' + resolved.path);
                traceOf(ctx, { stage: 'transcribe', ok: false, reason: 'stt-empty' });
            }
            catch (error) {
                ctx.log('warn', 'STT failed: ' + describeErr(error));
                traceOf(ctx, { stage: 'transcribe', ok: false, reason: 'stt-failed: ' + describeErr(error) });
            }
        }
        return '[语音:' + resolved.path + ']';
    }
    return resolved.kind === 'video' ? '[视频:' + resolved.path + ']' : '[文件:' + resolved.path + ']';
}
function describeErr(error) { return error instanceof Error ? (error.message !== '' ? error.message : error.name) : String(error); }
async function writeMediaFile(ctx, buffer, ext) {
    try {
        const localPath = await ctx.media.freshPath(ext);
        await writeFile(localPath, buffer);
        return localPath;
    }
    catch (error) {
        ctx.log('warn', 'media write failed: ' + describeErr(error));
        return '';
    }
}
/** QQ 文件双通道：群直链 / 私聊直链优先，再 get_file 的 base64/url；大小受 inboundFileMaxBytes 限制。 */
async function resolveNasFile(ctx, ref, chatId) {
    const name = ref.name !== undefined && ref.name !== '' ? ref.name : 'file';
    const ext = extForInboundName(name);
    const maxRaw = ctx.inboundFileMaxBytes;
    const maxBytes = maxRaw > 0 ? maxRaw : undefined;
    const fid = ref.fileId ?? ref.file ?? '';
    if (fid === '')
        return '';
    const fetchUrl = async (url, label) => {
        if (url === '')
            return '';
        try {
            const path = await ctx.media.downloadUrl(url, ext, maxBytes);
            if (path !== '') {
                ctx.log('info', label + ': ' + path);
                return '[文件:' + path + ']';
            }
        }
        catch (error) {
            ctx.log('warn', label + ' failed: ' + describeErr(error));
        }
        return '';
    };
    if (/^https?:\/\//.test(fid)) {
        const got = await fetchUrl(fid, 'qq file direct http url');
        if (got !== '')
            return got;
    }
    // 群文件 API 与私聊直链的入参形状不同；先试聊天类型对应的直链，再退回私聊/通用直链与 get_file。
    const groupMatch = /^group:(\d+)$/.exec(String(chatId));
    if (groupMatch !== null) {
        try {
            const group = await ctx.call('get_group_file_url', { group_id: Number(groupMatch[1]), file_id: fid });
            const got = await fetchUrl(group?.url ?? '', 'qq group file direct link');
            if (got !== '')
                return got;
        }
        catch (error) {
            ctx.log('debug', 'get_group_file_url failed: ' + describeErr(error));
        }
    }
    try {
        const direct = await ctx.call('get_private_file_url', { file_id: fid });
        const got = await fetchUrl(direct?.url ?? '', 'qq private file direct link');
        if (got !== '')
            return got;
    }
    catch (error) {
        ctx.log('debug', 'get_private_file_url failed: ' + describeErr(error));
    }
    try {
        const data = await ctx.call('get_file', { file: fid });
        const size = Number(data?.file_size ?? 0);
        if (maxRaw > 0 && size > maxRaw) {
            ctx.log('warn', 'qq file too large (' + size + 'B), skipping fetch');
            traceOf(ctx, { stage: 'media', ok: false, reason: 'nas-file-too-large' });
            return '';
        }
        if (data?.base64 !== undefined && data.base64 !== '') {
            const buffer = Buffer.from(data.base64, 'base64');
            if (maxRaw > 0 && buffer.length > maxRaw) {
                ctx.log('warn', 'qq file base64 too large (' + buffer.length + 'B), skipping write');
                traceOf(ctx, { stage: 'media', ok: false, reason: 'nas-file-too-large' });
                return '';
            }
            const localPath = await writeMediaFile(ctx, buffer, ext);
            if (localPath !== '') {
                ctx.log('info', 'qq file fetched via get_file base64: ' + localPath);
                return '[文件:' + localPath + ']';
            }
        }
        const got = await fetchUrl(data?.url !== undefined && /^https?:\/\//.test(data.url) ? data.url : '', 'qq file get_file url');
        if (got !== '')
            return got;
    }
    catch (error) {
        ctx.log('debug', 'get_file base64/url path failed: ' + describeErr(error));
    }
    ctx.log('warn', 'qq file fetch failed: no direct link / base64 / http url available for ' + fid);
    traceOf(ctx, { stage: 'media', ok: false, reason: 'nas-file-failed' });
    return '';
}
async function quoteImageNote(ctx, url, file) {
    if (url === undefined && file === undefined)
        return '';
    try {
        const resolved = await ctx.media.resolve({ kind: 'image', url, file }, async (_kind, refFile) => {
            const got = await ctx.call('get_image', { file: refFile });
            return { url: got?.url, file: got?.file };
        });
        if (resolved !== undefined && resolved.path !== '')
            return '[引用里的图片:' + resolved.path + ']' + await gifFramesNote(resolved.path, { enabled: ctx.gifFramesEnabled });
    }
    catch { /* 单图失败静默跳过，引用文字主路径不受影响 */ }
    return '';
}
/** 展开引用：get_msg（或用核验时已取到的响应）；被引用消息是合并转发时同步展开；图片落盘注记。 */
export async function expandQuote(ctx, messageId, verifiedData) {
    const numericId = numericReplyId(messageId);
    if (numericId === undefined) {
        ctx.log('debug', 'quote-invalid-id');
        traceOf(ctx, { stage: 'quote', ok: false, reason: 'quote-invalid-id' });
        return '';
    }
    try {
        const data = verifiedData ?? await ctx.call('get_msg', { message_id: numericId });
        const snap = normalizeMessageSnapshot(data);
        if (snap === undefined) {
            traceOf(ctx, { stage: 'quote', ok: false, reason: 'quote-empty-response' });
            return '';
        }
        const parsed = parseInbound(snap.segments);
        let text = cqUnescape(parsed.text);
        const imageNotes = [];
        for (const seg of snap.segments) {
            if (seg.type !== 'image')
                continue;
            const note = await quoteImageNote(ctx, seg.data.url || undefined, seg.data.file || undefined);
            if (note !== '')
                imageNotes.push(note);
        }
        let forwardSection = '';
        if (parsed.forwardId !== undefined) {
            const expansion = await expandForward(ctx, parsed.forwardId);
            for (const ref of expansion.media)
                if (ref.kind === 'image') {
                    const note = await quoteImageNote(ctx, ref.url, ref.file);
                    if (note !== '')
                        imageNotes.push(note);
                }
            text = text.replace('[合并转发]', '').trim();
            forwardSection = expansion.text;
        }
        const base = forwardSection === '' ? text : [text, forwardSection].filter(part => part !== '').join('\n');
        const withImages = imageNotes.length > 0 ? base + '\n' + imageNotes.join('\n') : base;
        if (withImages.trim() === '')
            return '';
        const name = displayNameOf({ nickname: snap.nickname, user_id: snap.userId }, '');
        return (name !== '' ? '[引用 ' + name + '] ' : '[引用] ') + indentBlock(withImages);
    }
    catch (error) {
        ctx.log('debug', 'quote expansion failed: ' + describeErr(error));
        traceOf(ctx, { stage: 'quote', ok: false, reason: 'quote-expand-failed: ' + describeErr(error) });
        return '';
    }
}
const FORWARD_MAX_LINES = 50;
const FORWARD_MAX_CHARS = 8000;
const FORWARD_MAX_DEPTH = 2;
const BLOCK_INDENT = '  ';
/** 首行跟着标记走，后续行缩进两格，让引用/转发块和当前正文分开。 */
function indentBlock(text) {
    const lines = text.split('\n');
    return lines[0] + lines.slice(1).map(line => '\n' + BLOCK_INDENT + line).join('');
}
const FORWARD_HEAD_TAG = (id) => '[合并转发 id=' + id + ']';
const FORWARD_HEAD_PLAIN = (id) => '一段合并转发（编号 ' + id + '）：';
function forwardFailedText(forwardId, reason, promptStyle) {
    if (promptStyle !== 'plain')
        return '[合并转发 id=' + forwardId + ' 未展开: ' + reason + ']';
    const why = reason === 'api-error' ? '接口调用失败' : reason === 'empty-response' ? '接口返回是空的' : '里面没有文字';
    return '一段合并转发（编号 ' + forwardId + '，没展开：' + why + '）';
}
function truncateForwardLines(lines) {
    const kept = [];
    let used = 0;
    for (const line of lines) {
        if (kept.length >= FORWARD_MAX_LINES || used + line.length + 1 > FORWARD_MAX_CHARS) {
            kept.push('(已截断，剩余 ' + (lines.length - kept.length) + ' 节点，可用 get_forward_msg 自查)');
            return kept;
        }
        kept.push(line);
        used += line.length + 1;
    }
    return kept;
}
/** 节点正文：图片进 media 留 `[图片]` 占位；真实嵌套 forward 按总深度 ≤2 递归、按 visited 防环；超深/环给一行占位。 */
async function nodeContentText(ctx, segments, ownerName, media, lines, depth, visited) {
    const parts = [];
    for (const seg of segments) {
        const data = seg.data ?? {};
        if (seg.type === 'text') {
            parts.push(data.text ?? '');
            continue;
        }
        if (seg.type === 'face') {
            parts.push(faceDisplay(data.id ?? ''));
            continue;
        }
        if (seg.type === 'image') {
            media.push({ kind: 'image', url: data.url || undefined, file: data.file || undefined, name: ownerName });
            parts.push('[图片]');
            continue;
        }
        if (seg.type === 'file') {
            const name = data.name || data.file || '';
            parts.push(name === '' ? '[文件]' : '[文件:' + name + ']');
            continue;
        }
        if (seg.type === 'forward') {
            const rawId = data.id ?? data.resId;
            const resId = typeof rawId === 'string' && rawId !== '' ? rawId : typeof rawId === 'number' && Number.isFinite(rawId) ? String(rawId) : undefined;
            if (resId === undefined) {
                parts.push('[非文本]');
                continue;
            }
            if (visited.has(resId)) {
                parts.push('[嵌套合并转发 id=' + resId + ' 已展开过，跳过以防循环]');
                continue;
            }
            if (depth + 1 > FORWARD_MAX_DEPTH) {
                parts.push('[嵌套合并转发 id=' + resId + ' 已达展开深度上限，可用 get_forward_msg 自查]');
                continue;
            }
            visited.add(resId);
            const expansion = await expandForward(ctx, resId, depth + 1, visited);
            for (const line of expansion.text.split('\n'))
                lines.push(line);
            media.push(...expansion.media);
            continue;
        }
        parts.push('[非文本]');
    }
    return parts.join('').trim();
}
/** 展开合并转发（NapCat/OneBot 各种节点形状），返回带 id 的头部 + 逐行 `名字: 正文`；失败/空给原因码占位，不抛。 */
export async function expandForward(ctx, forwardId, depth = 1, visited = new Set([forwardId])) {
    try {
        const data = await ctx.call('get_forward_msg', { id: forwardId, message_id: forwardId });
        const nodes = normalizeForwardNodes(data);
        const lines = [];
        const media = [];
        for (const node of nodes) {
            const name = displayNameOf({ nickname: node.nickname || undefined, user_id: node.userId || undefined }, '未知');
            const text = await nodeContentText(ctx, node.segments, name, media, lines, depth, visited);
            if (text !== '')
                lines.push(name + ': ' + text);
        }
        if (lines.length === 0) {
            const reason = nodes.length === 0 ? 'empty-response' : 'no-text-nodes';
            traceOf(ctx, { stage: 'forward', ok: false, reason: 'forward-not-expanded: ' + reason });
            return { text: forwardFailedText(forwardId, reason, ctx.promptStyle), media };
        }
        const head = ctx.promptStyle === 'plain' ? FORWARD_HEAD_PLAIN(forwardId) : FORWARD_HEAD_TAG(forwardId);
        return { text: head + '\n' + truncateForwardLines(lines).map(line => BLOCK_INDENT + line).join('\n'), media };
    }
    catch (error) {
        ctx.log('info', 'forward expansion failed: resId=' + forwardId + ': ' + describeErr(error));
        traceOf(ctx, { stage: 'forward', ok: false, reason: 'forward-expansion-failed: ' + describeErr(error) });
        return { text: forwardFailedText(forwardId, 'api-error', ctx.promptStyle), media: [] };
    }
}
