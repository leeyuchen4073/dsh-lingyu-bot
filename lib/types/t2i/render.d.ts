import type { CanvasApi, FontManager } from './fonts.js';
import type { LayoutCtx } from './layout.js';
import type { BlockElement } from './parse.js';
export declare const CARD_WIDTH = 800;
export declare const BODY_FONT_SIZE = 26;
export declare const COLORS: {
    topbar: string;
    titleLine: string;
    quote: string;
    codeBlockBg: string;
    codeCapsuleBg: string;
    codeCapsuleOutline: string;
    codeCapsuleText: string;
    tableHeaderBg: string;
    tableAltRowBg: string;
    tableGrid: string;
    footerGrey: string;
    footerBrand: string;
    ink: string;
    white: string;
};
export interface T2iOptions {
    /** 顶栏标题（如 "To 昵称"）；缺省或空串不画顶栏。 */
    title?: string;
    /** 页脚品牌：`Powered by <brand>`；默认 "dsh"。 */
    footerBrand?: string;
    /** 额外注册的字体文件 / 优先家族 / 代码等宽家族。 */
    fontFiles?: readonly string[];
    fontFamilies?: readonly string[];
    monoFamilies?: readonly string[];
}
export type PaintedCard = {
    png: Buffer;
    width: number;
    height: number;
};
/** 画布薄封装：只暴露渲染需要的绘制原语；构造时铺白底并裁掉右缘越界区。 */
export declare class CardPainter {
    readonly font: FontManager;
    private readonly canvas;
    private readonly ctx;
    constructor(canvasApi: CanvasApi, width: number, height: number, font: FontManager);
    toPng(): Buffer;
    fillRect(x: number, y: number, w: number, h: number, fill: string): void;
    roundRect(x: number, y: number, w: number, h: number, radius: number, fill?: string, stroke?: string): void;
    /** 斜体用 0.2 的水平错切模拟，起点平移到 (dx, dy)。 */
    withTransform(dx: number, dy: number, draw: () => void): void;
    line(x1: number, y1: number, x2: number, y2: number, color: string, width?: number): void;
    drawRun(text: string, x: number, y: number, family: string, size: number, fill: string, dy?: number): void;
    runWidth(text: string, family: string, size: number): number;
    /**
     * 按字符类选字体并成组绘制：正文里 ASCII 与 CJK 共用 CJK 字体；代码里 ASCII 走等宽、
     * CJK / emoji 缩到 0.85 倍并下沉。家族 / 字号 / 回退必须与 FontManager.width 完全一致。
     */
    drawRuns(text: string, x: number, y: number, size: number, fill: string, code: boolean, skipEmoji?: boolean): number;
}
/** 画一个块元素；返回值与 elementHeight 的预算逐项一致。 */
export declare function renderElement(card: CardPainter, el: BlockElement, ctx: LayoutCtx, x: number, y: number): number;
/** 解析 → 量高 → 画顶栏 / 各块 / 页脚 → PNG。空文本由 index 拦截。 */
export declare function paintCard(text: string, options: T2iOptions, font: FontManager, canvasApi: CanvasApi): PaintedCard;
