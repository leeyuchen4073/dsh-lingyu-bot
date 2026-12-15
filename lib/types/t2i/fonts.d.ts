import type { WidthSource } from './layout.js';
/** 模块加载期绝不 require 原生插件；类型只在编译期引用。 */
export type CanvasApi = typeof import('@napi-rs/canvas');
export type CharClass = 'emoji' | 'zwj' | 'ascii' | 'cjk';
export interface FontConfig {
    fontFiles?: readonly string[];
    fontFamilies?: readonly string[];
    monoFamilies?: readonly string[];
}
interface FontkitFace {
    postscriptName?: string;
    characterSet: Iterable<number>;
    glyphForCodePoint(cp: number): unknown;
    createSubset(): {
        includeGlyph(glyph: unknown): void;
        encode(): Buffer;
    };
}
export interface FontkitModule {
    openSync(path: string): {
        fonts?: FontkitFace[];
    };
}
export interface FontManagerDeps {
    canvas: CanvasApi;
    /** 无 CJK 家族时的系统字体扫描目录 / Noto SC TTC 路径；默认值含 Android 的 /system/fonts、/product/fonts 等。 */
    systemFontDirs?: readonly string[];
    notoFiles?: readonly string[];
    /** 测试注入；默认惰性 require('fontkit')。 */
    loadFontkit?: () => FontkitModule | undefined;
    /** 只测家族解析时关掉「实画 中/国 看墨迹」校验；真机渲染保持开启。 */
    verifyInk?: boolean;
}
export declare const SYSTEM_FONT_DIRS: string[];
export declare const NOTO_SC_TTC_FILES: string[];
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
    /** 非致命问题（注册 / 扫描 / 抽 face 失败、fontkit 缺失）：no-font 时随消息给上层记日志。 */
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
    /**
     * 兜底：从 Noto TTC 抽 SC face 再注册。优先内存注册（GlobalFonts.register(Buffer)）；旧版 addon
     * 没有它时落临时文件，注册后立刻删除——不缓存临时字体，也不交给 media 的 TTL 清理。
     */
    private extractNotoScFace;
    private registerExtractedFace;
}
export {};
