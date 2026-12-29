import type { InlinePart } from './layout.js';
export interface Fence {
    char: string;
    length: number;
    info: string;
}
export interface CodeSpan {
    start: number;
    contentStart: number;
    contentEnd: number;
    end: number;
}
export declare function parseFenceOpen(line: string): Fence | null;
export declare function isFenceClose(line: string, fence: Fence): boolean;
export declare function backtickRunLength(text: string, start: number): number;
/** 从反引号开头找同一长度反引号闭合的代码 span；不跨行。 */
export declare function findCodeSpan(text: string, start: number): CodeSpan | null;
export declare function mapOutsideInlineCode(text: string, transform: (chunk: string) => string): string;
export declare function literalNToNewlines(text: string): string;
export declare function parseInline(line: string): InlinePart[];
export declare function parseTableRow(line: string): string[];
export type TableAlign = 'left' | 'center' | 'right';
export type AlertType = 'NOTE' | 'TIP' | 'IMPORTANT' | 'WARNING' | 'CAUTION';
/** 链接块专用围栏标记；只在出站 md 与 t2i 之间传递，不显示为代码语言。 */
export declare const LINK_BLOCK_INFO = "ly-link";
export type BlockElement = {
    kind: 'text';
    content: string;
} | {
    kind: 'header';
    content: string;
    level: number;
} | {
    kind: 'quote';
    content: string;
    level?: number;
    items?: Array<{
        level: number;
        content: string;
    }>;
    alert?: AlertType;
    children?: BlockElement[];
} | {
    kind: 'list';
    content: string;
    level?: number;
    checked?: boolean;
} | {
    kind: 'ordered';
    content: string;
    number: number;
    level?: number;
} | {
    kind: 'code';
    content: string;
    lang?: string;
    numbered?: boolean;
} | {
    kind: 'table';
    header: string[];
    rows: string[][];
    align?: TableAlign[];
} | {
    kind: 'divider';
};
export declare function parseBlocks(text: string): BlockElement[];
