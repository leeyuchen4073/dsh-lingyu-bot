/** QQ 不渲染 Markdown：代码/强调/标题/链接/表格/引用/分隔线全部压平；`[[qq_forward]]` 块由调用方先抽走。 */
export function stripMarkdown(text) {
    return text
        .replace(/\x60\x60\x60[^\n]*\n([\s\S]*?)\x60\x60\x60/g, (_, body) => body + '\n')
        .replace(/\x60\x60\x60([\s\S]*?)\x60\x60\x60/g, '$1')
        .replace(/\x60([^\x60\n]+)\x60/g, '$1')
        .replace(/^#{1,6}[ \t]+/gm, '')
        // 强调只认两侧不是字母数字的边界，避免把 2*3*4 / snake_case 吃坏
        .replace(/(?<![0-9A-Za-z*])\*\*([^*\n]+?)\*\*(?![0-9A-Za-z*])/g, '$1')
        .replace(/(^|[^\p{L}\p{N}_])___([^_\n]+)___(?![\p{L}\p{N}_])/gu, '$1$2')
        .replace(/(^|[^\p{L}\p{N}_])__([^_\n]+)__(?![\p{L}\p{N}_])/gu, '$1$2')
        .replace(/(?<![0-9A-Za-z*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![0-9A-Za-z*])/g, '$1')
        .replace(/(^|[^\p{L}\p{N}_])_([^_\n]+)_(?![\p{L}\p{N}_])/gu, '$1$2')
        .replace(/~~([^~]+)~~/g, '$1')
        .replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, '[图片]')
        .replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, '$1 ($2)')
        .replace(/^[ \t]*>[ \t]?/gm, '')
        .split('\n')
        .map(line => {
        if (/^\s*\|?[\s:|-]+\|?\s*$/.test(line) && line.includes('|')) {
            const cells = line.split('|').filter(c => c.trim() !== '');
            if (cells.every(c => /^:?-{2,}:?$/.test(c.trim())))
                return '';
        }
        if (line.trim().startsWith('|'))
            return line.split('|').map(c => c.trim()).filter(c => c !== '').join(' ');
        return line;
    })
        .filter(line => line !== '')
        .join('\n')
        .replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}
