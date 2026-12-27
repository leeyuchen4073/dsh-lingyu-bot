import type { T2iOptions } from './render.js';
export { BODY_FONT_SIZE, CARD_LAYOUT_WIDTH, CARD_WIDTH } from './render.js';
export type { T2iOptions } from './render.js';
export type T2iFailureReason = 'unavailable' | 'no-font' | 'render-failed';
export interface T2iFailure {
    ok: false;
    reason: T2iFailureReason;
    message: string;
}
export type T2iResult = {
    ok: true;
    png: Buffer;
    width: number;
    height: number;
} | T2iFailure;
export interface T2iPage {
    png: Buffer;
    width: number;
    height: number;
}
export type T2iPagesResult = {
    ok: true;
    pages: T2iPage[];
} | T2iFailure;
export interface T2iRenderer {
    render(text: string, options?: T2iOptions): T2iResult;
    renderPages(text: string, options?: T2iOptions, maxChars?: number, tolerance?: number): T2iPagesResult;
}
export declare function createTextImageRenderer(): T2iRenderer;
export declare function renderTextImage(text: string, options?: T2iOptions): T2iResult;
export declare function renderTextImagePages(text: string, options?: T2iOptions, maxChars?: number, tolerance?: number): T2iPagesResult;
