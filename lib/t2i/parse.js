export function parseFenceOpen(line) {
    const match = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (match === null)
        return null;
    const run = match[1];
    const info = (match[2] ?? '').trim();
    if (run[0] === '`' && info.includes('`'))
        return null;
    return { char: run[0], length: run.length, info };
}
export function isFenceClose(line, fence) {
    const match = /^\s*(`+|~+)\s*$/.exec(line);
    return match !== null && match[1][0] === fence.char && match[1].length >= fence.length;
}
export function backtickRunLength(text, start) {
    let run = 0;
    while (text[start + run] === '`')
        run += 1;
    return run;
}
/** 从反引号开头找同一长度反引号闭合的代码 span；不跨行。 */
export function findCodeSpan(text, start) {
    if (text[start] !== '`')
        return null;
    const run = backtickRunLength(text, start);
    let j = start + run;
    while (j < text.length && text[j] !== '\n') {
        if (text[j] !== '`') {
            j += 1;
            continue;
        }
        let closeRun = 0;
        while (text[j + closeRun] === '`')
            closeRun += 1;
        if (closeRun === run) {
            return { start, contentStart: start + run, contentEnd: j, end: j + run };
        }
        j += closeRun;
    }
    return null;
}
export function mapOutsideInlineCode(text, transform) {
    let out = '';
    let last = 0;
    let i = 0;
    while (i < text.length) {
        if (text[i] !== '`') {
            i += 1;
            continue;
        }
        const span = findCodeSpan(text, i);
        if (span === null) {
            i += backtickRunLength(text, i);
            continue;
        }
        out += transform(text.slice(last, span.start)) + text.slice(span.start, span.end);
        last = span.end;
        i = span.end;
    }
    return out + transform(text.slice(last));
}
export function literalNToNewlines(text) {
    const convertLine = (line) => {
        let out = '';
        let last = 0;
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
            out += line.slice(last, span.start).replace(/(?<!\\)\\n/g, '\n') + line.slice(span.start, span.end);
            last = span.end;
            i = span.end;
        }
        return out + line.slice(last).replace(/(?<!\\)\\n/g, '\n');
    };
    const lines = text.split('\n');
    const out = [];
    let fence = null;
    let fenceInQuote = false;
    for (const line of lines) {
        if (fence !== null) {
            out.push(line);
            const probe = fenceInQuote ? line.replace(/^\s*(?:>\s*)+/, '') : line;
            if (isFenceClose(probe, fence)) {
                fence = null;
                fenceInQuote = false;
            }
            continue;
        }
        const quotePrefix = /^\s*(?:>\s*)+/.exec(line)?.[0];
        const contentLine = quotePrefix === undefined ? line : line.slice(quotePrefix.length);
        if (/^\s*\|/.test(contentLine)) {
            out.push(line);
            continue;
        }
        const opening = parseFenceOpen(contentLine);
        if (opening !== null) {
            fence = opening;
            fenceInQuote = quotePrefix !== undefined;
            out.push(line);
            continue;
        }
        if (quotePrefix !== undefined) {
            const converted = convertLine(contentLine);
            out.push(quotePrefix + converted.replaceAll('\n', '\n' + quotePrefix));
        }
        else {
            out.push(convertLine(line));
        }
    }
    return out.join('\n');
}
const INLINE_PATTERNS = [
    { pattern: /(?<![0-9A-Za-z*])\*\*\*(?!\*)(?=\S)([\s\S]+?)(?<=\S)\*\*\*(?![0-9A-Za-z*])/g, cls: 'bolditalic' },
    { pattern: /(?<![0-9A-Za-z*])\*\*([\s\S]+?)\*\*(?![0-9A-Za-z*])/g, cls: 'bold' },
    { pattern: /(?<![0-9A-Za-z*])\*(?!\*)(?=\S)([\s\S]+?)(?<=\S)\*(?![0-9A-Za-z*])/g, cls: 'italic' },
    { pattern: /(?<![\p{L}\p{N}])__([\s\S]*?)__(?![\p{L}\p{N}])/gu, cls: 'bold' },
    { pattern: /(?<![\p{L}\p{N}])_(?!_)([\s\S]*?)_(?![\p{L}\p{N}])/gu, cls: 'italic' },
    { pattern: /~~([\s\S]*?)~~/g, cls: 'strike' },
];
const ESCAPABLE = '\\`*_{}[]()#+-.!|~<>:';
const ESCAPE_TO_PLACEHOLDER = new Map();
const PLACEHOLDER_TO_ESCAPE = new Map();
Array.from(ESCAPABLE).forEach((ch, index) => {
    const placeholder = String.fromCharCode(0xE000 + index);
    ESCAPE_TO_PLACEHOLDER.set(ch, placeholder);
    PLACEHOLDER_TO_ESCAPE.set(placeholder, ch);
});
function protectEscapes(line) {
    let out = '';
    let i = 0;
    while (i < line.length) {
        const ch = line[i];
        const next = line[i + 1];
        const placeholder = ch === '\\' && next !== undefined ? ESCAPE_TO_PLACEHOLDER.get(next) : undefined;
        if (placeholder !== undefined) {
            out += placeholder;
            i += 2;
            continue;
        }
        if (ch === '`') {
            const span = findCodeSpan(line, i);
            if (span !== null) {
                out += line.slice(i, span.end);
                i = span.end;
                continue;
            }
            const run = backtickRunLength(line, i);
            out += line.slice(i, i + run);
            i += run;
            continue;
        }
        out += ch;
        i += 1;
    }
    return out;
}
function restoreEscapes(text) {
    return Array.from(text).map(ch => PLACEHOLDER_TO_ESCAPE.get(ch) ?? ch).join('');
}
function protectPrivateUse(line) {
    const used = new Set(Array.from(line));
    const originals = new Map();
    let next = 0xF0000;
    const out = Array.from(line).map(ch => {
        const code = ch.codePointAt(0);
        if (code < 0xE000 || code > 0xE2FF)
            return ch;
        while (next <= 0xFFFFD && used.has(String.fromCodePoint(next)))
            next += 1;
        if (next > 0xFFFFD)
            return ch;
        const sentinel = String.fromCodePoint(next);
        next += 1;
        used.add(sentinel);
        originals.set(sentinel, ch);
        return sentinel;
    }).join('');
    return { line: out, restore: text => Array.from(text).map(ch => originals.get(ch) ?? ch).join('') };
}
function maskCodeSpans(text) {
    let out = '';
    let last = 0;
    let i = 0;
    const codes = [];
    while (i < text.length) {
        if (text[i] !== '`') {
            i += 1;
            continue;
        }
        const span = findCodeSpan(text, i);
        if (span === null) {
            i += backtickRunLength(text, i);
            continue;
        }
        let content = text.slice(span.contentStart, span.contentEnd).replace(/\n/g, ' ');
        if (content.length >= 2 && content.startsWith(' ') && content.endsWith(' ') && content.trim() !== '')
            content = content.slice(1, -1);
        out += text.slice(last, span.start) + String.fromCharCode(0xE100 + codes.length);
        codes.push(content);
        last = span.end;
        i = span.end;
    }
    return { text: out + text.slice(last), codes };
}
function expandInlineCodes(parts, codes) {
    const out = [];
    for (const part of parts) {
        let buf = '';
        for (const ch of part.content) {
            const index = (ch.codePointAt(0) ?? 0) - 0xE100;
            if (index >= 0 && index < codes.length) {
                if (buf !== '') {
                    out.push({ cls: part.cls, content: restoreEscapes(buf) });
                    buf = '';
                }
                out.push({ cls: 'code', content: codes[index] });
            }
            else {
                buf += ch;
            }
        }
        if (buf !== '')
            out.push({ cls: part.cls, content: restoreEscapes(buf) });
    }
    return out;
}
export function parseInline(line) {
    let sourceLine = line;
    let trailing = 0;
    for (let i = sourceLine.length - 1; i >= 0 && sourceLine[i] === '\\'; i -= 1)
        trailing += 1;
    if (trailing % 2 === 1)
        sourceLine = sourceLine.slice(0, -1);
    const privateUse = protectPrivateUse(sourceLine);
    const finish = (parts) => parts.map(part => ({ cls: part.cls, content: privateUse.restore(part.content) }));
    const protectedLine = protectEscapes(privateUse.line);
    const { text: maskedLine, codes } = maskCodeSpans(protectedLine);
    const markers = [];
    const links = [...maskedLine.matchAll(/\[([^\]\n]+)\]\(([^\s)]+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\)/g)];
    for (const link of links) {
        const start = link.index ?? 0;
        markers.push({ start, end: start + link[0].length, text: (link[1] ?? '') + '：' + (link[2] ?? ''), cls: null });
    }
    for (const { pattern, cls } of INLINE_PATTERNS) {
        pattern.lastIndex = 0;
        for (const match of maskedLine.matchAll(pattern)) {
            const start = match.index ?? 0;
            if (links.some(link => start >= (link.index ?? 0) && start < (link.index ?? 0) + link[0].length))
                continue;
            markers.push({ start, end: start + match[0].length, text: match[1] ?? '', cls });
        }
    }
    if (markers.length === 0)
        return finish(expandInlineCodes([{ cls: null, content: restoreEscapes(maskedLine) }], codes));
    markers.sort((a, b) => a.start - b.start || a.end - b.end);
    const out = [];
    let cursor = 0;
    for (const marker of markers) {
        if (marker.start < cursor)
            continue;
        if (marker.start > cursor)
            out.push({ cls: null, content: restoreEscapes(maskedLine.slice(cursor, marker.start)) });
        out.push({ cls: marker.cls, content: restoreEscapes(marker.text) });
        cursor = marker.end;
    }
    if (cursor < maskedLine.length)
        out.push({ cls: null, content: restoreEscapes(maskedLine.slice(cursor)) });
    return finish(expandInlineCodes(out, codes));
}
const TABLE_SEP_RE = /^\s*\|?[\s:|-]+\|?\s*$/;
function isTableSeparator(line) {
    return line.includes('|') && line.includes('-') && TABLE_SEP_RE.test(line);
}
function cellBreaks(cell) {
    return mapOutsideInlineCode(cell, part => part.replace(/<br\s*\/?>/gi, '\n').replace(/\uE200/g, '\n'));
}
export function parseTableRow(line) {
    const s = line.trim();
    let start = s.startsWith('|') ? 1 : 0;
    let end = s.length;
    if (end > start && s[end - 1] === '|') {
        let slashes = 0;
        for (let i = end - 2; i >= start && s[i] === '\\'; i -= 1)
            slashes += 1;
        if (slashes % 2 === 0)
            end -= 1;
    }
    const cells = [];
    let cell = '';
    let i = start;
    while (i < end) {
        const ch = s[i];
        if (ch === '\\') {
            let j = i;
            while (j < end && s[j] === '\\')
                j += 1;
            const count = j - i;
            if (j < end && s[j] === '|' && count % 2 === 1) {
                cell += '\\'.repeat(count - 1) + '|';
                i = j + 1;
                continue;
            }
            cell += '\\'.repeat(count);
            i = j;
            continue;
        }
        if (ch === '|') {
            cells.push(cellBreaks(cell.trim()));
            cell = '';
            i += 1;
            continue;
        }
        cell += ch;
        i += 1;
    }
    cells.push(cellBreaks(cell.trim()));
    return cells;
}
/** 链接块专用围栏标记；只在出站 md 与 t2i 之间传递，不显示为代码语言。 */
export const LINK_BLOCK_INFO = 'ly-link';
function listLevel(indent) {
    return Math.floor(indent.replace(/\t/g, '  ').length / 2);
}
export function parseBlocks(text) {
    const elements = [];
    const lines = text.split('\n');
    let i = 0;
    while (i < lines.length) {
        const line = lines[i].replace(/\s+$/, '');
        const fenceOpening = parseFenceOpen(line);
        if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
            const header = parseTableRow(line);
            const align = parseTableRow(lines[i + 1]).map(cell => {
                const left = cell.startsWith(':');
                const right = cell.endsWith(':');
                return left && right ? 'center' : right ? 'right' : 'left';
            });
            i += 2;
            const rows = [];
            while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '')
                rows.push(parseTableRow(lines[i++]));
            elements.push({ kind: 'table', header, rows, align });
            continue;
        }
        if (line.trim() === '')
            elements.push({ kind: 'text', content: '' });
        else if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line))
            elements.push({ kind: 'divider' });
        else if (/^ {0,3}#{1,6}(?:\s|$)/.test(line)) {
            const heading = /^ {0,3}(#{1,6})(?:\s|$)/.exec(line);
            elements.push({ kind: 'header', content: line.slice(heading[0].length).trim(), level: heading[1].length });
        }
        else if (/^\s*>/.test(line)) {
            const items = [];
            while (i < lines.length) {
                const quoteLine = lines[i].replace(/\s+$/, '');
                const prefix = /^\s*(?:>\s*)+/.exec(quoteLine)?.[0];
                if (prefix === undefined)
                    break;
                items.push({ level: (prefix.match(/>/g) ?? []).length, content: quoteLine.slice(prefix.length).trim() });
                i += 1;
            }
            const first = items[0];
            const alert = first !== undefined && first.level === 1 ? /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/i.exec(first.content) : null;
            if (alert !== null)
                items.shift();
            const alertType = alert === null ? undefined : (alert[1] ?? '').toUpperCase();
            const inner = items.map(item => '> '.repeat(item.level - 1) + item.content).join('\n');
            const children = parseBlocks(inner);
            const content = items.map(item => item.content).join('\n');
            const structured = children.some(child => child.kind === 'quote'
                ? child.children !== undefined || child.alert !== undefined
                : child.kind !== 'text');
            if (structured) {
                elements.push({ kind: 'quote', content, items, alert: alertType, children });
            }
            else {
                elements.push({ kind: 'quote', content, items, alert: alertType });
            }
            continue;
        }
        else if (fenceOpening !== null) {
            const opening = fenceOpening;
            const indent = /^\s*/.exec(line)?.[0]?.length ?? 0;
            const info = opening.info.split(/\s+/)[0] || undefined;
            const linkBlock = info === LINK_BLOCK_INFO;
            const lang = linkBlock ? undefined : info;
            const codeLines = [];
            i += 1;
            while (i < lines.length && !isFenceClose(lines[i], opening)) {
                const rawLine = lines[i];
                codeLines.push(indent > 0 && rawLine.startsWith(' '.repeat(indent)) ? rawLine.slice(indent) : rawLine);
                i += 1;
            }
            i += 1;
            elements.push({ kind: 'code', content: codeLines.join('\n'), lang, ...(linkBlock ? { numbered: false } : {}) });
            continue;
        }
        else {
            const ulMatch = /^(\s*)[-*+]\s+/.exec(line);
            const olMatch = /^(\s*)(\d+)[.)]\s+/.exec(line);
            if (ulMatch !== null) {
                const content = line.slice(ulMatch[0].length);
                const task = /^\[([ xX✓✔√])\](?:\s+(.*))?$/.exec(content);
                if (task !== null)
                    elements.push({ kind: 'list', content: task[2] ?? '', level: listLevel(ulMatch[1]), checked: task[1] !== ' ' });
                else
                    elements.push({ kind: 'list', content, level: listLevel(ulMatch[1]) });
            }
            else if (olMatch !== null)
                elements.push({ kind: 'ordered', content: line.slice(olMatch[0].length), number: Number(olMatch[2]), level: listLevel(olMatch[1]) });
            else
                elements.push({ kind: 'text', content: line });
        }
        i += 1;
    }
    return elements;
}
