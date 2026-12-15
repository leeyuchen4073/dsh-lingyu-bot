/**
 * t2i 的 Markdown 子集解析：块级元素 + 行内样式。只求把模型输出排得能看，
 * 不追求 CommonMark（链接 / 图片按原文显示）。纯函数，无字体 / canvas 依赖。
 */
import type { InlinePart } from './layout.js';
/** 模型常把换行写成字面量 `\n`：转成真换行；行内代码里的 `\n` 换成空格（胶囊不能折行），`\\n` 保持原样。 */
export declare function literalNToNewlines(text: string): string;
/** 行内样式 → 分段；重叠时保留最外层（先按起点、再按终点排序后取不重叠）。 */
export declare function parseInline(line: string): InlinePart[];
export declare function parseTableRow(line: string): string[];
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
} | {
    kind: 'list';
    content: string;
} | {
    kind: 'ordered';
    content: string;
    number: number;
} | {
    kind: 'code';
    content: string;
} | {
    kind: 'table';
    header: string[];
    rows: string[][];
};
/** 逐行识别块级元素；表格只在「下一行是分隔行」时成立，否则当普通文本。 */
export declare function parseBlocks(text: string): BlockElement[];
