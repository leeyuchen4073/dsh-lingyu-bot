import { classifyChar } from './fonts.js';
import { TABLE_CELL_PAD_Y, TABLE_COL_GAP, TABLE_LINE_STEP, TABLE_MARGIN_X, codeFontSize, codeLines, codeWidth, elementHeight, headerFontSize, inlineLines, segWidth, tableLayout, textWidth, } from './layout.js';
import { literalNToNewlines, parseBlocks } from './parse.js';
export const CARD_WIDTH = 800;
export const BODY_FONT_SIZE = 26;
const TOPBAR_H = 82;
const TOPBAR_RECT_H = 72;
const FOOTER_H = 40;
const FOOTER_FONT_SIZE = 20;
const TITLE_FONT_SIZE = 52;
// 右缘保护：裁到 x<791，让右缘 x=790 的 1px 表格线完整保留，同时任何排版溢出都止在卡片内。
const CLIP_WIDTH = CARD_WIDTH - 9;
// 超高卡片会长时间占住事件循环、且图片几乎必然超出出站大小限制；超过就直接失败让上层回退文本（正常 6000 字约 8.7k 高）。
const MAX_CARD_HEIGHT = 20_000;
export const COLORS = {
    topbar: '#2196f3',
    titleLine: '#e6e6e6',
    quote: '#b4b4b4',
    codeBlockBg: '#f0f0f0',
    codeCapsuleBg: '#eef1f8',
    codeCapsuleOutline: '#ced7eb',
    codeCapsuleText: '#2f4882',
    tableHeaderBg: '#f0f0f0',
    tableAltRowBg: '#f8f8f8',
    tableGrid: '#d2d2d2',
    footerGrey: '#828282',
    footerBrand: '#002fa7',
    ink: '#000000',
    white: '#ffffff',
};
/** 画布薄封装：只暴露渲染需要的绘制原语；构造时铺白底并裁掉右缘越界区。 */
export class CardPainter {
    font;
    canvas;
    ctx;
    constructor(canvasApi, width, height, font) {
        this.font = font;
        this.canvas = canvasApi.createCanvas(width, height);
        this.ctx = this.canvas.getContext('2d');
        this.ctx.fillStyle = COLORS.white;
        this.ctx.fillRect(0, 0, width, height);
        this.ctx.textAlign = 'left';
        this.ctx.beginPath();
        this.ctx.rect(0, 0, Math.min(width, CLIP_WIDTH), height);
        this.ctx.clip();
    }
    toPng() { return this.canvas.toBuffer('image/png'); }
    fillRect(x, y, w, h, fill) {
        this.ctx.fillStyle = fill;
        this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    }
    roundRect(x, y, w, h, radius, fill, stroke) {
        this.ctx.beginPath();
        this.ctx.roundRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h), radius);
        if (fill !== undefined) {
            this.ctx.fillStyle = fill;
            this.ctx.fill();
        }
        if (stroke !== undefined) {
            this.ctx.strokeStyle = stroke;
            this.ctx.lineWidth = 1;
            this.ctx.stroke();
        }
    }
    /** 斜体用 0.2 的水平错切模拟，起点平移到 (dx, dy)。 */
    withTransform(dx, dy, draw) {
        this.ctx.save();
        this.ctx.transform(1, 0.2, 0, 1, dx, dy);
        draw();
        this.ctx.restore();
    }
    line(x1, y1, x2, y2, color, width = 1) {
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = width;
        this.ctx.beginPath();
        this.ctx.moveTo(Math.round(x1), Math.round(y1));
        this.ctx.lineTo(Math.round(x2), Math.round(y2));
        this.ctx.stroke();
    }
    drawRun(text, x, y, family, size, fill, dy = 0) {
        this.ctx.font = size + 'px "' + family + '"';
        this.ctx.fillStyle = fill;
        this.ctx.textBaseline = 'alphabetic';
        this.ctx.fillText(text, x, y + dy + this.font.ascent(family, size));
    }
    runWidth(text, family, size) {
        let total = 0;
        for (const ch of text)
            total += this.font.charWidth(ch, family, size);
        return total;
    }
    /**
     * 按字符类选字体并成组绘制：正文里 ASCII 与 CJK 共用 CJK 字体；代码里 ASCII 走等宽、
     * CJK / emoji 缩到 0.85 倍并下沉。家族 / 字号 / 回退必须与 FontManager.width 完全一致。
     */
    drawRuns(text, x, y, size, fill, code, skipEmoji = false) {
        const chars = Array.from(text);
        const codeSize = codeFontSize(size);
        const cjkDy = Math.floor((size - codeSize) / 2);
        const cjk = this.font.familyFor('cjk') ?? '';
        const emojiFamily = this.font.familyFor('emoji');
        const styleOf = (cls) => {
            const runSize = code && cls !== 'ascii' ? codeSize : size;
            if (cls === 'emoji')
                return { family: emojiFamily ?? cjk, runSize, dy: code ? cjkDy : 0 };
            if (!code)
                return { family: cjk, runSize, dy: 0 };
            return cls === 'ascii'
                ? { family: this.font.codeFamilyFor('ascii') ?? cjk, runSize, dy: 1 }
                : { family: cjk, runSize, dy: cjkDy };
        };
        let cx = x;
        let i = 0;
        while (i < chars.length) {
            const cls = classifyChar(chars[i]);
            if (cls === 'zwj') {
                i += 1;
                continue;
            }
            const style = styleOf(cls);
            if (cls === 'emoji') {
                if (!skipEmoji)
                    this.drawRun(chars[i], cx, y, style.family, style.runSize, fill, style.dy);
                cx += emojiFamily !== undefined
                    ? this.font.emojiWidth(style.runSize)
                    : this.font.charWidth(chars[i], style.family, style.runSize);
                i += 1;
                continue;
            }
            let j = i + 1;
            while (j < chars.length) {
                const next = classifyChar(chars[j]);
                if (next === 'zwj' || next === 'emoji')
                    break;
                const nextStyle = styleOf(next);
                if (nextStyle.family !== style.family || nextStyle.runSize !== style.runSize || nextStyle.dy !== style.dy)
                    break;
                j += 1;
            }
            const run = chars.slice(i, j).join('');
            this.drawRun(run, cx, y, style.family, style.runSize, fill, style.dy);
            cx += this.runWidth(run, style.family, style.runSize);
            i = j;
        }
        return cx;
    }
}
function renderInlineParts(card, x, y, parts, size, fill, ctx) {
    let cx = x;
    for (const part of parts) {
        switch (part.cls) {
            case null:
                card.drawRuns(part.content, cx, y, size, fill, false);
                cx += textWidth(ctx.widthSource, part.content, size);
                break;
            case 'bold': {
                // 重描一遍做粗体；第二遍跳过 emoji，避免彩色字形被叠糊。
                card.drawRuns(part.content, cx, y, size, fill, false);
                card.drawRuns(part.content, cx + 1, y, size, fill, false, true);
                cx += textWidth(ctx.widthSource, part.content, size) + 1;
                break;
            }
            case 'italic': {
                const w = textWidth(ctx.widthSource, part.content, size);
                card.withTransform(cx, y, () => card.drawRuns(part.content, 0, 0, size, fill, false));
                cx += w + 8;
                break;
            }
            case 'strike': {
                const w = textWidth(ctx.widthSource, part.content, size);
                card.drawRuns(part.content, cx, y, size, fill, false);
                card.line(cx, y + Math.floor(size / 2), cx + w, y + Math.floor(size / 2), fill);
                cx += w;
                break;
            }
            case 'code': {
                const w = codeWidth(ctx.widthSource, part.content, size);
                const padX = 6;
                const padY = 5;
                card.roundRect(cx, y + 1, w + padX * 2, size + padY * 2 + 1, 6, COLORS.codeCapsuleBg, COLORS.codeCapsuleOutline);
                card.drawRuns(part.content, cx + padX, y + padY + 3, size, COLORS.codeCapsuleText, true);
                cx += w + padX * 2 + 2;
                break;
            }
        }
    }
    return cx;
}
function renderList(card, marker, content, ctx, x, y, indent, budget) {
    const lines = inlineLines(content, ctx, budget);
    y += 8;
    card.drawRuns(marker, x + 5, y, ctx.size, COLORS.ink, false);
    let ty = y;
    for (const line of lines) {
        renderInlineParts(card, x + indent, ty, line, ctx.size, COLORS.ink, ctx);
        ty += ctx.size + 10;
    }
    return ty + 8;
}
function renderTable(card, layout, ctx, x, y) {
    const tableX = x + TABLE_MARGIN_X;
    let cy = y + TABLE_MARGIN_X;
    for (let ri = 0; ri < layout.cellLines.length; ri += 1) {
        const rowLines = layout.cellLines[ri] ?? [];
        const rowH = layout.rowHeights[ri] ?? 0;
        if (ri === 0)
            card.fillRect(tableX, cy, layout.width, rowH, COLORS.tableHeaderBg);
        else if (ri % 2 === 0)
            card.fillRect(tableX, cy, layout.width, rowH, COLORS.tableAltRowBg);
        let hx = tableX;
        for (let ci = 0; ci < layout.nCols; ci += 1) {
            const cw = layout.colWidths[ci] ?? 0;
            let ty = cy + TABLE_CELL_PAD_Y;
            for (const line of rowLines[ci] ?? []) {
                const lineW = line.reduce((acc, part) => acc + segWidth(part, ctx.widthSource, ctx.size), 0);
                renderInlineParts(card, hx + (cw - lineW) / 2, ty, line, ctx.size, COLORS.ink, ctx);
                ty += ctx.size + TABLE_LINE_STEP;
            }
            hx += cw + TABLE_COL_GAP;
        }
        cy += rowH;
    }
    let hx = tableX;
    for (const cw of layout.colWidths) {
        card.line(hx, y + TABLE_MARGIN_X, hx, cy, COLORS.tableGrid);
        hx += cw + TABLE_COL_GAP;
    }
    card.line(tableX + layout.width, y + TABLE_MARGIN_X, tableX + layout.width, cy, COLORS.tableGrid);
    card.line(tableX, cy, tableX + layout.width, cy, COLORS.tableGrid);
    return cy + TABLE_MARGIN_X;
}
/** 画一个块元素；返回值与 elementHeight 的预算逐项一致。 */
export function renderElement(card, el, ctx, x, y) {
    switch (el.kind) {
        case 'text': {
            if (el.content.trim() === '')
                return y + 10;
            for (const line of inlineLines(el.content, ctx, ctx.width - 20)) {
                renderInlineParts(card, x, y, line, ctx.size, COLORS.ink, ctx);
                y += ctx.size + 12;
            }
            return y;
        }
        case 'header': {
            const headerSize = headerFontSize(el.level);
            const lines = inlineLines(el.content, ctx, ctx.width - 20, headerSize);
            y += 10;
            for (const line of lines) {
                renderInlineParts(card, x, y, line, headerSize, COLORS.ink, ctx);
                y += headerSize + 12;
            }
            // 空标题（只有一个 #）也占一行高，和 elementHeight 的 max(1, lines) 对齐。
            if (lines.length === 0)
                y += headerSize + 12;
            card.line(x, y, ctx.width - 10, y, COLORS.titleLine, 3);
            return y + 10;
        }
        case 'quote': {
            const lines = inlineLines(el.content, ctx, ctx.width - 35);
            const total = lines.length * (ctx.size + 10);
            card.line(x + 3, y + 6, x + 3, y + total + 6, COLORS.quote, 5);
            let ty = y + 6;
            for (const line of lines) {
                renderInlineParts(card, x + 15, ty, line, ctx.size, COLORS.quote, ctx);
                ty += ctx.size + 10;
            }
            return y + total + 12;
        }
        case 'list':
            return renderList(card, '•', el.content, ctx, x, y, 25, ctx.width - 45);
        case 'ordered':
            return renderList(card, String(el.number) + '.', el.content, ctx, x, y, 35, ctx.width - 55);
        case 'code': {
            const wrapped = codeLines(el.content, ctx);
            const total = wrapped.length * (ctx.size + 4) + 30;
            card.roundRect(x, y + 5, ctx.width - 10 - x, total, 5, COLORS.codeBlockBg);
            let ty = y + 15;
            for (const line of wrapped) {
                card.drawRuns(line, x + 15, ty, ctx.size, COLORS.ink, true);
                ty += ctx.size + 4;
            }
            return y + total + 10;
        }
        case 'table':
            return renderTable(card, tableLayout(el, ctx), ctx, x, y);
    }
}
function drawFooter(card, brand, y) {
    const family = card.font.familyFor('cjk');
    if (family === undefined)
        return;
    const prefix = 'Powered by ';
    const prefixW = card.runWidth(prefix, family, FOOTER_FONT_SIZE);
    const brandW = card.runWidth(brand, family, FOOTER_FONT_SIZE);
    const start = (CARD_WIDTH - prefixW - brandW) / 2;
    card.drawRun(prefix, start, y, family, FOOTER_FONT_SIZE, COLORS.footerGrey);
    card.drawRun(brand, start + prefixW, y, family, FOOTER_FONT_SIZE, COLORS.footerBrand);
}
/** 解析 → 量高 → 画顶栏 / 各块 / 页脚 → PNG。空文本由 index 拦截。 */
export function paintCard(text, options, font, canvasApi) {
    const blocks = parseBlocks(literalNToNewlines(text));
    const ctx = { width: CARD_WIDTH, size: BODY_FONT_SIZE, widthSource: font };
    const title = options.title ?? '';
    let total = 20 + (title !== '' ? TOPBAR_H : 0);
    for (const el of blocks)
        total += elementHeight(el, ctx);
    total += 20 + FOOTER_H;
    const height = Math.max(100, total);
    if (height > MAX_CARD_HEIGHT)
        throw new Error('card too tall: ' + height + 'px > ' + MAX_CARD_HEIGHT + 'px');
    const card = new CardPainter(canvasApi, CARD_WIDTH, height, font);
    let y = 10;
    if (title !== '') {
        card.roundRect(10, 10, CARD_WIDTH - 20, TOPBAR_RECT_H, 8, COLORS.topbar);
        const family = card.font.familyFor('cjk');
        if (family !== undefined) {
            const center = 10 + TOPBAR_RECT_H / 2;
            const ascent = card.font.ascent(family, TITLE_FONT_SIZE);
            const descent = card.font.descent(family, TITLE_FONT_SIZE);
            card.drawRuns(title, 24, center - (ascent + descent) / 2, TITLE_FONT_SIZE, COLORS.white, false);
        }
        y = 10 + TOPBAR_H;
    }
    for (const el of blocks)
        y = renderElement(card, el, ctx, 10, y);
    drawFooter(card, options.footerBrand ?? 'dsh', height - FOOTER_H);
    return { png: card.toPng(), width: CARD_WIDTH, height };
}
