/**
 * t2i 的测量与布局：字符宽度、断行、块高、表格列宽。纯函数 + 注入的宽度源（无 canvas），
 * 与 render 共用同一套尺寸常量，保证「量出来多宽就画多宽」。
 */
import { parseInline } from './parse.js';
/** 行内代码与代码块里的 CJK / emoji 用 0.85 倍字号；下界 12 防小字被缩没。 */
export function codeFontSize(fullSize) {
    return Math.max(12, Math.floor(fullSize * 0.85));
}
export function textWidth(source, text, size) {
    let total = 0;
    for (const ch of text)
        total += source.width(ch, size, false);
    return total;
}
export function codeWidth(source, text, size) {
    let total = 0;
    for (const ch of text)
        total += source.width(ch, size, true);
    return total;
}
// 样式额外宽度必须计入换行预算：bold 重描 +1px，italic 倾斜外伸 +8px，code 胶囊左右各 6px + 2px 间隔。
export function segWidth(part, source, size) {
    if (part.cls === 'code')
        return codeWidth(source, part.content, size) + 14;
    if (part.cls === 'bold')
        return textWidth(source, part.content, size) + 1;
    if (part.cls === 'italic')
        return textWidth(source, part.content, size) + 8;
    return textWidth(source, part.content, size);
}
/** 不允许落在行首的标点（中文排版避头规则）。 */
export const HEAD_BANNED = new Set('，。：；！？、）」』】》〉》」』﹂〕%‰℃:;!?.,…—・·');
/** 按宽度贪心断行：优先在空格处断；标点不能当行首，必要时把前一个字一起带下去。 */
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
                const prev = cur[cur.length - 1];
                if (prev !== undefined && !HEAD_BANNED.has(prev) && prev !== ' ') {
                    lines.push(cur.slice(0, -1));
                    cur = prev + ch;
                    curW = width(prev) + w;
                    lastSpace = -1;
                    continue;
                }
                // 连续标点 / 空格尾巴：折不下也并进当前行，略超一点比标点掉行首好。
                cur += ch;
                curW += w;
                continue;
            }
            if (lastSpace > 0) {
                const head = cur.slice(0, lastSpace);
                const tail = cur.slice(lastSpace + 1);
                const newW = sumWidth(tail, width) + w;
                if (head !== '' && newW <= maxWidth) {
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
/** 把一段行内分段拆成多行；带样式的分段整体换行，跨分段时标点可从行尾折回上一行。 */
export function splitInlineLines(parts, maxWidth, source, size) {
    const lines = [[]];
    let curW = 0;
    for (const part of parts) {
        const content = part.content.replaceAll('\n', ' ');
        if (content === '')
            continue;
        const reserve = part.cls === 'code' ? 14 : part.cls === 'italic' ? 8 : part.cls === 'bold' ? 1 : 0;
        const widthFn = (ch) => source.width(ch, size, part.cls === 'code');
        for (const seg of splitToFit(content, maxWidth - reserve, widthFn)) {
            const segPart = { cls: part.cls, content: seg };
            const w = segWidth(segPart, source, size);
            if (lines[lines.length - 1].length > 0 && curW + w > maxWidth) {
                if (part.cls === null && seg.length > 0 && HEAD_BANNED.has(seg[0])) {
                    let i = 0;
                    while (i < seg.length && HEAD_BANNED.has(seg[i]))
                        i += 1;
                    const punct = seg.slice(0, i);
                    const rest = seg.slice(i);
                    if (punct !== '') {
                        lines[lines.length - 1].push({ cls: null, content: punct });
                        curW += textWidth(source, punct, size);
                    }
                    if (rest !== '') {
                        lines.push([]);
                        curW = 0;
                        lines[lines.length - 1].push({ cls: null, content: rest });
                        curW += textWidth(source, rest, size);
                    }
                    continue;
                }
                lines.push([]);
                curW = 0;
            }
            lines[lines.length - 1].push(segPart);
            curW += w;
        }
    }
    // 相邻同类分段合并（长 code 重新粘成一个胶囊，避免每行一个边框）。
    return lines
        .map(line => line.reduce((merged, part) => {
        const last = merged[merged.length - 1];
        if (last !== undefined && last.cls === part.cls)
            merged[merged.length - 1] = { cls: part.cls, content: last.content + part.content };
        else
            merged.push(part);
        return merged;
    }, []))
        .filter(line => line.length > 0);
}
export function headerFontSize(level) {
    return 42 - (level - 1) * 4;
}
export function inlineLines(content, ctx, budget, size = ctx.size) {
    return splitInlineLines(parseInline(content), budget, ctx.widthSource, size);
}
/** 代码块按固定列宽折行（左右各留 15px 内边距 + 10px 外缩进 → 预算 width-40）。 */
export function codeLines(content, ctx) {
    const out = [];
    for (const line of content.split('\n')) {
        out.push(...splitToFit(line, ctx.width - 40, ch => ctx.widthSource.width(ch, ctx.size, true)));
    }
    return out;
}
export const TABLE_MARGIN_X = 10;
export const TABLE_COL_GAP = 4;
export const TABLE_PAD_X = 10;
export const TABLE_CELL_PAD_Y = 6;
export const TABLE_LINE_STEP = 14;
/** 表格：先量不折行的自然列宽，超预算按比例压缩（短列保底 30），不足预算均摊撑满卡片宽。 */
export function tableLayout(el, ctx) {
    const { width, size, widthSource } = ctx;
    const nCols = Math.max(el.header.length, ...el.rows.map(row => row.length), 1);
    // 正文 x=10，表格再缩进 10、右侧留 10 → 表格可用宽 width-30。
    const avail = width - 30 - TABLE_COL_GAP * (nCols - 1);
    const rows = [el.header, ...el.rows].map(row => [...row, ...Array(Math.max(0, nCols - row.length)).fill('')]);
    let colWidths = Array.from({ length: nCols }, (_, ci) => {
        let maxW = 0;
        for (const row of rows) {
            let w = 0;
            for (const part of parseInline((row[ci] ?? '').trim()))
                w += segWidth(part, widthSource, size);
            if (w > maxW)
                maxW = w;
        }
        return Math.floor(maxW) + TABLE_PAD_X * 2;
    });
    const natural = colWidths.reduce((a, b) => a + b, 0);
    if (natural > avail) {
        colWidths = colWidths.map(w => Math.max(30, Math.floor((w * avail) / natural)));
        // 保底 30 可能把总量顶超预算：从最宽列继续扣，宽列至少留 60；再超就交给卡片右缘裁剪。
        let over = colWidths.reduce((a, b) => a + b, 0) - avail;
        for (const { index } of colWidths.map((w, index) => ({ w, index })).sort((a, b) => b.w - a.w)) {
            if (over <= 0)
                break;
            const cut = Math.min(over, Math.max(0, (colWidths[index] ?? 0) - 60));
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
    const cellLines = rows.map(row => Array.from({ length: nCols }, (_, ci) => splitInlineLines(parseInline((row[ci] ?? '').trim()), Math.max(20, (colWidths[ci] ?? 0) - TABLE_PAD_X * 2), widthSource, size)));
    const rowHeights = cellLines.map(rowLines => {
        const maxLines = Math.max(...rowLines.map(lines => lines.length), 1);
        return maxLines * (size + TABLE_LINE_STEP) + TABLE_CELL_PAD_Y * 2;
    });
    return {
        colWidths,
        cellLines,
        rowHeights,
        nCols,
        width: colWidths.reduce((a, b) => a + b, 0) + TABLE_COL_GAP * (nCols - 1),
        height: rowHeights.reduce((a, b) => a + b, 0) + TABLE_MARGIN_X * 2,
    };
}
/** 块高（paintCard 用它算总高；render 必须逐项走同样的预算，两边常量共用）。 */
export function elementHeight(el, ctx) {
    switch (el.kind) {
        case 'text':
            if (el.content.trim() === '')
                return 10;
            return inlineLines(el.content, ctx, ctx.width - 20).length * (ctx.size + 12);
        case 'header': {
            const headerSize = headerFontSize(el.level);
            const lines = inlineLines(el.content, ctx, ctx.width - 20, headerSize);
            return Math.max(1, lines.length) * (headerSize + 12) + 20;
        }
        case 'quote':
            return inlineLines(el.content, ctx, ctx.width - 35).length * (ctx.size + 10) + 12;
        case 'list':
            return inlineLines(el.content, ctx, ctx.width - 45).length * (ctx.size + 10) + 16;
        case 'ordered':
            return inlineLines(el.content, ctx, ctx.width - 55).length * (ctx.size + 10) + 16;
        case 'code':
            if (el.content.trim() === '')
                return 40;
            return codeLines(el.content, ctx).length * (ctx.size + 4) + 40;
        case 'table':
            return tableLayout(el, ctx).height;
    }
}
