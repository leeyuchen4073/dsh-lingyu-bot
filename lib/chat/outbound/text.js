import { PLAIN_INDENT, isPlainHeader } from '../../shared/plain-envelope.js';
export { isPlainHeader };
export function stripMarkdown(text) {
    return text
        .replace(/\x60\x60\x60[^\n]*\n([\s\S]*?)\x60\x60\x60/g, (_, body) => body + '\n')
        .replace(/\x60\x60\x60([\s\S]*?)\x60\x60\x60/g, '$1')
        .replace(/\x60([^\x60\n]+)\x60/g, '$1')
        .replace(/(?<![0-9A-Za-z*])\*\*([^*\n]+?)\*\*(?![0-9A-Za-z*])/g, '$1')
        .replace(/(^|[^\p{L}\p{N}_])___([^_\n]+)___(?![\p{L}\p{N}_])/gu, '$1$2')
        .replace(/(^|[^\p{L}\p{N}_])__([^_\n]+)__(?![\p{L}\p{N}_])/gu, '$1$2')
        .replace(/(?<![0-9A-Za-z*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![0-9A-Za-z*])/g, '$1')
        .replace(/(^|[^\p{L}\p{N}_])_([^_\n]+)_(?![\p{L}\p{N}_])/gu, '$1$2')
        .replace(/~~([^~]+)~~/g, '$1')
        .replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, alt, url) => (alt.trim() !== '' ? alt.trim() : '[图片]') + '：' + url)
        .replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, '$1：$2')
        .split('\n')
        .map(line => {
        if (/^\s*\|?[\s:|-]+\|?\s*$/.test(line) && line.includes('|')) {
            const cells = line.split('|').filter(c => c.trim() !== '');
            if (cells.every(c => /^:?-{2,}:?$/.test(c.trim())))
                return null;
        }
        if (line.trim().startsWith('|'))
            return line.split('|').map(c => c.trim()).filter(c => c !== '').join(' ');
        return line;
    })
        .filter((line) => line !== null)
        .join('\n')
        .replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}
