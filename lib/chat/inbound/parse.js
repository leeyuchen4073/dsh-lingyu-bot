import { cqUnescape } from '../../onebot/cq.js';
import { QQ_FACES } from '../../onebot/qq-faces.js';
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
export function faceDisplay(id) {
    const key = String(id ?? '');
    const value = QQ_FACES[key];
    if (value === undefined)
        return '[表情' + key + ']';
    const name = /^\[([^[\]]+)\]$/.exec(value);
    return name === null ? value : '[表情:' + name[1] + ']';
}
const CARD_TEXT_KEYS = ['tag', 'source', 'title', 'nickname', 'name', 'desc', 'contact', 'address', 'text', 'content'];
const CARD_LINK_KEYS = ['qqdocurl', 'jumpUrl', 'jumpurl', 'jump_url', 'doc_url', 'url'];
const CARD_LINK_RE = /^https?:\/\/[^\s<>"\[\]\p{Cc}\p{Cf}]+$/iu;
const cardStrings = (source, keys) => source === undefined ? [] : keys.map(key => source[key]).filter((value) => typeof value === 'string');
const capChars = (text, max) => { const chars = [...text]; return chars.length <= max ? text : chars.slice(0, max).join('').trimEnd(); };
const cardUnescape = (value) => cqUnescape(value.replace(/&(?:amp;)+/g, '&')).replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&apos;', "'");
const cardPlain = (value) => capChars(cardUnescape(value.replace(/\p{Cf}/gu, '')).replace(/\p{Cc}/gu, ' ')
    .replaceAll('<', '＜').replaceAll('>', '＞').replaceAll('[', '（').replaceAll(']', '）').replace(/\s+/g, ' ').trim(), 160);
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
    const text = cardText(fields, [...cardStrings(block, CARD_LINK_KEYS), ...cardStrings(inner, CARD_LINK_KEYS)]);
    let source = typeof raw === 'string' ? raw : '';
    if (source === '') {
        try {
            source = JSON.stringify(card);
        }
        catch { /* 解析出的对象可能成环 */ }
    }
    const bv = /\bBV[0-9A-Za-z]{10}\b/u.exec(source)?.[0];
    if (bv === undefined || text.includes(bv))
        return text;
    return text === '[卡片]' ? '[卡片:BV=' + bv + ']' : text.slice(0, -1) + ' · BV=' + bv + ']';
}
function cardFromXml(raw) {
    if (typeof raw !== 'string')
        return '[卡片]';
    const attr = (name) => { const m = new RegExp('(?:\\s|^)' + name + '=(?:"([^"]*)"|\'([^\']*)\')').exec(raw); return m?.[1] ?? m?.[2]; };
    const tag = (name) => new RegExp('<' + name + '\\b[^<>]*>([^<]*)</' + name + '>').exec(raw)?.[1];
    return cardText([attr('brief'), tag('title'), tag('summary')].map(value => cardPlain(value ?? '')), [attr('url') ?? '']);
}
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
            case 'markdown': {
                const md = String(data.content ?? data.text ?? '').trim();
                parts.push(md !== '' ? md : '[Markdown]');
                break;
            }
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
const botOf = (selfId, botQQ) => (selfId !== '' ? selfId : botQQ);
export function detectExplicitMention(segments, selfId, botQQ, atAll = false) {
    const bot = botOf(selfId, botQQ);
    if (bot === '')
        return false;
    return (segments ?? []).some(seg => seg.type === 'at' && (String(seg.data.qq ?? '') === bot || (atAll && seg.data.qq === 'all')));
}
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
export function detectWakeName(text, names) {
    const haystack = String(text ?? '').trim().toLowerCase();
    if (haystack === '')
        return false;
    return names.some(name => { const wake = String(name ?? '').trim().toLowerCase(); return wake !== '' && haystack.includes(wake); });
}
export function stripLeadingBotMention(text, segments, selfId, botQQ) {
    const bot = botOf(selfId, botQQ);
    if (bot === '')
        return text;
    const first = (segments ?? [])[0];
    if (first?.type !== 'at' || String(first.data.qq ?? '') !== bot)
        return text;
    return text.slice(bot.length + 1).replace(/^\s+/, '');
}
export function numericReplyId(messageId) {
    const raw = String(messageId);
    if (raw.trim() !== raw || !/^-?\d+$/.test(raw))
        return undefined;
    const value = Number(raw);
    return Number.isSafeInteger(value) ? value : undefined;
}
