import type { CanvasApi, FontManager } from './fonts.js';
export declare const CARD_WIDTH = 1080;
export declare const CARD_LAYOUT_WIDTH = 800;
export declare const BODY_FONT_SIZE = 26;
export interface T2iOptions {
    /** 顶栏标题（如 "To 昵称"）；缺省或空串不画顶栏。 */
    title?: string;
    /** 页脚品牌：`Powered by <brand>`；留空默认 "灵雨机器人"。 */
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
    constructor(canvasApi: CanvasApi, width: number, height: number, font: FontManager, scale?: number);
    clipContent(width: number, height: number): void;
    toPng(): Buffer;
    fillRect(x: number, y: number, w: number, h: number, fill: string): void;
    roundRect(x: number, y: number, w: number, h: number, radius: number, fill?: string, stroke?: string): void;
    circle(x: number, y: number, r: number, fill: string): void;
    topRoundedRect(x: number, y: number, w: number, h: number, radius: number, from: string, to: string, stroke?: string): void;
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
/** 解析 → 量高 → 画顶栏 / 各块 / 页脚 → PNG。空文本由 index 拦截。 */
export declare function paintCard(text: string, options: T2iOptions, font: FontManager, canvasApi: CanvasApi): PaintedCard;
