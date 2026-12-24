/** 模型常把换行写成字面量 `\n`：转成真换行；行内代码里的 `\n` 换成空格（胶囊不能折行），`\\n` 保持原样。 */
export function literalNToNewlines(text) {
    const held = [];
    const protect = (segment) => {
        held.push(segment.replace(/(?<!\\)\\n/g, ' '));
        return '\x00CODE' + (held.length - 1) + '\x00';
    };
    return text.replace(/`[^`\n]*`/g, protect).replace(/(?<!\\)\\n/g, '\n').replace(/\x00CODE(\d+)\x00/g, (_, index) => held[Number(index)] ?? '');
}
// 顺序有意义：先配对长标记；`__` 按原实现映射成 bold。
// 星号 / 下划线前后看邻字符，避免把 2*3*4、2**10、SELECT *、报告_第一版_终稿 当格式。
const INLINE_PATTERNS = [
    { pattern: /\[([^\]\n]+)\]\(([^\s)]+)\)/g, cls: 'link', text: match => (match[1] ?? '') + '：' + (match[2] ?? '') },
    { pattern: /(?<![0-9A-Za-z*])\*\*([\s\S]+?)\*\*(?![0-9A-Za-z*])/g, cls: 'bold' },
    { pattern: /(?<![0-9A-Za-z*])\*(?!\*)(?=\S)([\s\S]+?)(?<=\S)\*(?![0-9A-Za-z*])/g, cls: 'italic' },
    { pattern: /(?<![\p{L}\p{N}])__([\s\S]*?)__(?![\p{L}\p{N}])/gu, cls: 'bold' },
    { pattern: /(?<![\p{L}\p{N}])_(?!_)([\s\S]*?)_(?![\p{L}\p{N}])/gu, cls: 'italic' },
    { pattern: /~~([\s\S]*?)~~/g, cls: 'strike' },
    { pattern: /`([^`\n]*)`/g, cls: 'code' },
];
/** 行内样式 → 分段；重叠时保留最外层（先按起点、再按终点排序后取不重叠）。 */
export function parseInline(line) {
    const markers = [];
    const linkPattern = INLINE_PATTERNS[0].pattern;
    linkPattern.lastIndex = 0;
    const links = [...line.matchAll(linkPattern)];
    for (const { pattern, cls, text } of INLINE_PATTERNS) {
        pattern.lastIndex = 0;
        for (const match of line.matchAll(pattern)) {
            const start = match.index ?? 0;
            if (cls !== 'link' && links.some(link => start >= (link.index ?? 0) && start < (link.index ?? 0) + link[0].length))
                continue;
            markers.push({ start, end: start + match[0].length, text: text !== undefined ? text(match) : (match[1] ?? ''), cls });
        }
    }
    if (markers.length === 0)
        return [{ cls: null, content: line }];
    markers.sort((a, b) => a.start - b.start || a.end - b.end);
    const out = [];
    let cursor = 0;
    for (const marker of markers) {
        if (marker.start < cursor)
            continue;
        if (marker.start > cursor)
            out.push({ cls: null, content: line.slice(cursor, marker.start) });
        out.push({ cls: marker.cls, content: marker.text });
        cursor = marker.end;
    }
    if (cursor < line.length)
        out.push({ cls: null, content: line.slice(cursor) });
    return out;
}
const TABLE_SEP_RE = /^\s*\|?[\s:|-]+\|?\s*$/;
function isTableSeparator(line) {
    return line.includes('|') && line.includes('-') && TABLE_SEP_RE.test(line);
}
export function parseTableRow(line) {
    let s = line.trim();
    if (s.startsWith('|'))
        s = s.slice(1);
    if (s.endsWith('|'))
        s = s.slice(0, -1);
    return s.split('|').map(cell => cell.trim());
}
/** 逐行识别块级元素；表格只在「下一行是分隔行」时成立，否则当普通文本。 */
export function parseBlocks(text) {
    const elements = [];
    const lines = text.split('\n');
    let i = 0;
    while (i < lines.length) {
        const line = lines[i].replace(/\s+$/, '');
        if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
            const header = parseTableRow(line);
            i += 2;
            const rows = [];
            while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '')
                rows.push(parseTableRow(lines[i++]));
            elements.push({ kind: 'table', header, rows });
            continue;
        }
        if (line.trim() === '')
            elements.push({ kind: 'text', content: '' });
        else if (line.startsWith('#')) {
            let level = 0;
            while (level < line.length && line[level] === '#')
                level += 1;
            elements.push({ kind: 'header', content: line.slice(level).trim(), level: Math.min(level, 6) });
        }
        else if (line.startsWith('>'))
            elements.push({ kind: 'quote', content: line.replace(/^>+/, '').trim() });
        else if (line.startsWith('```')) {
            const codeLines = [];
            i += 1;
            while (i < lines.length && !lines[i].startsWith('```'))
                codeLines.push(lines[i++]);
            i += 1;
            elements.push({ kind: 'code', content: codeLines.join('\n') });
            continue;
        }
        else if (/^\s*[-*+]\s+/.test(line))
            elements.push({ kind: 'list', content: line.replace(/^\s*[-*+]\s+/, '') });
        else {
            const olMatch = /^\s*(\d+)[.)]\s+/.exec(line);
            if (olMatch !== null)
                elements.push({ kind: 'ordered', content: line.slice(olMatch[0].length), number: Number(olMatch[1]) });
            else
                elements.push({ kind: 'text', content: line });
        }
        i += 1;
    }
    return elements;
}
