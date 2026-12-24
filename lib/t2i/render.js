import { classifyChar } from './fonts.js';
import { TABLE_CELL_PAD_Y, TABLE_COL_GAP, TABLE_LINE_STEP, TABLE_MARGIN_X, codeFontSize, codeLines, codeWidth, elementHeight, headerFontSize, inlineLines, segWidth, tableLayout, textWidth, } from './layout.js';
import { literalNToNewlines, parseBlocks } from './parse.js';
export const CARD_WIDTH = 1080;
export const CARD_LAYOUT_WIDTH = 800;
export const BODY_FONT_SIZE = 26;
const OUTPUT_SCALE = CARD_WIDTH / CARD_LAYOUT_WIDTH;
const TOPBAR_H = 66;
const TOPBAR_RECT_H = 52;
const CARD_RADIUS = 25 / OUTPUT_SCALE;
const FOOTER_H = 40;
const FOOTER_FONT_SIZE = 20;
const TITLE_FONT_SIZE = 52;
// 右缘保护：裁到 x<791，让右缘 x=790 的 1px 表格线完整保留，同时任何排版溢出都止在卡片内。
const CLIP_WIDTH = CARD_LAYOUT_WIDTH - 9;
// 单张卡片高度上限保持原来的 20000px；超出直接失败回退文本，不拆卡。
const MAX_CARD_HEIGHT = 20_000;
const COLORS = {
    windowBarFrom: '#f7f7f7',
    windowBarTo: '#e9e9e9',
    windowBarBorder: '#d9d9d9',
    windowTitle: '#8a8a8a',
    windowDotRed: '#ff5f57',
    windowDotYellow: '#febc2e',
    windowDotGreen: '#28c840',
    link: '#3b6fb5',
    heading: '#4f52a3',
    bold: '#b5483c',
    listMarker: '#ba7a30',
    titleLine: '#ddd6c4',
    quote: '#8a8272',
    codeBlockBg: '#efe9d7',
    codeCapsuleBg: '#e8ecde',
    codeCapsuleOutline: '#d2d9c4',
    codeCapsuleText: '#b26a2c',
    tableHeaderBg: '#f0ebd9',
    tableAltRowBg: '#fbf8ee',
    tableGrid: '#ded6c4',
    footerGrey: '#8a8374',
    footerBrand: '#002fa7',
    ink: '#2f2f2f',
    paper: '#faf7ef',
};
/** 画布薄封装：只暴露渲染需要的绘制原语；构造时铺白底并裁掉右缘越界区。 */
export class CardPainter {
    font;
    canvas;
    ctx;
    constructor(canvasApi, width, height, font, scale = 1) {
        this.font = font;
        this.canvas = canvasApi.createCanvas(Math.round(width * scale), Math.round(height * scale));
        this.ctx = this.canvas.getContext('2d');
        if (scale !== 1)
            this.ctx.scale(scale, scale);
        this.ctx.textAlign = 'left';
        this.ctx.beginPath();
        this.ctx.roundRect(0, 0, width, height, CARD_RADIUS);
        this.ctx.fillStyle = COLORS.paper;
        this.ctx.fill();
        this.ctx.clip();
    }
    clipContent(width, height) {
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
    circle(x, y, r, fill) {
        this.ctx.beginPath();
        this.ctx.arc(x, y, r, 0, Math.PI * 2);
        this.ctx.fillStyle = fill;
        this.ctx.fill();
    }
    topRoundedRect(x, y, w, h, radius, from, to, stroke) {
        const r = Math.min(radius, w / 2, h / 2);
        this.ctx.beginPath();
        this.ctx.moveTo(x + r, y);
        this.ctx.lineTo(x + w - r, y);
        this.ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        this.ctx.lineTo(x + w, y + h);
        this.ctx.lineTo(x, y + h);
        this.ctx.lineTo(x, y + r);
        this.ctx.quadraticCurveTo(x, y, x + r, y);
        this.ctx.closePath();
        const gradient = this.ctx.createLinearGradient(x, y, x, y + h);
        gradient.addColorStop(0, from);
        gradient.addColorStop(1, to);
        this.ctx.fillStyle = gradient;
        this.ctx.fill();
        if (stroke !== undefined) {
            this.ctx.strokeStyle = stroke;
            this.ctx.lineWidth = 1;
            this.ctx.stroke();
        }
    }
    /** 斜体用 0.2 的水平错切模拟，起点平移到 (dx, dy)。 */
    withTransform(dx, dy, draw) {
        this.ctx.save();
        this.ctx.transform(1, 0, 0.2, 1, dx, dy);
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
        const advance = segWidth(part, ctx.widthSource, size);
        switch (part.cls) {
            case null:
                card.drawRuns(part.content, cx, y, size, fill, false);
                break;
            case 'bold': {
                // 重描一遍做粗体；第二遍跳过 emoji，避免彩色字形被叠糊。
                const color = fill === COLORS.heading ? fill : COLORS.bold;
                card.drawRuns(part.content, cx, y, size, color, false);
                card.drawRuns(part.content, cx + 1, y, size, color, false, true);
                break;
            }
            case 'italic':
                card.withTransform(cx, y, () => card.drawRuns(part.content, 0, 0, size, fill, false));
                break;
            case 'strike': {
                const w = textWidth(ctx.widthSource, part.content, size);
                card.drawRuns(part.content, cx, y, size, fill, false);
                card.line(cx, y + Math.floor(size / 2), cx + w, y + Math.floor(size / 2), fill);
                break;
            }
            case 'code': {
                const w = codeWidth(ctx.widthSource, part.content, size);
                const padX = 6;
                const padY = 5;
                card.roundRect(cx, y + 1, w + padX * 2, size + padY * 2 + 1, 6, COLORS.codeCapsuleBg, COLORS.codeCapsuleOutline);
                card.drawRuns(part.content, cx + padX, y, size, COLORS.codeCapsuleText, true);
                break;
            }
            case 'link':
                card.drawRuns(part.content, cx, y, size, COLORS.link ?? fill, false);
                break;
        }
        cx += advance;
    }
    return cx;
}
function renderList(card, marker, content, ctx, x, y, indent, budget) {
    const lines = inlineLines(content, ctx, budget);
    y += 8;
    card.drawRuns(marker, x + 5, y, ctx.size, COLORS.listMarker, false);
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
    card.line(tableX, y + TABLE_MARGIN_X, tableX + layout.width, y + TABLE_MARGIN_X, COLORS.tableGrid);
    card.line(tableX + layout.width, y + TABLE_MARGIN_X, tableX + layout.width, cy, COLORS.tableGrid);
    card.line(tableX, cy, tableX + layout.width, cy, COLORS.tableGrid);
    return cy + TABLE_MARGIN_X;
}
/** 画一个块元素；返回值与 elementHeight 的预算逐项一致。 */
function renderElement(card, el, ctx, x, y) {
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
                renderInlineParts(card, x, y, line, headerSize, COLORS.heading, ctx);
                y += headerSize + 12;
            }
            // 空标题（只有一个 #）也占一行高，和 elementHeight 的 max(1, lines) 对齐。
            if (lines.length === 0)
                y += headerSize + 12;
            card.line(x, y, x + ctx.width - 20, y, COLORS.titleLine, 3);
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
            card.roundRect(x, y + 5, ctx.width - 20, total, 5, COLORS.codeBlockBg);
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
    const start = (CARD_LAYOUT_WIDTH - prefixW - brandW) / 2;
    card.drawRun(prefix, start, y, family, FOOTER_FONT_SIZE, COLORS.footerGrey);
    card.drawRun(brand, start + prefixW, y, family, FOOTER_FONT_SIZE, COLORS.footerBrand);
}
/** 解析 → 量高 → 画顶栏 / 各块 / 页脚 → PNG。空文本由 index 拦截。 */
export function paintCard(text, options, font, canvasApi) {
    const blocks = parseBlocks(literalNToNewlines(text));
    const CONTENT_PADDING_X = 24;
    // 各块预算以正文 x=10、左右各留 10 为基准，ctx.width 收窄后正文整体内缩到 24。
    const ctx = { width: CARD_LAYOUT_WIDTH - 2 * (CONTENT_PADDING_X - 10), size: BODY_FONT_SIZE, widthSource: font };
    const title = options.title ?? '';
    let total = (title !== '' ? TOPBAR_H : 20);
    for (const el of blocks)
        total += elementHeight(el, ctx);
    total += 20 + FOOTER_H;
    const height = Math.max(100, total);
    const pixelHeight = Math.round(height * OUTPUT_SCALE);
    if (pixelHeight > MAX_CARD_HEIGHT)
        throw new Error('card too tall: ' + pixelHeight + 'px > ' + MAX_CARD_HEIGHT + 'px');
    const card = new CardPainter(canvasApi, CARD_LAYOUT_WIDTH, height, font, OUTPUT_SCALE);
    let y = title !== '' ? TOPBAR_H : 20;
    if (title !== '') {
        const family = card.font.familyFor('cjk');
        const titleSize = 21.5;
        const barW = CARD_LAYOUT_WIDTH;
        card.topRoundedRect(0, 0, barW, TOPBAR_RECT_H, CARD_RADIUS, COLORS.windowBarFrom, COLORS.windowBarTo, COLORS.windowBarBorder);
        const center = TOPBAR_RECT_H / 2;
        for (const [index, color] of [COLORS.windowDotRed, COLORS.windowDotYellow, COLORS.windowDotGreen].entries()) {
            card.circle(24 + index * 18, center, 6.5, color);
        }
        if (family !== undefined) {
            const titleW = card.runWidth(title, family, titleSize);
            const startX = Math.max(86, Math.round((barW - titleW) / 2));
            const ty = center - (card.font.ascent(family, titleSize) + card.font.descent(family, titleSize)) / 2;
            card.drawRuns(title, startX, ty, titleSize, COLORS.windowTitle, false);
        }
        y = TOPBAR_H;
    }
    card.clipContent(CARD_LAYOUT_WIDTH, height);
    for (const el of blocks)
        y = renderElement(card, el, ctx, CONTENT_PADDING_X, y);
    drawFooter(card, (options.footerBrand ?? '').trim() !== '' ? (options.footerBrand ?? '') : '灵雨机器人', height - FOOTER_H);
    return { png: card.toPng(), width: CARD_WIDTH, height: pixelHeight };
}
