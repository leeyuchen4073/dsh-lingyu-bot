import type { T2iOptions } from './render.js';
export { BODY_FONT_SIZE, CARD_LAYOUT_WIDTH, CARD_WIDTH } from './render.js';
export type { T2iOptions } from './render.js';
/**
 * 失败原因：unavailable = canvas 原生模块加载不可用（require 失败 / 缺导出）；no-font = 找不到可用 CJK 字体；
 * render-failed = 字体初始化 / 解析 / 布局 / 绘制 / 编码失败（空文本也算）。
 */
export type T2iFailureReason = 'unavailable' | 'no-font' | 'render-failed';
export type T2iResult = {
    ok: true;
    png: Buffer;
    width: number;
    height: number;
} | {
    ok: false;
    reason: T2iFailureReason;
    message: string;
};
export interface T2iRenderer {
    /** 不抛异常：成功给 png + 尺寸，失败给带原因的结果；message 供上层记日志。 */
    render(text: string, options?: T2iOptions): T2iResult;
}
export declare function createTextImageRenderer(): T2iRenderer;
/** 渲染 Markdown 文本为 PNG 卡片；不抛异常，失败看返回值的 reason。 */
export declare function renderTextImage(text: string, options?: T2iOptions): T2iResult;