export const FORWARD_BLOCK_RE = /\[\[qq_forward\]\]([\s\S]*?)\[\[\/qq_forward\]\]/g;
export function extractForwardBlocks(text, defaultName) {
    const nodes = [];
    const masked = text.replace(/```[\s\S]*?```|`[^`\n]*`/g, m => m.replace(/[^\n]/g, '\u0000'));
    let last = 0;
    let body = '';
    for (const match of text.matchAll(FORWARD_BLOCK_RE)) {
        const index = match.index ?? 0;
        if (masked[index] === '\u0000')
            continue;
        body += text.slice(last, index);
        last = index + match[0].length;
        const block = match[1] ?? '';
        const trimmed = block.trim();
        if (trimmed === '')
            continue;
        const lines = trimmed.split('\n');
        const first = lines[0].trim();
        let name = defaultName;
        let content = trimmed;
        if (first.length <= 24 && !first.includes('：') && !first.includes(':') && lines.length > 1) {
            name = first;
            content = lines.slice(1).join('\n').trim();
        }
        if (content !== '')
            nodes.push({ name, content });
    }
    body += text.slice(last);
    return { body, nodes };
}
const DEFAULT_SENSITIVE_PATTERNS = [
    /(?:rm\s+-rf|format\s+[a-z]:|diskpart|mkfs\.)/i,
    /(?:shutdown|reboot|poweroff|init\s+0)/i,
    /(?:DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM)/i,
    /(?:sk-|ghp_|api[_-]?key|password|passwd|secret|token)\s*[:=]\s*\S+/i,
];
export function scanSensitive(text, patterns) {
    const list = patterns.length > 0 ? patterns : DEFAULT_SENSITIVE_PATTERNS;
    const hits = [];
    for (const pattern of list) {
        const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, 'i');
        if (re.test(text))
            hits.push(String(pattern));
    }
    return hits;
}
export function textOfContentBlocks(content) {
    return (content ?? []).filter(block => block.type === 'text').map(block => block.text ?? '').join('');
}
export const SILENCE_TOKEN = '[[不回]]';
export function isSilenceText(text) {
    const normalized = text.replace(/\uff3b/g, '[').replace(/\uff3d/g, ']')
        .replace(/^[\s\u3000"'\u0060\u201c\u201d\u2018\u2019\u300c\u300d]+/, '');
    if (!normalized.startsWith(SILENCE_TOKEN))
        return false;
    const rest = normalized.slice(SILENCE_TOKEN.length);
    const newline = rest.indexOf('\n');
    return newline < 0 || rest.slice(newline + 1).trim() === '';
}
export function splitAtSegments(text) {
    const matches = [...text.matchAll(/\[\[(at|face):(\d{1,12})\]\]/g)];
    if (matches.length === 0)
        return [{ type: 'text', data: { text } }];
    const segments = [];
    let last = 0;
    for (const match of matches) {
        const idx = match.index;
        if (idx > last)
            segments.push({ type: 'text', data: { text: text.slice(last, idx) } });
        segments.push(match[1] === 'at' ? { type: 'at', data: { qq: match[2] } } : { type: 'face', data: { id: match[2] } });
        last = idx + match[0].length;
    }
    if (last < text.length)
        segments.push({ type: 'text', data: { text: text.slice(last) } });
    return segments;
}
export function stripAcpNoise(text) {
    return text.replace(/<\/?acp\b[^>]*>/g, '').replace(/\btokens="\d+"\s+type="[^"]*"\s+time="[^"]*">?m\d+/g, '');
}
export function sanitizeAcpSegments(segments) {
    let changed = false;
    const cleaned = segments.map(segment => {
        const text = segment.type === 'text' ? segment.data?.text : undefined;
        if (typeof text !== 'string')
            return segment;
        const stripped = stripAcpNoise(text);
        if (stripped === text)
            return segment;
        changed = true;
        return { ...segment, data: { ...segment.data, text: stripped } };
    });
    return changed ? cleaned : segments;
}
export function filterBlankTextSegments(segments) {
    return segments.filter(segment => {
        if (segment.type !== 'text')
            return true;
        const text = segment.data?.text;
        return !(typeof text === 'string' && text.trim() === '');
    });
}
export function collapseRepeats(raw) {
    if (raw.length < 300)
        return raw;
    const lines = raw.replace(/(.{1,6}?)\1{7,}/g, '$1').split('\n');
    const kept = [];
    let i = 0;
    while (i < lines.length) {
        const key = lines[i].trim();
        if (key === '') {
            kept.push(lines[i]);
            i += 1;
            continue;
        }
        let j = i + 1;
        let count = 1;
        while (j < lines.length) {
            const next = lines[j].trim();
            if (next === '') {
                j += 1;
                continue;
            }
            if (next !== key)
                break;
            count += 1;
            j += 1;
        }
        kept.push(lines[i]);
        i = count >= 5 ? j : i + 1;
    }
    return kept.join('\n').replace(/\n{3,}/g, '\n\n');
}
export function cutLeakedEnvelope(raw) {
    if (typeof raw !== 'string' || !/<\/?msg\b/.test(raw))
        return raw;
    const out = raw.replace(/(?:^|\n)(?:\[[0-9]{2}:[0-9]{2}\]\s*)?<msg\b[^>]*>[\s\S]*?<\/msg>/g, '\n');
    const match = /(^|\n)[ \t]*<msg[\s>]/i.exec(out);
    if (match === null)
        return out.replace(/\n{3,}/g, '\n\n').trim();
    const idx = match.index;
    return (idx > 0 ? out.slice(0, idx) : '').replace(/\n{3,}/g, '\n\n').trim();
}
export function cutPlainEcho(text, whole) {
    if (!/私聊你：|群聊@你：|群聊：|戳了戳你/.test(text))
        return text;
    const lines = text.split('\n');
    const isHeader = (line) => isPlainHeader(line.replace(/[ \t\r]+$/, ''));
    const isIndented = (line) => line.trim() === '' || line.startsWith(PLAIN_INDENT);
    let start = -1;
    for (let k = lines.length - 1; k >= 0; k -= 1) {
        if (isHeader(lines[k]))
            start = k;
        else if (!isIndented(lines[k]))
            break;
    }
    if (start >= 0) {
        const before = lines.slice(0, start).join('\n').replace(/\s+$/, '');
        if (before.trim() !== '')
            return before;
        if (whole === 'drop')
            return '';
        return lines.slice(start).filter(line => !isHeader(line)).map(line => (line.startsWith(PLAIN_INDENT) ? line.slice(PLAIN_INDENT.length) : line)).join('\n').trim();
    }
    if (isHeader(lines[0])) {
        let k = 1;
        while (k < lines.length && isIndented(lines[k]))
            k += 1;
        const rest = lines.slice(k).join('\n').trim();
        if (rest !== '')
            return rest;
    }
    return text;
}
export function cleanOutboundText(raw, options = {}) {
    let text = raw.replace(/\uFFFD+/g, '').replace(/<\/?text>/gi, '').replace(/<\/?br\s*\/?>/gi, '\n');
    const paragraph = /^\s*<p\b[^>]*>([\s\S]*)<\/p>\s*$/i.exec(text);
    if (paragraph !== null && !/<\/p>/i.test(paragraph[1])) {
        const inner = paragraph[1].trim();
        if (inner !== '')
            text = inner;
    }
    text = cutLeakedEnvelope(collapseRepeats(stripAcpNoise(text)));
    if (options.promptStyle === 'plain')
        text = cutPlainEcho(text, 'drop');
    if (text === '')
        return '';
    const cutAt = text.search(/[\[【]\s*系统提示\s*[:：]/);
    const cleaned = (cutAt >= 0 ? text.slice(0, cutAt) : text)
        .replace(/<\/?[|｜]{2}\s*[^>]*>/g, '')
        .replace(/<\|[^<>]{1,24}\|>/g, '')
        .replace(/[<《]?[|｜]+\s*(?:end|endoftext|im_end|eot_id)\s*[|｜]+[>》]?/gi, '')
        .replace(/<\s*\/?\s*(?:end|endoftext|im_end|eot_id)\s*>/gi, '')
        .replace(/[ \t]+$/gm, '')
        .replace(/\s+$/, '');
    return stripToolCallResidue(cleaned);
}
const CODE_SPAN_RE = /```[\s\S]*?```|`[^`\n]*`/g;
export function stripToolCallResidue(text) {
    const masked = text.replace(CODE_SPAN_RE, m => m.replace(/[^\n]/g, '\u0000'));
    const residue = /(?:<\/(?:arg_value|tool_call|tool_calls):[A-Za-z0-9_-]+>)+[ \t\r]*$/gm;
    return text.replace(residue, (match, offset) => masked.slice(offset, offset + match.length).includes('\u0000') ? match : '');
}
export function scrubLeftoverMarkers(raw) {
    return raw
        .replace(/^[ \t]*\[\[\s*reply\s*:[^\]\n\s]{0,40}\]?\]?[ \t]*/gim, '')
        .replace(/^[ \t]*\[\[\s*\/?\s*qq_forward\s*\]?\]?[ \t]*/gim, '')
        .replace(/^[ \t]*\[\[\s*不回\s*\]\][^\n]*(?:\r?\n|$)/gm, '')
        .replace(/^\s*\[\[(?!at:|face:)[^\]\n]{0,40}\]?\]?\s*$/gm, '')
        .replace(/[ \t]+$/gm, '')
        .replace(/\s+$/, '');
}
export function isAsideOnly(text) {
    return text.replace(/（[^（）]*）/g, '').replace(/\([^()]*\)/g, '').replace(/【[^【】]*】/g, '').replace(/\s+/g, '') === '' && text.trim() !== '';
}
export function stripBoundaryLeakage(text, options = {}) {
    let base = text
        .replace(/^[ \t]*(?:Time sampled while preparing turn|Browser time zone for this request:|Elapsed since the preceding model-visible message:).*\r?\n?/gm, '')
        .replace(/(\S)<\/user>[ \t]*$/gm, '$1')
        .replace(/^[ \t]*<\/?user>[ \t]*\r?\n?/gm, '');
    if (base !== text)
        base = base.replace(/\n{3,}/g, '\n\n').trim();
    const hostBlock = /<(system[-_]reminder|skill_content)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
    let stripped = base;
    while (hostBlock.test(stripped))
        stripped = stripped.replace(hostBlock, '');
    const orphan = stripped.replace(/<\/?(?:system[-_]reminder|skill_content)\b[^>]*>/gi, '').replace(/<\/input\s*>/gi, '');
    if (orphan !== base)
        base = orphan.replace(/\n{3,}/g, '\n\n').trim();
    if (options.promptStyle === 'plain')
        base = cutPlainEcho(base, 'keep');
    if (!/(^|\n)[ \t]*<\/?msg[\s/>]/i.test(base))
        return base;
    const stray = (value) => value.replace(/^[ \t]*<\/?msg(?:\s[^>]*?)?\/?>/gim, '');
    if (/<\/msg\s*>/i.test(base)) {
        let cleaned = base;
        let previous;
        do {
            previous = cleaned;
            cleaned = previous.replace(/^([\s\S]*\S)\s*<msg(?:\s[^>]*)?>[\s\S]*<\/msg\s*>\s*$/i, '$1');
        } while (cleaned !== previous);
        base = cleaned.replace(/^[ \t]*<msg\b[^>]*>([\s\S]*?)<\/msg\s*>/gim, (_m, inner) => inner.trim());
    }
    return stray(base).replace(/\n{3,}/g, '\n\n').trim();
}
const COLON_END_RE = /[：:][*_~]*\s*$/;
const LIST_LINE_RE = /^(?:[-*+•·]\s+|\d+[.、)）]\s*|[（(]\d+[)）]\s*|>\s?)/;
function endsWithColon(text) {
    const lines = text.split('\n');
    for (let i = lines.length - 1; i >= 0; i -= 1) {
        const line = lines[i].trim();
        if (line !== '')
            return COLON_END_RE.test(line);
    }
    return false;
}
function beginsBlock(rawPart) {
    const first = rawPart.split('\n').find(line => line.trim() !== '') ?? '';
    return /^[ \t\u3000]/.test(first) || LIST_LINE_RE.test(first.trim());
}
export function splitBubbles(text) {
    const out = [];
    let attached = false;
    for (const rawPart of text.split(/\n[ \t]*\n/)) {
        const part = rawPart.trim();
        if (part === '')
            continue;
        const prev = out[out.length - 1];
        if (prev !== undefined && (endsWithColon(prev) || (attached && beginsBlock(rawPart)))) {
            out[out.length - 1] = prev + '\n\n' + part;
            attached = true;
        }
        else {
            out.push(part);
            attached = false;
        }
    }
    return out.length > 0 ? out : [text];
}
export function bubbleGapMs(next, config) {
    const perChar = config?.bubbleGapBaseMs ?? 150;
    const amplitude = config?.bubbleGapJitter ?? 0.25;
    const minMs = config?.bubbleGapMinMs ?? 400;
    const maxMs = config?.bubbleGapMaxMs ?? 6000;
    return Math.round(Math.min(maxMs, Math.max(minMs, next.length * perChar * (1 - amplitude + Math.random() * amplitude * 2))));
}
export const SEGMENTS_INTERVAL_MAX_MS = 3000;
export function clampSegmentsInterval(ms) {
    return Number.isFinite(ms) ? Math.min(SEGMENTS_INTERVAL_MAX_MS, Math.max(0, ms)) : 0;
}
