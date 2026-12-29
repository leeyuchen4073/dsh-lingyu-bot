import { parseInline } from './parse.js';
export function codeFontSize(fullSize) {
    return Math.max(12, Math.floor(fullSize * 0.85));
}
export function textWidth(source, text, size) {
    return sumWidth(text, ch => source.width(ch, size, false));
}
export function codeWidth(source, text, size) {
    return sumWidth(text, ch => source.width(ch, size, true));
}
const STYLE_PAD = { bold: 1, italic: 8, bolditalic: 9, strike: 0, code: 14 };
export function segWidth(part, source, size) {
    if (part.cls === null)
        return textWidth(source, part.content, size);
    const base = part.cls === 'code' ? codeWidth(source, part.content, size) : textWidth(source, part.content, size);
    return base + STYLE_PAD[part.cls];
}
export const HEAD_BANNED = new Set('，。：；！？、）」』】》〉﹂〕%‰℃:;!?.,…—・·');
export function splitToFit(text, maxWidth, width) {
    if (text === '')
        return [];
    const lines = [];
    let cur = '';
    let curW = 0;
    let lastSpace = -1;
    for (const ch of text) {
        const w = width(ch);
        if (cur !== '' && curW + w > maxWidth) {
            if (HEAD_BANNED.has(ch)) {
                const curChars = Array.from(cur);
                const prev = curChars.length > 1 ? curChars[curChars.length - 1] : undefined;
                if (prev !== undefined && !HEAD_BANNED.has(prev) && prev !== ' ') {
                    lines.push(curChars.slice(0, -1).join(''));
                    cur = prev + ch;
                    curW = width(prev) + w;
                    lastSpace = -1;
                    continue;
                }
                cur += ch;
                curW += w;
                continue;
            }
            if (lastSpace > 0) {
                const head = cur.slice(0, lastSpace);
                const tail = cur.slice(lastSpace + 1);
                const newW = sumWidth(tail, width) + w;
                const cjkTail = Array.from(tail).some(c => c.codePointAt(0) >= 0x2E80);
                if (head !== '' && newW <= maxWidth && !cjkTail) {
                    lines.push(head);
                    cur = tail + ch;
                    curW = newW;
                    lastSpace = cur.lastIndexOf(' ');
                    continue;
                }
            }
            lines.push(cur);
            cur = ch;
            curW = w;
            lastSpace = -1;
        }
        else {
            cur += ch;
            curW += w;
            if (ch === ' ')
                lastSpace = cur.length - 1;
        }
    }
    if (cur !== '')
        lines.push(cur);
    return lines;
}
function sumWidth(text, width) {
    let total = 0;
    for (const ch of text)
        total += width(ch);
    return total;
}
export function splitInlineLines(parts, maxWidth, source, size) {
    const lines = [[]];
    let curW = 0;
    const push = (part) => {
        const line = lines[lines.length - 1];
        const last = line[line.length - 1];
        if (last !== undefined && last.cls === part.cls)
            last.content += part.content;
        else
            line.push({ cls: part.cls, content: part.content });
    };
    for (const part of parts) {
        let content = part.content.replaceAll('\n', ' ');
        if (content === '')
            continue;
        const reserve = part.cls === null ? 0 : STYLE_PAD[part.cls];
        const widthFn = (ch) => source.width(ch, size, part.cls === 'code');
        if (lines[lines.length - 1].length > 0) {
            const room = maxWidth - curW - reserve;
            if (room > 0) {
                const head = splitToFit(content, room, widthFn)[0] ?? '';
                if (head !== '') {
                    const headPart = { cls: part.cls, content: head };
                    const headW = segWidth(headPart, source, size);
                    if (curW + headW <= maxWidth) {
                        push(headPart);
                        curW += headW;
                        content = content.slice(head.length);
                    }
                }
            }
            if (content === '')
                continue;
            if (lines[lines.length - 1].length > 0) {
                lines.push([]);
                curW = 0;
            }
        }
        for (const seg of splitToFit(content, maxWidth - reserve, widthFn)) {
            const segPart = { cls: part.cls, content: seg };
            const w = segWidth(segPart, source, size);
            if (lines[lines.length - 1].length > 0 && curW + w > maxWidth) {
                lines.push([]);
                curW = 0;
            }
            push(segPart);
            curW += w;
        }
    }
    return lines.filter(line => line.length > 0);
}
export function headerFontSize(level) {
    return 42 - (level - 1) * 4;
}
export function inlineLines(content, ctx, budget, size = ctx.size) {
    return splitInlineLines(parseInline(content), budget, ctx.widthSource, size);
}
export function codeLinesWithNumbers(content, ctx) {
    const out = [];
    for (const [index, line] of content.split('\n').entries()) {
        const fitted = splitToFit(line, ctx.width - 40, ch => ctx.widthSource.width(ch, ctx.size, true));
        const visual = fitted.length > 0 ? fitted : [''];
        for (const [visualIndex, text] of visual.entries())
            out.push({ text, number: visualIndex === 0 ? index + 1 : undefined });
    }
    return out;
}
export function codeLines(content, ctx) {
    return codeLinesWithNumbers(content, ctx).map(line => line.text);
}
export const TABLE_MARGIN_X = 10;
export const TABLE_COL_GAP = 4;
export const TABLE_PAD_X = 10;
export const TABLE_CELL_PAD_Y = 6;
export const TABLE_LINE_STEP = 14;
function blockChars(el) {
    if (el.kind === 'divider')
        return 0;
    if (el.kind === 'table')
        return [...el.header, ...el.rows.flat()].reduce((sum, cell) => sum + cell.length, 0);
    if (el.kind === 'quote' && el.children !== undefined)
        return el.children.reduce((sum, child) => sum + blockChars(child), 0);
    if (el.kind === 'quote' && el.items !== undefined)
        return el.items.reduce((sum, item) => sum + item.content.length, 0);
    return el.content.length;
}
export function tableLayout(el, ctx) {
    const { width, size, widthSource } = ctx;
    const nCols = Math.max(el.header.length, ...el.rows.map(row => row.length), 1);
    const avail = width - 30 - TABLE_COL_GAP * (nCols - 1);
    const rows = [el.header, ...el.rows].map(row => [...row, ...Array(Math.max(0, nCols - row.length)).fill('')]);
    const aligns = Array.from({ length: nCols }, (_, ci) => el.align?.[ci] ?? 'left');
    let colWidths = Array.from({ length: nCols }, (_, ci) => {
        let maxW = 0;
        for (const row of rows) {
            for (const line of (row[ci] ?? '').trim().split('\n')) {
                let w = 0;
                for (const part of parseInline(line))
                    w += segWidth(part, widthSource, size);
                if (w > maxW)
                    maxW = w;
            }
        }
        return Math.floor(maxW) + TABLE_PAD_X * 2;
    });
    const natural = colWidths.reduce((a, b) => a + b, 0);
    if (natural > avail) {
        colWidths = colWidths.map(w => Math.max(30, Math.floor((w * avail) / natural)));
        let over = colWidths.reduce((a, b) => a + b, 0) - avail;
        for (const { index } of colWidths.map((w, index) => ({ w, index })).sort((a, b) => b.w - a.w)) {
            if (over <= 0)
                break;
            const cut = Math.min(over, Math.max(0, (colWidths[index] ?? 0) - 30));
            colWidths[index] = (colWidths[index] ?? 0) - cut;
            over -= cut;
        }
    }
    const current = colWidths.reduce((a, b) => a + b, 0);
    if (current < avail) {
        const extra = avail - current;
        const per = Math.floor(extra / nCols);
        colWidths = colWidths.map(w => w + per);
        colWidths[nCols - 1] += extra - per * nCols;
    }
    const cellLines = rows.map(row => Array.from({ length: nCols }, (_, ci) => (row[ci] ?? '').trim().split('\n').flatMap(line => splitInlineLines(parseInline(line), Math.max(1, (colWidths[ci] ?? 0) - TABLE_PAD_X * 2), widthSource, size))));
    const rowHeights = cellLines.map(rowLines => {
        const maxLines = Math.max(...rowLines.map(lines => lines.length), 1);
        return maxLines * (size + TABLE_LINE_STEP) + TABLE_CELL_PAD_Y * 2;
    });
    return {
        colWidths,
        cellLines,
        rowHeights,
        nCols,
        aligns,
        width: colWidths.reduce((a, b) => a + b, 0) + TABLE_COL_GAP * (nCols - 1),
        height: rowHeights.reduce((a, b) => a + b, 0) + TABLE_MARGIN_X * 2,
    };
}
export const LIST_TEXT_INDENT = 38;
export const ORDERED_TEXT_INDENT = 46;
export const LIST_RIGHT_PAD = 20;
export const LIST_NEST_INDENT = 32;
export const QUOTE_INDENT = 18;
export function layoutBlock(el, ctx) {
    const chars = blockChars(el);
    switch (el.kind) {
        case 'text': {
            const blank = el.content.trim() === '';
            if (blank)
                return { kind: 'text', height: 10, chars, blank, lines: [] };
            const lines = inlineLines(el.content, ctx, ctx.width - 20);
            return { kind: 'text', height: lines.length * (ctx.size + 12), chars, blank, lines };
        }
        case 'header': {
            const size = headerFontSize(el.level);
            const lines = inlineLines(el.content, ctx, ctx.width - 20, size);
            return { kind: 'header', size, lines, chars, height: Math.max(1, lines.length) * (size + 12) + 20 };
        }
        case 'quote': {
            if (el.children !== undefined) {
                const childCtx = { ...ctx, width: ctx.width - 15 };
                const children = el.children.map(child => layoutBlock(child, childCtx));
                return { kind: 'quote', items: [], alert: el.alert, children, chars, height: children.reduce((sum, child) => sum + child.height, 0) + 12 };
            }
            const source = el.items ?? [{ level: el.level ?? 1, content: el.content }];
            const items = source.map(item => {
                const level = Math.max(1, item.level);
                if (item.content.trim() === '')
                    return { level, lines: [], height: 10 };
                const lines = inlineLines(item.content, ctx, ctx.width - 35 - (level - 1) * QUOTE_INDENT);
                return { level, lines, height: lines.length * (ctx.size + 10) };
            });
            return { kind: 'quote', items, chars, height: items.reduce((sum, item) => sum + item.height, 0) + 12, alert: el.alert };
        }
        case 'list': {
            const level = el.level ?? 0;
            const lines = inlineLines(el.content, ctx, ctx.width - LIST_TEXT_INDENT - LIST_RIGHT_PAD - level * LIST_NEST_INDENT);
            return { kind: 'list', level, lines, chars, checked: el.checked, height: lines.length * (ctx.size + 10) + 16 };
        }
        case 'ordered': {
            const level = el.level ?? 0;
            const lines = inlineLines(el.content, ctx, ctx.width - ORDERED_TEXT_INDENT - LIST_RIGHT_PAD - level * LIST_NEST_INDENT);
            return { kind: 'ordered', level, number: el.number, lines, chars, height: lines.length * (ctx.size + 10) + 16 };
        }
        case 'code': {
            const lang = el.lang;
            const numbered = el.numbered !== false;
            if (el.content.trim() === '')
                return { kind: 'code', lines: [], chars, height: 40, lang, numbered };
            const box = { ...ctx, width: ctx.width - 30 };
            const lines = numbered
                ? codeLinesWithNumbers(el.content, box)
                : codeLines(el.content, box).map(text => ({ text }));
            return { kind: 'code', lines, chars, height: lines.length * (ctx.size + 4) + 40 + (lang !== undefined ? 14 : 0), lang, numbered };
        }
        case 'table': {
            const layout = tableLayout(el, ctx);
            return { kind: 'table', layout, chars, height: layout.height };
        }
        case 'divider':
            return { kind: 'divider', chars, height: 28 };
    }
}
export function elementHeight(el, ctx) {
    return layoutBlock(el, ctx).height;
}
