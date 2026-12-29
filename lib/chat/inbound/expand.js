/** 入站展开：媒体/引用/合并转发。 */
import { writeFile } from 'node:fs/promises';
import { TRACE_REASONS } from '../../shared/trace-texts.js';
import { transcriptLabel } from '../../asr/recognize.js';
import { extForInboundName, gifFrames } from '../../media/index.js';
import { cqUnescape } from '../../onebot/cq.js';
import { normalizeForwardNodes, normalizeMessageSnapshot } from '../../onebot/normalize.js';
import { describeError } from '../session/chat.js';
import { displayNameOf } from './format.js';
import { faceDisplay, numericReplyId, parseInbound } from './parse.js';
const annotated = (note) => note === '' ? { content: '', fallback: '', applied: false } : { content: note, fallback: note, applied: true };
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
function replaceSlot(text, placeholder, replacement) {
    const index = text.indexOf(placeholder);
    if (index < 0)
        return { text, hit: false };
    return { text: text.slice(0, index) + replacement + text.slice(index + placeholder.length), hit: true };
}
export async function buildBody(ctx, text, media, chatId, source = 'message') {
    if (media.length === 0)
        return { content: text, fallback: text };
    let content = text;
    let fallback = text;
    for (const ref of media) {
        const placeholder = placeholderFor(ref);
        const parts = await resolveMediaRef(ctx, ref, chatId, source);
        if (!parts.applied) {
            if (content.includes(placeholder) || fallback.includes(placeholder)) {
                ctx.log('debug', '媒体解析失败，占位符保留原文: ' + placeholder);
                traceOf(ctx, { stage: 'media', ok: false, reason: TRACE_REASONS.mediaResolveFailed });
                if (ref.stickerLabel !== undefined) {
                    content = replaceSlot(content, placeholder, '[表情包]').text;
                    fallback = replaceSlot(fallback, placeholder, '[表情包]').text;
                }
            }
            continue;
        }
        content = replaceSlot(content, placeholder, parts.content).text;
        fallback = replaceSlot(fallback, placeholder, parts.fallback).text;
    }
    return { content, fallback };
}
async function mediaFallback(ctx, kind, file) {
    if (kind === 'image') {
        const got = await ctx.call('get_image', { file });
        return { url: got?.url, file: got?.file };
    }
    if (kind !== 'voice')
        return undefined;
    const got = await ctx.call('get_record', { file, out_format: 'mp3' });
    return got?.base64 !== undefined && got.base64 !== '' ? { file: 'base64://' + got.base64 } : { file: got?.file };
}
async function imageAttachment(ctx, path, source, label) {
    const animated = /\.gif$/i.test(path);
    let target = path;
    let fallback = (label === 'sticker' ? '[表情包:' : label === 'quote' ? '[引用里的图片:' : '[图片:') + path + ']';
    if (animated) {
        const frames = await gifFrames(path, { enabled: ctx.gifFramesEnabled, columns: ctx.gifFramesColumns, rows: ctx.gifFramesRows });
        if (frames !== undefined) {
            target = frames;
            fallback = (label === 'quote' ? '[引用里的动图分帧:' : '[动图分帧:') + frames + ']';
        }
    }
    const image = { path: target, fallback, animated, source };
    ctx.images?.push(image);
    return image;
}
async function resolveMediaRef(ctx, ref, chatId, source) {
    if (ref.kind === 'file')
        return annotated(await resolveNasFile(ctx, ref, chatId));
    const resolved = await ctx.media.resolve({ kind: ref.kind, url: ref.url, file: ref.file }, (kind, file) => mediaFallback(ctx, kind, file));
    if (resolved === undefined)
        return annotated('');
    if (resolved.kind === 'image') {
        if (ctx.settings !== undefined) {
            ctx.settings.lastImagePath = resolved.path;
            ctx.settings.pendingImageRef = undefined;
        }
        const image = await imageAttachment(ctx, resolved.path, source, ref.stickerLabel !== undefined ? 'sticker' : 'image');
        return { content: '', fallback: image.fallback, applied: true };
    }
    if (resolved.kind === 'voice') {
        let note = '[语音:' + resolved.path + ']';
        if (ctx.transcriber.enabled) {
            try {
                const label = transcriptLabel(await ctx.transcriber.transcribe(resolved.path));
                if (label !== '')
                    note += label;
                else {
                    ctx.log('debug', '语音转写结果为空: ' + resolved.path);
                    traceOf(ctx, { stage: 'transcribe', ok: false, reason: TRACE_REASONS.sttEmpty });
                }
            }
            catch (error) {
                ctx.log('warn', 'STT failed: ' + describeError(error));
                traceOf(ctx, { stage: 'transcribe', ok: false, reason: TRACE_REASONS.sttFailed + '：' + describeError(error) });
            }
        }
        return annotated(note);
    }
    return annotated(resolved.kind === 'video' ? '[视频:' + resolved.path + ']' : '[文件:' + resolved.path + ']');
}
async function writeMediaFile(ctx, buffer, ext) {
    try {
        const localPath = await ctx.media.freshPath(ext);
        await writeFile(localPath, buffer);
        return localPath;
    }
    catch (error) {
        ctx.log('warn', 'media write failed: ' + describeError(error));
        return '';
    }
}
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
            ctx.log('warn', label + ' failed: ' + describeError(error));
        }
        return '';
    };
    if (/^https?:\/\//.test(fid)) {
        const got = await fetchUrl(fid, 'qq file direct http url');
        if (got !== '')
            return got;
    }
    const fetchVia = async (action, params, label) => {
        try {
            const data = await ctx.call(action, params);
            return await fetchUrl(data?.url ?? '', label);
        }
        catch (error) {
            ctx.log('debug', action + ' failed: ' + describeError(error));
            return '';
        }
    };
    const groupMatch = /^group:(\d+)$/.exec(String(chatId));
    if (groupMatch !== null) {
        const got = await fetchVia('get_group_file_url', { group_id: Number(groupMatch[1]), file_id: fid }, 'qq group file direct link');
        if (got !== '')
            return got;
    }
    const direct = await fetchVia('get_private_file_url', { file_id: fid }, 'qq private file direct link');
    if (direct !== '')
        return direct;
    try {
        const data = await ctx.call('get_file', { file: fid });
        const size = Number(data?.file_size ?? 0);
        if (maxRaw > 0 && size > maxRaw) {
            ctx.log('warn', 'qq file too large (' + size + 'B), skipping fetch');
            traceOf(ctx, { stage: 'media', ok: false, reason: TRACE_REASONS.nasFileTooLarge });
            return '';
        }
        if (data?.base64 !== undefined && data.base64 !== '') {
            const buffer = Buffer.from(data.base64, 'base64');
            if (maxRaw > 0 && buffer.length > maxRaw) {
                ctx.log('warn', 'qq file base64 too large (' + buffer.length + 'B), skipping write');
                traceOf(ctx, { stage: 'media', ok: false, reason: TRACE_REASONS.nasFileTooLarge });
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
        ctx.log('debug', 'get_file base64/url path failed: ' + describeError(error));
    }
    ctx.log('warn', 'qq file fetch failed: no direct link / base64 / http url available for ' + fid);
    traceOf(ctx, { stage: 'media', ok: false, reason: TRACE_REASONS.nasFileFailed });
    return '';
}
async function quoteImageNote(ctx, url, file) {
    if (url === undefined && file === undefined)
        return '';
    try {
        const resolved = await ctx.media.resolve({ kind: 'image', url, file }, (kind, refFile) => mediaFallback(ctx, kind, refFile));
        if (resolved !== undefined && resolved.path !== '')
            return (await imageAttachment(ctx, resolved.path, 'quote', 'quote')).fallback;
    }
    catch { /* 单图失败静默跳过，引用文字主路径不受影响 */ }
    return '';
}
async function quoteVoiceNote(ctx, url, file, chatId) {
    if (url === undefined && file === undefined)
        return '';
    try {
        return (await resolveMediaRef(ctx, { kind: 'voice', url, file }, chatId, 'quote')).content;
    }
    catch { /* 单条语音失败静默跳过，引用正文不受影响 */ }
    return '';
}
function idText(value) {
    if (typeof value === 'string')
        return value.trim();
    if (typeof value === 'number' && Number.isFinite(value))
        return String(value);
    return '';
}
export function isCrossChatQuote(chatId, raw, selfId) {
    if (chatId === undefined || raw === null || typeof raw !== 'object' || Array.isArray(raw))
        return false;
    const sep = chatId.indexOf(':');
    if (sep <= 0)
        return false;
    const kind = chatId.slice(0, sep), target = chatId.slice(sep + 1);
    const data = raw;
    const messageType = typeof data.message_type === 'string' ? data.message_type : '';
    const groupIdRaw = idText(data.group_id);
    const groupId = groupIdRaw !== '' && groupIdRaw !== '0' ? groupIdRaw : undefined;
    if (kind === 'group') {
        if (messageType !== '' && messageType !== 'group')
            return true;
        return groupId !== undefined && groupId !== target;
    }
    if (kind === 'private') {
        if (messageType !== '' && messageType !== 'private')
            return true;
        if (groupId !== undefined)
            return true;
        const peerIdRaw = idText(data.peer_id);
        if (peerIdRaw !== '' && peerIdRaw !== '0' && peerIdRaw !== target)
            return true;
        const userIdRaw = idText(data.user_id);
        return userIdRaw !== '' && userIdRaw !== '0' && selfId !== undefined && selfId !== '' && userIdRaw !== target && userIdRaw !== selfId;
    }
    return false;
}
export async function expandQuote(ctx, messageId, verifiedData, chatId) {
    const empty = { text: '', fallback: '' };
    const numericId = numericReplyId(messageId);
    if (numericId === undefined) {
        ctx.log('debug', 'quote-invalid-id');
        traceOf(ctx, { stage: 'quote', ok: false, reason: TRACE_REASONS.quoteInvalidId });
        return empty;
    }
    try {
        const data = verifiedData ?? await ctx.call('get_msg', { message_id: numericId });
        if (isCrossChatQuote(chatId, data, ctx.selfId)) {
            ctx.log('warn', '引用消息归属与当前聊天不一致，已阻止跨聊展开: chat=' + chatId + ' id=' + messageId);
            traceOf(ctx, { stage: 'quote', ok: false, reason: TRACE_REASONS.quoteCrossChat });
            return empty;
        }
        const snap = normalizeMessageSnapshot(data);
        if (snap === undefined) {
            traceOf(ctx, { stage: 'quote', ok: false, reason: TRACE_REASONS.quoteEmptyResponse });
            return empty;
        }
        const parsed = parseInbound(snap.segments);
        let text = cqUnescape(parsed.text);
        const fallbackNotes = [];
        for (const seg of snap.segments) {
            if (seg.type === 'image' || seg.type === 'mface') {
                const note = await quoteImageNote(ctx, seg.data.url || undefined, seg.data.file || undefined);
                if (note !== '')
                    fallbackNotes.push(note);
                const subType = seg.data.sub_type ?? seg.data['sub-type'];
                if (seg.type === 'mface' || String(subType) === '1') {
                    const label = seg.type === 'mface' ? seg.data.url : (seg.data.file || seg.data.url);
                    text = replaceSlot(text, label ? '[表情包:' + label + ']' : '[表情包]', '[表情包]').text;
                }
                continue;
            }
            if (seg.type === 'record') {
                const note = await quoteVoiceNote(ctx, seg.data.url || undefined, seg.data.file || undefined, chatId);
                if (note !== '')
                    text = text.replace('[语音]', note);
            }
        }
        let forwardSection = '';
        if (parsed.forwardId !== undefined) {
            const expansion = await expandForward(ctx, parsed.forwardId);
            for (const ref of expansion.media) {
                if (ref.kind === 'image') {
                    const note = await quoteImageNote(ctx, ref.url, ref.file);
                    if (note !== '')
                        fallbackNotes.push(note);
                }
                else if (ref.kind === 'voice') {
                    const note = await quoteVoiceNote(ctx, ref.url, ref.file, chatId);
                    if (note !== '')
                        forwardSection = (forwardSection === '' ? expansion.text : forwardSection).replace('[语音]', note);
                }
            }
            text = text.replace('[合并转发]', '').trim();
            if (forwardSection === '')
                forwardSection = expansion.text;
        }
        const base = forwardSection === '' ? text : [text, forwardSection].filter(part => part !== '').join('\n');
        const name = displayNameOf({ nickname: snap.nickname, user_id: snap.userId }, '');
        const wrap = (body) => body.trim() === '' ? '' : (name !== '' ? '[引用 ' + name + '] ' : '[引用] ') + indentBlock(body);
        const fallbackText = [base, ...fallbackNotes].filter(part => part !== '').join('\n');
        return { text: wrap(base), fallback: wrap(fallbackText) };
    }
    catch (error) {
        ctx.log('debug', 'quote expansion failed: ' + describeError(error));
        traceOf(ctx, { stage: 'quote', ok: false, reason: TRACE_REASONS.quoteExpandFailed + '：' + describeError(error) });
        return empty;
    }
}
const FORWARD_MAX_LINES = 50;
const FORWARD_MAX_CHARS = 8000;
const FORWARD_MAX_DEPTH = 2;
const BLOCK_INDENT = '  ';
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
        if (seg.type === 'record') {
            media.push({ kind: 'voice', url: data.url || undefined, file: data.file || undefined, name: ownerName });
            parts.push('[语音]');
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
            traceOf(ctx, { stage: 'forward', ok: false, reason: TRACE_REASONS.forwardNotExpanded + '：' + reason });
            return { text: forwardFailedText(forwardId, reason, ctx.promptStyle), media };
        }
        const head = ctx.promptStyle === 'plain' ? FORWARD_HEAD_PLAIN(forwardId) : FORWARD_HEAD_TAG(forwardId);
        return { text: head + '\n' + truncateForwardLines(lines).map(line => BLOCK_INDENT + line).join('\n'), media };
    }
    catch (error) {
        ctx.log('info', 'forward expansion failed: resId=' + forwardId + ': ' + describeError(error));
        traceOf(ctx, { stage: 'forward', ok: false, reason: TRACE_REASONS.forwardExpansionFailed + '：' + describeError(error) });
        return { text: forwardFailedText(forwardId, 'api-error', ctx.promptStyle), media: [] };
    }
}