/** `[[qq_forward]] … [[/qq_forward]]`：首行 ≤24 字且无冒号时当节点名，否则整块算内容。 */
export const FORWARD_BLOCK_RE = /\[\[qq_forward\]\]([\s\S]*?)\[\[\/qq_forward\]\]/g;
export function extractForwardBlocks(text, defaultName) {
    const nodes = [];
    const body = text.replace(FORWARD_BLOCK_RE, (_, block) => {
        const trimmed = block.trim();
        if (trimmed === '')
            return '';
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
        return '';
    });
    return { body, nodes };
}
const DEFAULT_SENSITIVE_PATTERNS = [
    /(?:rm\s+-rf|format\s+[a-z]:|diskpart|mkfs\.)/i,
    /(?:shutdown|reboot|poweroff|init\s+0)/i,
    /(?:DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM)/i,
    /(?:sk-|ghp_|api[_-]?key|password|passwd|secret|token)\s*[:=]\s*\S+/i,
];
/** 敏感词软审计：命中只返回模式（调用方 warn+trace，不拦截）；配置留空用内置模式。入参正则由配置边界保证合法。 */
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
export const SILENCE_TOKEN = '[[不回]]';
/** silence 只认整段：全角方括号先转半角，再去空白/引号/反引号后必须恰好是 [[不回]]；夹带正文不算。 */
export function isSilenceText(text) {
    return text.replace(/\uff3b/g, '[').replace(/\uff3d/g, ']')
        .replace(/[\s\u3000"'\u0060\u201c\u201d\u2018\u2019\u300c\u300d]/g, '') === SILENCE_TOKEN;
}
/** `[[at:QQ]]`/`[[face:id]]` → 真段（1–12 位数字）；无命中返回单个 text 段。 */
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
/** 刷屏复读（只对 ≥300 字长文）：短段连续 ≥8 次压成 1 次；连续 ≥5 行同文只留第一行（可夹空行）。 */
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
/** 模型复读的用户信封（`<msg>` / `<user_message>`）：成对段删、残缺段从行首截到结尾；整条只剩复读 → ''。 */
export function cutLeakedEnvelope(raw) {
    if (typeof raw !== 'string' || !/<\/?(?:msg|user_message)\b/.test(raw))
        return raw;
    const out = raw.replace(/(?:^|\n)(?:\[[0-9]{2}:[0-9]{2}\]\s*)?<(?:msg|user_message)\b[^>]*>[\s\S]*?<\/(?:msg|user_message)>/g, '\n');
    if (!/(^|\n)[ \t]*<(?:msg|user_message)[\s>]/i.test(out))
        return out.replace(/\n{3,}/g, '\n\n').trim();
    const idx = out.search(/(^|\n)[ \t]*<(?:msg|user_message)[\s>]/i);
    return (idx > 0 ? out.slice(0, idx) : '').replace(/\n{3,}/g, '\n\n').trim();
}
const PLAIN_INDENT = '\u3000\u3000';
const CLOCK_SRC = '\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}';
const SHORT_ID_SRC = '#[^\\s\\]]{1,40}';
const PLAIN_PRIVATE_RE = new RegExp('^(?:\\[(?:' + SHORT_ID_SRC + ')\\] )?' + CLOCK_SRC + ' [^\\n：]{1,40}(?::\\d{1,20})?(?:（语音）)? 私聊你：$');
const PLAIN_GROUP_RE = new RegExp('^(?:\\[(?:' + SHORT_ID_SRC + ')\\] )?' + CLOCK_SRC + ' \\((?:管理员|成员|受限用户)\\) [^\\n]{1,40}:\\d{1,20} (?:群聊@你|群聊)：$');
/** plain 抬头行（`私聊你：`/`群聊：`/`群聊@你：`）；与 chat-tails 的 plain 识别同格式，格式要改两处一起改。 */
export function isPlainHeader(line) { return PLAIN_PRIVATE_RE.test(line) || PLAIN_GROUP_RE.test(line); }
/** 切掉模型复读的 plain 用户原话（抬头 + 缩进块）：前面有正文只留正文；整条复读 drop → ''，keep → 只留原话。 */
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
/** 模型正文主清洗（防御开关内走这里；工具文本复用同一入口）。 */
export function cleanOutboundText(raw, options = {}) {
    let text = raw.replace(/\uFFFD+/g, '').replace(/(<\/?text>\s*)+$/gi, '').replace(/<\/?text>/gi, '').replace(/<\/?br\s*\/?>/gi, '\n');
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
    return (cutAt >= 0 ? text.slice(0, cutAt) : text)
        .replace(/<\/?[|｜]{2}\s*[^>]*>/g, '')
        .replace(/<\|[^<>]{1,24}\|>/g, '')
        .replace(/[<《]?[|｜]+\s*(?:end|endoftext|im_end|eot_id)\s*[|｜]+[>》]?/gi, '')
        .replace(/<\s*\/?\s*(?:end|endoftext|im_end|eot_id)\s*>/gi, '')
        .replace(/[ \t]+$/gm, '')
        .replace(/\s+$/, '');
}
/** 歪写标记：只删行首残标记与整行孤标记；`[[at:…]]`/`[[face:…]]` 行不删；句中提及保留。 */
export function scrubLeftoverMarkers(raw) {
    return raw
        .replace(/^[ \t]*\[\[\s*reply\s*:[^\]\n\s]{0,40}\]?\]?[ \t]*/gim, '')
        .replace(/^[ \t]*\[\[\s*\/?\s*qq_forward\s*\]?\]?[ \t]*/gim, '')
        .replace(/^\s*\[\[(?!at:|face:)[^\]\n]{0,40}\]?\]?\s*$/gm, '')
        .replace(/[ \t]+$/gm, '')
        .replace(/\s+$/, '');
}
export function isAsideOnly(text) {
    return text.replace(/（[^（）]*）/g, '').replace(/\([^()]*\)/g, '').replace(/【[^【】]*】/g, '').replace(/\s+/g, '') === '' && text.trim() !== '';
}
/**
 * 剥宿主边界泄漏：Time sampled 噪音、`</user>`、system-reminder/skill_content 块、`</input>`；plain 先切用户原话复读；
 * `<msg>`/`<user_message>` 整块包住只留内文、正文后的整块复读丢弃、孤立标签删掉。无信封标签时原样返回。
 */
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
    // 只认行首的信封标签：正文里提到的 <msg> 原样留着，不能当复读删。
    if (!/(^|\n)[ \t]*<\/?(?:msg|user_message)[\s/>]/i.test(base))
        return base;
    const stray = (value) => value.replace(/^[ \t]*<\/?(?:msg|user_message)(?:\s[^>]*?)?\/?>/gim, '');
    // 只在确有闭合信封时做「正文后整块复读」剥离，避免不闭合标签 + 长空白回溯
    if (/<\/(?:msg|user_message)\s*>/i.test(base)) {
        let cleaned = base;
        let previous;
        do {
            previous = cleaned;
            cleaned = previous.replace(/^([\s\S]*\S)\s*<(?:msg|user_message)(?:\s[^>]*)?>[\s\S]*<\/(?:msg|user_message)\s*>\s*$/i, '$1');
        } while (cleaned !== previous);
        base = cleaned.replace(/^[ \t]*<(?:msg|user_message)\b[^>]*>([\s\S]*?)<\/(?:msg|user_message)\s*>/gim, (_m, inner) => inner.trim());
    }
    return stray(base).replace(/\n{3,}/g, '\n\n').trim();
}
// 冒号引导句后面隔空行的列表/缩进块不拆成两条气泡；普通空行照切。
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
/** 按空行分条；冒号引导句 + 后续列表/缩进块（含列表项之间夹空行）合并同一气泡。空输入返回 [text]。 */
export function splitBubbles(text) {
    const out = [];
    let attached = false;
    for (const rawPart of text.split(/\n[ \t]*\n/)) {
        const part = rawPart.trim();
        if (part === '')
            continue;
        const prev = out[out.length - 1];
        if (prev !== undefined && (attached || endsWithColon(prev)) && beginsBlock(rawPart)) {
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
/** 下一条气泡等待：字数 × 基数 × 随机抖动，钳制 [min, max]（默认 150/±25%/400/6000）。 */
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
