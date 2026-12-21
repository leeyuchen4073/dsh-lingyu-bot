import type { WidthSource } from './layout.js';
/** 模块加载期绝不 require 原生插件；类型只在编译期引用。 */
export type CanvasApi = typeof import('@napi-rs/canvas');
export type CharClass = 'emoji' | 'zwj' | 'ascii' | 'cjk';
export interface FontConfig {
    fontFiles?: readonly string[];
    fontFamilies?: readonly string[];
    monoFamilies?: readonly string[];
}
export interface FontManagerDeps {
    canvas: CanvasApi;
    /** 系统字体枚举不到中文时的扫描目录；默认值含 Android 的 /system/fonts、/product/fonts 等。 */
    systemFontDirs?: readonly string[];
}
export declare const SYSTEM_FONT_DIRS: string[];
/** 首次渲染时才加载原生 canvas（require 自身有缓存）；缺失/坏掉时抛错，由 index 转成 unavailable。 */
export declare function loadCanvasModule(): CanvasApi;
/** 字符分类只影响选字体：emoji 单独走彩色字体，0x2E80 以下在代码里走等宽，其余按 CJK。 */
export declare function classifyChar(ch: string): CharClass;
export declare class FontManager implements WidthSource {
    private readonly env;
    private readonly cjkFamilies;
    private readonly issueList;
    private readonly widths;
    private readonly verdicts;
    private monoFamily;
    private emojiFamily;
    private measureCtx;
    private usableFlag;
    private constructor();
    static create(config: FontConfig | undefined, deps: FontManagerDeps): FontManager;
    get usable(): boolean;
    /** 解析出的 CJK 回退链（首项即正文实际用到的家族）。 */
    get cjkChain(): readonly string[];
    /** 非致命问题（注册 / 扫描失败）：no-font 时随消息给上层记日志。 */
    get issues(): readonly string[];
    familyFor(cls: CharClass): string | undefined;
    codeFamilyFor(cls: CharClass): string | undefined;
    private ctx;
    private textMetric;
    charWidth(ch: string, family: string, size: number): number;
    ascent(family: string, size: number): number;
    descent(family: string, size: number): number;
    emojiWidth(size: number): number;
    /** 布局用的单字符宽度；与 render.drawRuns 同一套家族 / 字号 / 回退规则（measure == draw）。 */
    width(ch: string, size: number, code: boolean): number;
    private inkCheck;
    private judge;
    private init;
    private scanSystemFonts;
}
