import { classifyChar } from './fonts.js';
import { TABLE_COL_GAP, TABLE_LINE_STEP, TABLE_MARGIN_X, TABLE_PAD_X, codeFontSize, codeWidth, layoutBlock, LIST_NEST_INDENT, LIST_TEXT_INDENT, ORDERED_TEXT_INDENT, QUOTE_INDENT, segWidth, textWidth, } from './layout.js';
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
const CLIP_WIDTH = CARD_LAYOUT_WIDTH - 9;
const CONTENT_PADDING_X = 24;
const MAX_CARD_HEIGHT = 20_000;
export const T2I_SPLIT_CHARS_DEFAULT = 600;
export const T2I_SPLIT_TOLERANCE_DEFAULT = 20;
const DEFAULT_MAX_CHARS = T2I_SPLIT_CHARS_DEFAULT;
const DEFAULT_TOLERANCE = T2I_SPLIT_TOLERANCE_DEFAULT / 100;
const ALERT_COLORS = {
    NOTE: '#0969da',
    TIP: '#1a7f37',
    IMPORTANT: '#8250df',
    WARNING: '#9a6700',
    CAUTION: '#cf222e',
};
const COLORS = {
    windowBarFrom: '#f7f7f7',
    windowBarTo: '#e9e9e9',
    windowBarBorder: '#d9d9d9',
    windowTitle: '#8a8a8a',
    windowDotRed: '#ff5f57',
    windowDotYellow: '#febc2e',
    windowDotGreen: '#28c840',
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
function hexColor(value, fallback) {
    const raw = (value ?? '').trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(raw))
        return '#' + raw.toLowerCase();
    if (/^[0-9a-fA-F]{3}$/.test(raw))
        return '#' + raw.replace(/./g, ch => ch + ch).toLowerCase();
    return fallback;
}
function shadeColor(hex, factor) {
    const rgb = [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * factor))));
    return '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
}
function isDarkColor(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    return r * 299 + g * 587 + b * 114 < 150 * 1000;
}
export class CardPainter {
    font;
    canvas;
    ctx;
    constructor(canvasApi, width, height, font, scale = 1, paper = COLORS.paper) {
        this.font = font;
        this.canvas = canvasApi.createCanvas(Math.round(width * scale), Math.round(height * scale));
        this.ctx = this.canvas.getContext('2d');
        if (scale !== 1)
            this.ctx.scale(scale, scale);
        this.ctx.textAlign = 'left';
        this.ctx.beginPath();
        this.ctx.roundRect(0, 0, width, height, CARD_RADIUS);
        this.ctx.fillStyle = paper;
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
    ring(x, y, r, stroke, width = 1.4) {
        this.ctx.beginPath();
        this.ctx.arc(x, y, r, 0, Math.PI * 2);
        this.ctx.strokeStyle = stroke;
        this.ctx.lineWidth = width;
        this.ctx.stroke();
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
        const hasEmoji = this.font.familyFor('emoji') !== undefined;
        for (const ch of text) {
            total += hasEmoji && classifyChar(ch) === 'emoji' ? this.font.emojiWidth(size) : this.font.charWidth(ch, family, size);
        }
        return total;
    }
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
const CAPSULE_PAD_X = 6;
const CAPSULE_HEIGHT_EXTRA = 6;
function drawCapsule(card, x, y, width, size) {
    const stem = card.font.familyFor('cjk');
    const lineHeight = stem !== undefined ? card.font.ascent(stem, size) + card.font.descent(stem, size) : size;
    const boxHeight = size + CAPSULE_HEIGHT_EXTRA;
    card.roundRect(x, y + (lineHeight - boxHeight) / 2, width + CAPSULE_PAD_X * 2, boxHeight, 6, COLORS.codeCapsuleBg, COLORS.codeCapsuleOutline);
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
                const color = fill === COLORS.heading ? fill : COLORS.bold;
                card.drawRuns(part.content, cx, y, size, color, false);
                card.drawRuns(part.content, cx + 1, y, size, color, false, true);
                break;
            }
            case 'bolditalic': {
                const color = fill === COLORS.heading ? fill : COLORS.bold;
                card.withTransform(cx, y, () => {
                    card.drawRuns(part.content, 0, 0, size, color, false);
                    card.drawRuns(part.content, 1, 0, size, color, false, true);
                });
                break;
            }
            case 'italic':
                card.withTransform(cx, y, () => card.drawRuns(part.content, 0, 0, size, fill, false));
                break;
            case 'strike': {
                const w = textWidth(ctx.widthSource, part.content, size);
                card.drawRuns(part.content, cx, y, size, fill, false);
                const stem = card.font.familyFor('cjk');
                const baseline = y + (stem !== undefined ? card.font.ascent(stem, size) : size);
                const strikeY = baseline - size * 0.38;
                card.line(cx, strikeY, cx + w, strikeY, fill);
                break;
            }
            case 'code': {
                const w = codeWidth(ctx.widthSource, part.content, size);
                drawCapsule(card, cx, y, w, size);
                const stem = card.font.familyFor('cjk');
                const mono = card.font.codeFamilyFor('ascii') ?? stem;
                const codeY = stem !== undefined && mono !== undefined
                    ? y + card.font.ascent(stem, size) - 1 - card.font.ascent(mono, size)
                    : y;
                card.drawRuns(part.content, cx + CAPSULE_PAD_X, codeY, size, COLORS.codeCapsuleText, true);
                break;
            }
        }
        cx += advance;
    }
    return cx;
}
function renderList(card, marker, level, checked, lines, ctx, x, y, indent, height) {
    const top = y + 8;
    if (checked !== undefined) {
        const size = 16;
        const cjk = card.font.familyFor('cjk');
        const baseline = top + (cjk !== undefined ? card.font.ascent(cjk, ctx.size) : ctx.size);
        const cy = baseline - ctx.size * 0.38;
        const boxX = x + 3;
        const boxY = cy - size / 2;
        if (checked) {
            card.roundRect(boxX, boxY, size, size, 3.5, COLORS.listMarker);
            card.line(boxX + 4, boxY + 8.2, boxX + 7, boxY + 11.2, '#ffffff', 2.2);
            card.line(boxX + 7, boxY + 11.2, boxX + 12, boxY + 5.2, '#ffffff', 2.2);
        }
        else {
            card.roundRect(boxX, boxY, size, size, 3.5, undefined, COLORS.listMarker);
        }
    }
    else if (marker === undefined) {
        const cx = x + 10;
        const cjk = card.font.familyFor('cjk');
        const baseline = top + (cjk !== undefined ? card.font.ascent(cjk, ctx.size) : ctx.size);
        const cy = baseline - ctx.size * 0.38;
        if (level === 1)
            card.ring(cx, cy, 3.8, COLORS.listMarker);
        else
            card.fillRect(cx - 3, cy - 3, 6, 6, COLORS.listMarker);
    }
    else {
        card.drawRuns(marker, x + 5, top, ctx.size, COLORS.listMarker, false);
    }
    let ty = top;
    for (const line of lines) {
        renderInlineParts(card, x + indent, ty, line, ctx.size, COLORS.ink, ctx);
        ty += ctx.size + 10;
    }
    return y + height;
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
            const lines = rowLines[ci] ?? [];
            const step = ctx.size + TABLE_LINE_STEP;
            let ty = cy + (rowH - lines.length * step) / 2;
            const align = ri === 0 ? 'center' : layout.aligns[ci] ?? 'left';
            for (const line of lines) {
                const lineW = line.reduce((acc, part) => acc + segWidth(part, ctx.widthSource, ctx.size), 0);
                const lx = align === 'left' ? hx + TABLE_PAD_X : align === 'right' ? hx + cw - TABLE_PAD_X - lineW : hx + (cw - lineW) / 2;
                renderInlineParts(card, lx, ty, line, ctx.size, COLORS.ink, ctx);
                ty += step;
            }
            hx += cw + TABLE_COL_GAP;
        }
        cy += rowH;
    }
    let ry = y + TABLE_MARGIN_X;
    for (let ri = 0; ri < layout.rowHeights.length - 1; ri += 1) {
        ry += layout.rowHeights[ri] ?? 0;
        card.line(tableX, ry, tableX + layout.width, ry, COLORS.tableGrid);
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
function renderElement(card, layout, ctx, x, y) {
    switch (layout.kind) {
        case 'text': {
            let ty = y;
            for (const line of layout.lines) {
                renderInlineParts(card, x, ty, line, ctx.size, COLORS.ink, ctx);
                ty += ctx.size + 12;
            }
            return y + layout.height;
        }
        case 'header': {
            let ty = y + 10;
            for (const line of layout.lines) {
                renderInlineParts(card, x, ty, line, layout.size, COLORS.heading, ctx);
                ty += layout.size + 12;
            }
            if (layout.lines.length === 0)
                ty += layout.size + 12;
            card.line(x, ty, x + ctx.width - 20, ty, COLORS.titleLine, 3);
            return y + layout.height;
        }
        case 'quote': {
            const top = y + 6;
            const alertColor = layout.alert === undefined ? undefined : ALERT_COLORS[layout.alert];
            if (layout.children !== undefined) {
                const childCtx = { ...ctx, width: ctx.width - 15 };
                let ty = top;
                for (const child of layout.children)
                    ty = renderElement(card, child, childCtx, x + 15, ty);
                const color = alertColor ?? COLORS.quote;
                const barTop = top;
                const barBottom = Math.max(barTop, y + layout.height - 6);
                if (barBottom > barTop)
                    card.line(x + 3, barTop, x + 3, barBottom, color, 5);
                return y + layout.height;
            }
            const maxLevel = Math.max(...layout.items.map(item => item.level), 1);
            for (let level = 1; level <= maxLevel; level += 1) {
                const barX = x + (level - 1) * QUOTE_INDENT + 3;
                let start;
                let end = 0;
                let offset = 0;
                const flush = () => {
                    if (start !== undefined)
                        card.line(barX, top + start, barX, top + end, level === 1 && alertColor !== undefined ? alertColor : COLORS.quote, 5);
                };
                for (const item of layout.items) {
                    if (item.level >= level) {
                        if (start === undefined)
                            start = offset;
                        end = offset + item.height;
                    }
                    else if (item.lines.length === 0) {
                        if (start !== undefined)
                            end = offset + item.height;
                    }
                    else {
                        flush();
                        start = undefined;
                    }
                    offset += item.height;
                }
                flush();
            }
            let ty = top;
            for (const item of layout.items) {
                const indent = (item.level - 1) * QUOTE_INDENT;
                for (const line of item.lines) {
                    renderInlineParts(card, x + indent + 15, ty, line, ctx.size, COLORS.quote, ctx);
                    ty += ctx.size + 10;
                }
                if (item.lines.length === 0)
                    ty += item.height;
            }
            return y + layout.height;
        }
        case 'list':
        case 'ordered': {
            const nest = layout.level * LIST_NEST_INDENT;
            const marker = layout.kind === 'ordered' ? layout.number + '.' : layout.level <= 0 ? '•' : undefined;
            const indent = layout.kind === 'ordered' ? ORDERED_TEXT_INDENT : LIST_TEXT_INDENT;
            return renderList(card, marker, layout.level, layout.kind === 'list' ? layout.checked : undefined, layout.lines, ctx, x + nest, y, indent, layout.height);
        }
        case 'code': {
            const topPad = layout.lang !== undefined ? 14 : 0;
            const numbered = layout.numbered !== false;
            card.roundRect(x, y + 5, ctx.width - 20, layout.height - 10, 5, COLORS.codeBlockBg);
            if (layout.lang !== undefined) {
                const labelW = codeWidth(card.font, layout.lang, 14);
                card.drawRuns(layout.lang, Math.max(x + 8, x + ctx.width - 30 - labelW), y + 14, 14, COLORS.quote, true);
            }
            const numFamily = card.font.codeFamilyFor('ascii') ?? card.font.familyFor('ascii') ?? card.font.familyFor('cjk') ?? '';
            const numSize = 17;
            const contentTop = y + 15 + topPad;
            if (numbered && layout.lines.length > 0) {
                card.line(x + 39, contentTop - 2, x + 39, contentTop + layout.lines.length * (ctx.size + 4) + 10, '#b8ae98', 1.5);
            }
            const numOffset = (card.font.ascent(numFamily, ctx.size) + card.font.descent(numFamily, ctx.size)
                - card.font.ascent(numFamily, numSize) - card.font.descent(numFamily, numSize)) / 2;
            let ty = contentTop;
            for (const line of layout.lines) {
                if (numbered && line.number !== undefined) {
                    const numText = String(line.number);
                    const numW = card.runWidth(numText, numFamily, numSize);
                    card.drawRuns(numText, x + 32 - numW, ty + numOffset, numSize, COLORS.quote, true);
                }
                card.drawRuns(line.text, numbered ? x + 46 : x + 16, ty, ctx.size, COLORS.ink, true);
                ty += ctx.size + 4;
            }
            return y + layout.height;
        }
        case 'table':
            return renderTable(card, layout.layout, ctx, x, y);
        case 'divider': {
            const lineY = y + 14;
            card.line(x, lineY, x + ctx.width - 20, lineY, COLORS.titleLine, 2);
            return y + layout.height;
        }
    }
}
function drawFooter(card, brand, y) {
    const family = card.font.familyFor('cjk');
    if (family === undefined)
        return;
    const prefix = 'Powered by ';
    const prefixW = textWidth(card.font, prefix, FOOTER_FONT_SIZE);
    const brandW = textWidth(card.font, brand, FOOTER_FONT_SIZE);
    const start = (CARD_LAYOUT_WIDTH - prefixW - brandW) / 2;
    card.drawRuns(prefix, start, y, FOOTER_FONT_SIZE, COLORS.footerGrey, false);
    card.drawRuns(brand, start + prefixW, y, FOOTER_FONT_SIZE, COLORS.footerBrand, false);
}
function makeLayoutCtx(font) {
    return { width: CARD_LAYOUT_WIDTH - 2 * (CONTENT_PADDING_X - 10), size: BODY_FONT_SIZE, widthSource: font };
}
function fixedCardHeight(options) {
    return ((options.title ?? '') !== '' ? TOPBAR_H : 20) + 20 + FOOTER_H;
}
function isParagraphLine(layout) {
    return layout.kind === 'text' && !layout.blank;
}
function isQuoteLine(layout) {
    return layout.kind === 'quote';
}
function sectionHasContent(layouts) {
    return layouts.some(layout => layout.kind !== 'header' && !(layout.kind === 'text' && layout.blank));
}
function pageSections(layouts) {
    const sections = [];
    let current = [];
    for (const layout of layouts) {
        if (layout.kind === 'header' && current.length > 0 && sectionHasContent(current)) {
            sections.push(current);
            current = [];
        }
        current.push(layout);
    }
    if (current.length > 0)
        sections.push(current);
    return sections;
}
function pageUnits(layouts) {
    const units = [];
    const groupKind = (layout) => isParagraphLine(layout) ? 'p' : isQuoteLine(layout) ? 'q' : '';
    const groupEnd = (start) => {
        const kind = groupKind(layouts[start]);
        let j = start + 1;
        while (j < layouts.length && groupKind(layouts[j]) === kind)
            j += 1;
        return j;
    };
    for (let i = 0; i < layouts.length;) {
        if (layouts[i].kind === 'header') {
            let j = i + 1;
            while (j < layouts.length) {
                const layout = layouts[j];
                if (layout.kind === 'header') {
                    j += 1;
                    continue;
                }
                if (layout.kind === 'text' && layout.blank) {
                    j += 1;
                    continue;
                }
                break;
            }
            if (j < layouts.length && groupKind(layouts[j]) !== '')
                j = groupEnd(j);
            else if (j < layouts.length)
                j += 1;
            units.push(layouts.slice(i, j));
            i = j;
        }
        else if (groupKind(layouts[i]) !== '') {
            const j = groupEnd(i);
            units.push(layouts.slice(i, j));
            i = j;
        }
        else {
            units.push([layouts[i]]);
            i += 1;
        }
    }
    return units;
}
function paginateLayouts(layouts, options, maxChars = DEFAULT_MAX_CHARS, tolerance = DEFAULT_TOLERANCE) {
    const limitChars = maxChars > 0 ? Math.floor(maxChars) : Infinity;
    const ratio = Number.isFinite(tolerance) ? Math.max(0, tolerance) : 0;
    const hardLimit = limitChars === Infinity ? Infinity : Math.max(1, Math.floor(limitChars * (1 + ratio)));
    const limitHeight = MAX_CARD_HEIGHT / OUTPUT_SCALE;
    const fixed = fixedCardHeight(options);
    const pages = [];
    let current = [];
    let currentHeight = 0;
    let currentChars = 0;
    const flush = () => {
        if (current.length > 0)
            pages.push(current);
        current = [];
        currentHeight = 0;
        currentChars = 0;
    };
    const pack = (unit) => {
        const unitHeight = unit.reduce((sum, layout) => sum + layout.height, 0);
        const unitChars = unit.reduce((sum, layout) => sum + layout.chars, 0);
        const blankOnly = unit.every(layout => layout.kind === 'text' && layout.blank);
        if (blankOnly) {
            if (current.length > 0) {
                current.push(...unit);
                currentHeight += unitHeight;
            }
            return;
        }
        if (current.length > 0 && (currentHeight + unitHeight + fixed > limitHeight || currentChars + unitChars > hardLimit))
            flush();
        current.push(...unit);
        currentHeight += unitHeight;
        currentChars += unitChars;
    };
    for (const section of pageSections(layouts)) {
        const sectionHeight = section.reduce((sum, layout) => sum + layout.height, 0);
        const sectionChars = section.reduce((sum, layout) => sum + layout.chars, 0);
        if (sectionHeight + fixed <= limitHeight && sectionChars <= hardLimit) {
            pack(section);
        }
        else {
            for (const unit of pageUnits(section))
                pack(unit);
        }
    }
    flush();
    return pages;
}
export function paginateBlocks(blocks, ctx, options, maxChars = DEFAULT_MAX_CHARS, tolerance = DEFAULT_TOLERANCE) {
    const layouts = blocks.map(el => layoutBlock(el, ctx));
    const byLayout = new Map(layouts.map((layout, index) => [layout, blocks[index]]));
    return paginateLayouts(layouts, options, maxChars, tolerance).map(page => page.map(layout => byLayout.get(layout)));
}
export function paintCardPages(text, options, font, canvasApi, maxChars = DEFAULT_MAX_CHARS, tolerance = DEFAULT_TOLERANCE) {
    const blocks = parseBlocks(literalNToNewlines(text));
    const ctx = makeLayoutCtx(font);
    const layouts = blocks.map(el => layoutBlock(el, ctx));
    return paginateLayouts(layouts, options, maxChars, tolerance).map(page => paintLayouts(page, options, font, canvasApi));
}
export function paintCard(text, options, font, canvasApi) {
    return paintBlocks(parseBlocks(literalNToNewlines(text)), options, font, canvasApi);
}
export function paintBlocks(blocks, options, font, canvasApi) {
    const ctx = makeLayoutCtx(font);
    return paintLayouts(blocks.map(el => layoutBlock(el, ctx)), options, font, canvasApi);
}
function paintLayouts(layouts, options, font, canvasApi) {
    const ctx = makeLayoutCtx(font);
    const title = options.title ?? '';
    let total = (title !== '' ? TOPBAR_H : 20);
    for (const layout of layouts)
        total += layout.height;
    total += 20 + FOOTER_H;
    const height = Math.max(100, total);
    const pixelHeight = Math.round(height * OUTPUT_SCALE);
    if (pixelHeight > MAX_CARD_HEIGHT)
        throw new Error('card too tall: ' + pixelHeight + 'px > ' + MAX_CARD_HEIGHT + 'px');
    const bar = hexColor(options.cardStatusBarColor, COLORS.windowBarFrom);
    const card = new CardPainter(canvasApi, CARD_LAYOUT_WIDTH, height, font, OUTPUT_SCALE, hexColor(options.cardBackgroundColor, COLORS.paper));
    const barTo = shadeColor(bar, 0.945);
    const barBorder = shadeColor(bar, 0.88);
    const barTitle = isDarkColor(bar) ? '#f2f2f2' : COLORS.windowTitle;
    let y = title !== '' ? TOPBAR_H : 20;
    if (title !== '') {
        const family = card.font.familyFor('cjk');
        const titleSize = 21.5;
        const barW = CARD_LAYOUT_WIDTH;
        card.topRoundedRect(0, 0, barW, TOPBAR_RECT_H, CARD_RADIUS, bar, barTo, barBorder);
        const center = TOPBAR_RECT_H / 2;
        for (const [index, color] of [COLORS.windowDotRed, COLORS.windowDotYellow, COLORS.windowDotGreen].entries()) {
            card.circle(24 + index * 18, center, 6.5, color);
        }
        if (family !== undefined) {
            const titleW = card.runWidth(title, family, titleSize);
            const startX = Math.max(86, Math.round((barW - titleW) / 2));
            const ty = center - (card.font.ascent(family, titleSize) + card.font.descent(family, titleSize)) / 2;
            card.drawRuns(title, startX, ty, titleSize, barTitle, false);
        }
        y = TOPBAR_H;
    }
    card.clipContent(CARD_LAYOUT_WIDTH, height);
    for (const layout of layouts)
        y = renderElement(card, layout, ctx, CONTENT_PADDING_X, y);
    drawFooter(card, (options.footerBrand ?? '').trim() !== '' ? (options.footerBrand ?? '') : '灵雨机器人', height - FOOTER_H);
    return { png: card.toPng(), width: CARD_WIDTH, height: pixelHeight };
}
