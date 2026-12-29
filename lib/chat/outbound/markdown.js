/** 出站 Markdown 结构识别：把一条回复切成普通气泡段和卡片段。 */
import { backtickRunLength, findCodeSpan, isFenceClose, LINK_BLOCK_INFO, mapOutsideInlineCode, parseBlocks, parseFenceOpen } from '../../t2i/parse.js';
import { EMOJI, NAMED_ENTITIES, SUB_CHARS, SUP_CHARS } from './markdown-data.js';
const CARD_BLOCKS = new Set(['header', 'list', 'ordered', 'quote', 'code', 'table', 'divider']);
function serializeBlock(el) {
    switch (el.kind) {
        case 'text': return el.content;
        case 'header': return '#'.repeat(Math.max(1, Math.min(6, el.level))) + (el.content === '' ? '' : ' ' + el.content);
        case 'quote': {
            const lines = el.children !== undefined
                ? serialize(el.children).split('\n').map(line => line === '' ? '>' : '> ' + line)
                : (el.items ?? [{ level: el.level ?? 1, content: el.content }]).map(item => '> '.repeat(item.level) + item.content);
            return (el.alert === undefined ? [] : ['> [!' + el.alert + ']']).concat(lines).join('\n');
        }
        case 'list': return '  '.repeat(el.level ?? 0) + '- ' + (el.checked === undefined ? '' : el.checked ? '[x] ' : '[ ] ') + el.content;
        case 'ordered': return '  '.repeat(el.level ?? 0) + String(el.number) + '. ' + el.content;
        case 'code': {
            let maxRun = 2;
            for (const match of el.content.matchAll(/`+/g))
                maxRun = Math.max(maxRun, match[0].length);
            const fence = '`'.repeat(maxRun + 1);
            const info = el.lang ?? (el.numbered === false ? LINK_BLOCK_INFO : '');
            return fence + info + '\n' + el.content + '\n' + fence;
        }
        case 'table': {
            const cell = (text) => text.replace(/\|/g, '\\|').replace(/\n/g, '<br>');
            const row = (cells) => '| ' + cells.map(cell).join(' | ') + ' |';
            return [row(el.header), row(el.header.map(() => '---')), ...el.rows.map(row)].join('\n');
        }
        case 'divider':
            return '---';
    }
}
function serialize(blocks) {
    return blocks.map(serializeBlock).join('\n').replace(/^\n+|\n+$/g, '');
}
function mapOutsideCode(text, transform) {
    return mapOutsideFences(text, chunk => mapOutsideInlineCode(chunk, transform));
}
function htmlHeading(level, inner) {
    const content = inner
        .replace(/<img\b[^>]*>/gi, '')
        .replace(/<kbd\b[^>]*>([\s\S]*?)<\/kbd>/gi, (_, text) => '`' + text.replace(/`/g, '').trim() + '`')
        .replace(/<sup\b[^>]*>([\s\S]*?)<\/sup>/gi, (_, text) => scriptText(text, SUP_CHARS))
        .replace(/<sub\b[^>]*>([\s\S]*?)<\/sub>/gi, (_, text) => scriptText(text, SUB_CHARS))
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    return content === '' ? '' : '#'.repeat(Number(level)) + ' ' + content;
}
function convertEmojiShortcodes(text) {
    return text.replace(/(?<!\\):([a-z0-9_+-]+):/g, (full, name) => EMOJI[name] ?? full);
}
function decodeEntities(text) {
    return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (full, entity) => {
        if (entity.startsWith('#')) {
            const code = entity[1] === 'x' || entity[1] === 'X' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
            return Number.isFinite(code) && code > 0 && code <= 0x10FFFF && !(code >= 0xD800 && code <= 0xDFFF) ? String.fromCodePoint(code) : full;
        }
        return NAMED_ENTITIES[entity.toLowerCase()] ?? full;
    });
}
function scriptText(text, chars) {
    return Array.from(text).map(ch => chars[ch] ?? ch).join('');
}
function footnoteLabel(id) {
    const chars = Array.from(id);
    return chars.every(ch => SUP_CHARS[ch] !== undefined) ? chars.map(ch => SUP_CHARS[ch]).join('') : '[' + id + ']';
}
function mapFootnoteDefinitions(text) {
    return mapOutsideFences(text, chunk => chunk.split('\n').map(line => {
        const match = /^\s{0,3}\[\^([^\]]+)\]:\s*(.*)$/.exec(line);
        return match === null ? line : '> **' + footnoteLabel(match[1]) + '** ' + (match[2] ?? '');
    }).join('\n'));
}
function resolveReferenceLinks(text) {
    const defs = new Map();
    const body = mapOutsideFences(text, chunk => chunk.split('\n').filter(line => {
        const match = /^ {0,3}\[([^\]\n]+)\]:\s*(?:<([^>\s]+)>|(\S+))(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*$/.exec(line);
        if (match === null || (match[1] ?? '').trimStart().startsWith('^'))
            return true;
        defs.set((match[1] ?? '').trim().toLowerCase(), match[2] ?? match[3] ?? '');
        return false;
    }).join('\n'));
    if (defs.size === 0)
        return text;
    const withRefs = mapOutsideCode(body, chunk => chunk.replace(/\[([^\]\n]+)\]\[([^\]\n]*)\]/g, (full, label, ref) => {
        const url = defs.get((ref === '' ? label : ref).trim().toLowerCase());
        return url === undefined ? full : '[' + label + '](' + url + ')';
    }));
    return mapOutsideCode(withRefs, chunk => chunk.replace(/(?<!\\)\[([^\]\n]+)\](?![(\[])/g, (full, label) => {
        const url = defs.get(label.trim().toLowerCase());
        return url === undefined ? full : '[' + label + '](' + url + ')';
    }));
}
function htmlImage(tag) {
    const srcMatch = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const src = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? '').trim();
    if (src === '')
        return '';
    const altMatch = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const alt = (altMatch?.[1] ?? altMatch?.[2] ?? altMatch?.[3] ?? '').trim() || '图片';
    return '[' + alt + '](' + src + ')';
}
function parseLinkAt(line, start) {
    if (line[start] !== '[')
        return null;
    const labelEnd = line.indexOf(']', start + 1);
    if (labelEnd === -1 || line[labelEnd + 1] !== '(')
        return null;
    const label = line.slice(start + 1, labelEnd);
    let i = labelEnd + 2;
    let url;
    if (line[i] === '<') {
        const close = line.indexOf('>', i + 1);
        if (close === -1)
            return null;
        url = line.slice(i + 1, close);
        i = close + 1;
    }
    else {
        let depth = 0;
        const from = i;
        while (i < line.length) {
            const ch = line[i];
            if (ch === '\\' && i + 1 < line.length) {
                i += 2;
                continue;
            }
            if (ch === '(') {
                depth += 1;
                i += 1;
                continue;
            }
            if (ch === ')') {
                if (depth === 0)
                    break;
                depth -= 1;
                i += 1;
                continue;
            }
            if (ch === ' ' || ch === '\t' || ch === '\n')
                break;
            i += 1;
        }
        url = line.slice(from, i);
        if (url === '')
            return null;
    }
    while (i < line.length && (line[i] === ' ' || line[i] === '\t'))
        i += 1;
    if (i < line.length && (line[i] === '"' || line[i] === "'" || line[i] === '(')) {
        const close = line[i] === '(' ? ')' : line[i];
        i += 1;
        while (i < line.length) {
            if (line[i] === '\\') {
                i += 2;
                continue;
            }
            if (line[i] === close) {
                i += 1;
                break;
            }
            i += 1;
        }
        while (i < line.length && (line[i] === ' ' || line[i] === '\t'))
            i += 1;
    }
    if (line[i] !== ')')
        return null;
    return { end: i + 1, label, url };
}
function findMarkdownLinks(line) {
    const out = [];
    let i = 0;
    while (i < line.length) {
        if (line[i] === '!' && line[i + 1] === '[') {
            const link = parseLinkAt(line, i + 1);
            if (link !== null) {
                out.push({ start: i, end: link.end, label: link.label, url: link.url, image: true });
                i = link.end;
                continue;
            }
        }
        if (line[i] === '[') {
            const link = parseLinkAt(line, i);
            if (link !== null) {
                out.push({ start: i, end: link.end, label: link.label, url: link.url, image: false });
                i = link.end;
                continue;
            }
        }
        i += 1;
    }
    return out;
}
/** 链接转成「标题留正文 + URL 链接块」；表格行和句内链接不拆段。 */
function linkFence(url) {
    return '```' + LINK_BLOCK_INFO + '\n' + url + '\n```\n';
}
function linkLineToLinkBlock(line) {
    if (/^\s*\|/.test(line))
        return line;
    const matches = findMarkdownLinks(line).filter(match => !match.image);
    if (matches.length === 0)
        return line;
    let out = '';
    let cursor = 0;
    for (let index = 0; index < matches.length; index += 1) {
        const match = matches[index];
        const start = match.start;
        const end = match.end;
        const nextStart = index + 1 < matches.length ? matches[index + 1].start : line.length;
        const label = match.label.trim() === '' ? '链接' : match.label;
        const url = match.url;
        const prefix = line.slice(cursor, start);
        const suffix = line.slice(end, nextStart);
        cursor = nextStart;
        if (url.startsWith('#')) {
            out += prefix + label + suffix;
            continue;
        }
        const standalone = index === 0 && line.slice(0, start).trim() === '' && suffix.trim() === '' && nextStart === line.length;
        const title = standalone && !label.endsWith('：') && !label.endsWith(':') ? label + '：' : label;
        const head = (prefix + title + suffix).replace(/[ \t]+$/, '');
        out += head + '\n' + linkFence(url);
    }
    return out + line.slice(cursor);
}
/** HTML 标签、图片语法和普通链接统一转成卡片可渲染的 Markdown。 */
function htmlToMarkdown(chunk) {
    const out = chunk
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi, (_full, double, single, bare, inner) => {
        const href = (double ?? single ?? bare ?? '').trim();
        const label = inner.replace(/<[^>]+>/g, '').trim();
        return href === '' ? label : '[' + (label === '' ? href : label) + '](' + href + ')';
    })
        .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, (_, level, inner) => htmlHeading(level, inner))
        .replace(/<img\b[^>]*>/gi, tag => htmlImage(tag))
        .replace(/<kbd\b[^>]*>([\s\S]*?)<\/kbd>/gi, (_, inner) => '`' + inner.replace(/`/g, '').trim() + '`')
        .replace(/<mark\b[^>]*>([\s\S]*?)<\/mark>/gi, (_, inner) => '**' + inner.trim() + '**')
        .replace(/<summary\b[^>]*>([\s\S]*?)<\/summary>/gi, (_, inner) => '**' + inner.trim() + '**')
        .replace(/<sup\b[^>]*>([\s\S]*?)<\/sup>/gi, (_, inner) => scriptText(inner, SUP_CHARS))
        .replace(/<sub\b[^>]*>([\s\S]*?)<\/sub>/gi, (_, inner) => scriptText(inner, SUB_CHARS))
        .replace(/<\/?(?:div|p|center)\b[^>]*>/gi, '')
        .replace(/<br\s*\/?>/gi, '\uE200')
        .replace(/<(https?:\/\/[^>\s]+)>/gi, '$1')
        .replace(/<(mailto|tel):([^>\s]+)>/gi, '$2')
        .replace(/<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^>]*)?\/?>/g, '')
        .replace(/\[\^([^\]\n]+)\]/g, (_, id) => '**' + footnoteLabel(id) + '**')
        .replace(/\[!\[([^\]]*)\]\(([^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\)\]\(([^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\)/g, (_, alt, img) => '[' + alt + '](' + img + ')');
    return out.split('\n').map(line => mapOutsideInlineCode(line, part => {
        const images = findMarkdownLinks(part).filter(link => link.image);
        if (images.length === 0)
            return part;
        let result = '';
        let cursor = 0;
        for (const image of images) {
            result += part.slice(cursor, image.start) + '[' + (image.label.trim() === '' ? '图片' : image.label) + '](' + image.url + ')';
            cursor = image.end;
        }
        return result + part.slice(cursor);
    })).join('\n');
}
function mapOutsideFences(text, transform) {
    const lines = text.split('\n');
    const parts = [];
    let chunk = [];
    const flush = () => {
        if (chunk.length === 0)
            return;
        parts.push(transform(chunk.join('\n')));
        chunk = [];
    };
    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        const quotePrefix = /^\s*(?:>\s*)+/.exec(line)?.[0];
        const listPrefix = quotePrefix === undefined ? /^\s*(?:[-*+]|\d+[.)])\s+/.exec(line)?.[0] : undefined;
        const prefix = quotePrefix ?? listPrefix;
        const opening = prefix === undefined ? parseFenceOpen(line) : parseFenceOpen(line.slice(prefix.length));
        if (opening === null) {
            chunk.push(line);
            i += 1;
            continue;
        }
        flush();
        const block = [line];
        i += 1;
        if (quotePrefix !== undefined) {
            while (i < lines.length) {
                const raw = lines[i];
                const qp = /^\s*(?:>\s*)+/.exec(raw)?.[0];
                if (qp === undefined)
                    break;
                block.push(raw);
                i += 1;
                if (isFenceClose(raw.slice(qp.length), opening))
                    break;
            }
        }
        else if (listPrefix !== undefined) {
            while (i < lines.length) {
                const raw = lines[i];
                if (raw.trim() !== '' && !/^\s/.test(raw) && !isFenceClose(raw.trim(), opening))
                    break;
                block.push(raw);
                i += 1;
                if (isFenceClose(raw.trimStart(), opening))
                    break;
            }
        }
        else {
            while (i < lines.length) {
                const raw = lines[i];
                block.push(raw);
                i += 1;
                if (isFenceClose(raw, opening))
                    break;
            }
        }
        parts.push(block.join('\n'));
    }
    flush();
    return parts.join('\n');
}
const LIST_ONLY_URL_RE = /^(\s*(?:[-*+]|\d+[.)])\s+)(?:`(https?:\/\/[^`\n]+)`|(https?:\/\/[A-Za-z0-9\-._~:/?#\[\]@!$&'*+,;=%]+))\s*$/;
function urlLineToFence(line) {
    if (/^\s*\|/.test(line))
        return line;
    const listOnly = LIST_ONLY_URL_RE.exec(line);
    if (listOnly !== null)
        return (listOnly[1] ?? '') + '`' + (listOnly[2] ?? listOnly[3] ?? '') + '`';
    const urlOnly = /^https?:\/\/[A-Za-z0-9\-._~:/?#\[\]@!$&'*+,;=%]+$/;
    const bareRe = /https?:\/\/[A-Za-z0-9\-._~:/?#\[\]@!$&'*+,;=%]+/g;
    const tokens = [];
    let i = 0;
    while (i < line.length) {
        if (line[i] === '`') {
            const span = findCodeSpan(line, i);
            if (span === null) {
                i += backtickRunLength(line, i);
                continue;
            }
            const content = line.slice(span.contentStart, span.contentEnd);
            if (urlOnly.test(content))
                tokens.push({ start: span.start, end: span.end, url: content });
            i = span.end;
            continue;
        }
        let j = i;
        while (j < line.length && line[j] !== '`')
            j += 1;
        const chunk = line.slice(i, j);
        for (const match of chunk.matchAll(bareRe)) {
            const start = i + (match.index ?? 0);
            tokens.push({ start, end: start + match[0].length, url: match[0] });
        }
        i = j;
    }
    if (tokens.length === 0)
        return line;
    let out = '';
    let cursor = 0;
    for (let index = 0; index < tokens.length; index += 1) {
        const token = tokens[index];
        const nextStart = index + 1 < tokens.length ? tokens[index + 1].start : line.length;
        const prefix = line.slice(cursor, token.start);
        const suffix = line.slice(token.end, nextStart);
        const head = (prefix + suffix).replace(/[ \t]+$/, '');
        out += head + '\n' + linkFence(token.url);
        cursor = nextStart;
    }
    return out + line.slice(cursor);
}
const URL_PATTERN = "\\[[^\\]\\n]+\\]\\([^\\n)]*\\)|`https?:\\/\\/[^`\\n]+`|https?:\\/\\/[A-Za-z0-9\\-._~:/?#\\[\\]@!$&'*+,;=%]+";
const URL_SEPARATOR_RE = new RegExp('(' + URL_PATTERN + ')([ \\t]*[、,，;；][ \\t]*)(?=' + URL_PATTERN + ')', 'g');
function stripSeparatorsInLine(line) {
    if (/^\s*\|/.test(line))
        return line;
    const spans = [];
    let i = 0;
    while (i < line.length) {
        if (line[i] !== '`') {
            i += 1;
            continue;
        }
        const span = findCodeSpan(line, i);
        if (span === null) {
            i += backtickRunLength(line, i);
            continue;
        }
        spans.push([span.start, span.end]);
        i = span.end;
    }
    return line.replace(URL_SEPARATOR_RE, (full, left, sep, offset) => {
        const sepPos = offset + left.length + sep.search(/[、,，;；]/);
        if (spans.some(([start, end]) => sepPos >= start && sepPos < end))
            return full;
        return /^https?:\/\//.test(left) || left.startsWith('`') ? left + ' ' : left;
    });
}
function stripUrlSeparators(text) {
    return mapOutsideFences(text, chunk => chunk.split('\n').map(stripSeparatorsInLine).join('\n'));
}
function mathBlocksToCode(text) {
    return mapOutsideFences(text, chunk => chunk.split('\n').map(line => line.trim() === '$$' ? '```' : line).join('\n'));
}
function compactDefinitionLists(text) {
    const blockStart = /^\s*(?:#{1,6}\s|>\s?|\||[-*+]\s+|\d+[.)]\s+|`{3,}|~{3,})/;
    return mapOutsideFences(text, chunk => {
        const lines = chunk.split('\n');
        const out = [];
        let i = 0;
        while (i < lines.length) {
            const term = lines[i];
            if (term.trim() === '' || /^\s*:\s+/.test(term) || blockStart.test(term)) {
                out.push(term);
                i += 1;
                continue;
            }
            const termLines = [term.trim()];
            let j = i + 1;
            while (j < lines.length && lines[j].trim() !== '' && !/^\s*:\s+/.test(lines[j]) && !blockStart.test(lines[j])) {
                termLines.push(lines[j].trim());
                j += 1;
            }
            if (j >= lines.length || !/^\s*:\s+/.test(lines[j])) {
                out.push(term);
                i += 1;
                continue;
            }
            const defs = [];
            while (j < lines.length) {
                const line = lines[j];
                if (/^\s*:\s+/.test(line)) {
                    const defLines = [line.replace(/^\s*:\s+/, '')];
                    j += 1;
                    while (j < lines.length && /^\s{2,}\S/.test(lines[j]) && !/^\s*:\s+/.test(lines[j])) {
                        defLines.push(lines[j].trim());
                        j += 1;
                    }
                    defs.push(defLines);
                    continue;
                }
                break;
            }
            const joined = termLines.join(' ');
            const title = /^\*\*.+\*\*$/.test(joined) ? joined : '**' + joined + '**';
            let first = true;
            for (const defLines of defs) {
                for (const defLine of defLines) {
                    out.push(first ? title + '：' + defLine : defLine);
                    first = false;
                }
            }
            i = j;
        }
        return out.join('\n');
    });
}
function normalizeMarkdown(text, linkBlocks) {
    const math = mathBlocksToCode(text);
    const referenced = resolveReferenceLinks(math);
    const footnoted = mapFootnoteDefinitions(referenced);
    const deflisted = compactDefinitionLists(footnoted);
    const cleaned = linkBlocks ? stripUrlSeparators(deflisted) : deflisted;
    const htmled = mapOutsideCode(cleaned, htmlToMarkdown);
    const decoded = mapOutsideCode(htmled, chunk => chunk.split('\n').map(line => decodeEntities(line)).join('\n'));
    const broken = mapOutsideCode(decoded, chunk => chunk.split('\n').map(line => /^\s*\|/.test(line) ? line : line.replaceAll('\uE200', '\n')).join('\n'));
    const linked = linkBlocks ? mapOutsideCode(broken, chunk => chunk.split('\n').map(linkLineToLinkBlock).join('\n')) : broken;
    const fenced = linkBlocks ? mapOutsideFences(linked, chunk => chunk.split('\n').map(urlLineToFence).join('\n')) : linked;
    return mapOutsideCode(fenced, chunk => chunk.split('\n').map(line => convertEmojiShortcodes(line)).join('\n'));
}
const HTML_TAG_LINE = /^\s*<\/?[A-Za-z][^>]*>\s*$/;
function isHtmlTagParagraph(blocks, from, to) {
    for (let i = from; i <= to; i += 1) {
        const block = blocks[i];
        if (block.kind !== 'text')
            return false;
        const line = block.content.trim();
        if (line !== '' && !HTML_TAG_LINE.test(line))
            return false;
    }
    return true;
}
/** 没有块级 md 结构就整条返回 text；有就返回前面的普通段、中间 md 卡段、后面的普通段。 */
export function splitMarkdownSegments(text) {
    if (text.trim() === '')
        return text === '' ? [] : [{ kind: 'text', content: text }];
    // 先按「链接不当块」认一遍：纯文字、带链接的文字都不该被链接转换升级成卡片。
    const plain = normalizeMarkdown(text, false);
    if (!parseBlocks(plain).some(block => CARD_BLOCKS.has(block.kind)))
        return [{ kind: 'text', content: plain }];
    const blocks = parseBlocks(normalizeMarkdown(text, true));
    const strong = [];
    for (let i = 0; i < blocks.length; i += 1)
        if (CARD_BLOCKS.has(blocks[i].kind))
            strong.push(i);
    if (strong.length === 0)
        return [{ kind: 'text', content: plain }];
    const first = strong[0];
    let last = strong[strong.length - 1];
    // 最后一个 md 块若是标题或分隔线，它后面的普通正文属于这一节，不能切成气泡让标题/分隔线落单。
    if (blocks[last].kind === 'header' || blocks[last].kind === 'divider')
        last = blocks.length - 1;
    // 紧挨在第一个 md 块前的最后一个普通段落（连续非空行）整段当引子，并进同一块卡。
    let start = first;
    let intro = first - 1;
    while (intro >= 0) {
        const block = blocks[intro];
        if (block.kind !== 'text')
            break;
        if (block.content.trim() === '') {
            intro -= 1;
            continue;
        }
        let paraStart = intro;
        while (paraStart > 0) {
            const prev = blocks[paraStart - 1];
            if (prev.kind !== 'text' || prev.content.trim() === '')
                break;
            paraStart -= 1;
        }
        if (isHtmlTagParagraph(blocks, paraStart, intro))
            break;
        start = paraStart;
        break;
    }
    const out = [];
    const pushText = (part) => {
        const content = serialize(part);
        if (content.trim() !== '')
            out.push({ kind: 'text', content });
    };
    pushText(blocks.slice(0, start));
    const card = serialize(blocks.slice(start, last + 1));
    if (card.trim() !== '')
        out.push({ kind: 'card', content: card });
    pushText(blocks.slice(last + 1));
    return out;
}
