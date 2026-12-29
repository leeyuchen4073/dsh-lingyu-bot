import type { AlertType, BlockElement } from './parse.js';
export type InlineClass = 'bold' | 'italic' | 'bolditalic' | 'strike' | 'code';
export interface InlinePart {
    cls: InlineClass | null;
    content: string;
}
export interface WidthSource {
    width(ch: string, size: number, code: boolean): number;
}
export interface LayoutCtx {
    width: number;
    size: number;
    widthSource: WidthSource;
}
export declare function codeFontSize(fullSize: number): number;
export declare function textWidth(source: WidthSource, text: string, size: number): number;
export declare function codeWidth(source: WidthSource, text: string, size: number): number;
export declare function segWidth(part: InlinePart, source: WidthSource, size: number): number;
export declare const HEAD_BANNED: Set<string>;
export declare function splitToFit(text: string, maxWidth: number, width: (ch: string) => number): string[];
export declare function splitInlineLines(parts: InlinePart[], maxWidth: number, source: WidthSource, size: number): InlinePart[][];
export declare function headerFontSize(level: number): number;
export declare function inlineLines(content: string, ctx: LayoutCtx, budget: number, size?: number): InlinePart[][];
export interface CodeVisualLine {
    text: string;
    number?: number;
}
export declare function codeLinesWithNumbers(content: string, ctx: LayoutCtx): CodeVisualLine[];
export declare function codeLines(content: string, ctx: LayoutCtx): string[];
export declare const TABLE_MARGIN_X = 10;
export declare const TABLE_COL_GAP = 4;
export declare const TABLE_PAD_X = 10;
export declare const TABLE_CELL_PAD_Y = 6;
export declare const TABLE_LINE_STEP = 14;
export interface TableLayout {
    colWidths: number[];
    cellLines: InlinePart[][][][];
    rowHeights: number[];
    nCols: number;
    aligns: Array<'left' | 'center' | 'right'>;
    width: number;
    height: number;
}
export type BlockLayout = {
    kind: 'text';
    height: number;
    chars: number;
    blank: boolean;
    lines: InlinePart[][];
} | {
    kind: 'header';
    height: number;
    chars: number;
    size: number;
    lines: InlinePart[][];
} | {
    kind: 'quote';
    height: number;
    chars: number;
    items: Array<{
        level: number;
        lines: InlinePart[][];
        height: number;
    }>;
    alert?: AlertType;
    children?: BlockLayout[];
} | {
    kind: 'list';
    height: number;
    chars: number;
    lines: InlinePart[][];
    level: number;
    checked?: boolean;
} | {
    kind: 'ordered';
    height: number;
    chars: number;
    lines: InlinePart[][];
    level: number;
    number: number;
} | {
    kind: 'code';
    height: number;
    chars: number;
    lines: CodeVisualLine[];
    lang?: string;
    numbered?: boolean;
} | {
    kind: 'table';
    height: number;
    chars: number;
    layout: TableLayout;
} | {
    kind: 'divider';
    height: number;
    chars: number;
};
export declare function tableLayout(el: BlockElement & {
    kind: 'table';
}, ctx: LayoutCtx): TableLayout;
export declare const LIST_TEXT_INDENT = 38;
export declare const ORDERED_TEXT_INDENT = 46;
export declare const LIST_RIGHT_PAD = 20;
export declare const LIST_NEST_INDENT = 32;
export declare const QUOTE_INDENT = 18;
export declare function layoutBlock(el: BlockElement, ctx: LayoutCtx): BlockLayout;
export declare function elementHeight(el: BlockElement, ctx: LayoutCtx): number;
