import type { BlockElement } from './parse.js';
export type InlineClass = 'bold' | 'italic' | 'strike' | 'code';
export interface InlinePart {
    cls: InlineClass | null;
    content: string;
}
/** 宽度源：size 为正文号，code=true 表示代码上下文（ASCII 等宽、CJK/emoji 缩到 0.85 倍）。 */
export interface WidthSource {
    width(ch: string, size: number, code: boolean): number;
}
export interface LayoutCtx {
    width: number;
    size: number;
    widthSource: WidthSource;
}
/** 行内代码与代码块里的 CJK / emoji 用 0.85 倍字号；下界 12 防小字被缩没。 */
export declare function codeFontSize(fullSize: number): number;
export declare function textWidth(source: WidthSource, text: string, size: number): number;
export declare function codeWidth(source: WidthSource, text: string, size: number): number;
export declare function segWidth(part: InlinePart, source: WidthSource, size: number): number;
/** 不允许落在行首的标点（中文排版避头规则）。 */
export declare const HEAD_BANNED: Set<string>;
/** 按宽度贪心断行：优先在空格处断；标点不能当行首，必要时把前一个字一起带下去。 */
export declare function splitToFit(text: string, maxWidth: number, width: (ch: string) => number): string[];
/** 把一段行内分段拆成多行；带样式的分段整体换行，跨分段时标点可从行尾折回上一行。 */
export declare function splitInlineLines(parts: InlinePart[], maxWidth: number, source: WidthSource, size: number): InlinePart[][];
export declare function headerFontSize(level: number): number;
export declare function inlineLines(content: string, ctx: LayoutCtx, budget: number, size?: number): InlinePart[][];
/** 代码块按固定列宽折行（左右各留 15px 内边距 + 10px 外缩进 → 预算 width-40）。 */
export declare function codeLines(content: string, ctx: LayoutCtx): string[];
export declare const TABLE_MARGIN_X = 10;
export declare const TABLE_COL_GAP = 4;
export declare const TABLE_PAD_X = 10;
export declare const TABLE_CELL_PAD_Y = 6;
export declare const TABLE_LINE_STEP = 14;
export interface TableLayout {
    colWidths: number[];
    /** [行][列][行内行][分段]；第 0 行是表头。 */
    cellLines: InlinePart[][][][];
    rowHeights: number[];
    nCols: number;
    width: number;
    height: number;
}
/** 表格：先量不折行的自然列宽，超预算按比例压缩（短列保底 30），不足预算均摊撑满卡片宽。 */
export declare function tableLayout(el: BlockElement & {
    kind: 'table';
}, ctx: LayoutCtx): TableLayout;
/** 块高（paintCard 用它算总高；render 必须逐项走同样的预算，两边常量共用）。 */
export declare function elementHeight(el: BlockElement, ctx: LayoutCtx): number;
