import type { CanvasApi, FontManager } from './fonts.js';
import type { LayoutCtx } from './layout.js';
import type { BlockElement } from './parse.js';
export declare const CARD_WIDTH = 1080;
export declare const CARD_LAYOUT_WIDTH = 800;
export declare const BODY_FONT_SIZE = 26;
export declare const T2I_SPLIT_CHARS_DEFAULT = 600;
export declare const T2I_SPLIT_TOLERANCE_DEFAULT = 20;
export interface T2iOptions {
    title?: string;
    footerBrand?: string;
    fontFiles?: readonly string[];
    fontFamilies?: readonly string[];
    monoFamilies?: readonly string[];
    cardBackgroundColor?: string;
    cardStatusBarColor?: string;
}
export type PaintedCard = {
    png: Buffer;
    width: number;
    height: number;
};
export declare class CardPainter {
    readonly font: FontManager;
    private readonly canvas;
    private readonly ctx;
    constructor(canvasApi: CanvasApi, width: number, height: number, font: FontManager, scale?: number, paper?: string);
    clipContent(width: number, height: number): void;
    toPng(): Buffer;
    fillRect(x: number, y: number, w: number, h: number, fill: string): void;
    roundRect(x: number, y: number, w: number, h: number, radius: number, fill?: string, stroke?: string): void;
    circle(x: number, y: number, r: number, fill: string): void;
    ring(x: number, y: number, r: number, stroke: string, width?: number): void;
    topRoundedRect(x: number, y: number, w: number, h: number, radius: number, from: string, to: string, stroke?: string): void;
    withTransform(dx: number, dy: number, draw: () => void): void;
    line(x1: number, y1: number, x2: number, y2: number, color: string, width?: number): void;
    drawRun(text: string, x: number, y: number, family: string, size: number, fill: string, dy?: number): void;
    runWidth(text: string, family: string, size: number): number;
    drawRuns(text: string, x: number, y: number, size: number, fill: string, code: boolean, skipEmoji?: boolean): number;
}
export declare function paginateBlocks(blocks: readonly BlockElement[], ctx: LayoutCtx, options: T2iOptions, maxChars?: number, tolerance?: number): BlockElement[][];
export declare function paintCardPages(text: string, options: T2iOptions, font: FontManager, canvasApi: CanvasApi, maxChars?: number, tolerance?: number): PaintedCard[];
export declare function paintCard(text: string, options: T2iOptions, font: FontManager, canvasApi: CanvasApi): PaintedCard;
export declare function paintBlocks(blocks: readonly BlockElement[], options: T2iOptions, font: FontManager, canvasApi: CanvasApi): PaintedCard;
