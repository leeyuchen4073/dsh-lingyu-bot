import type { WidthSource } from './layout.js';
export type CanvasApi = typeof import('@napi-rs/canvas');
export type CharClass = 'emoji' | 'zwj' | 'ascii' | 'cjk';
export interface FontConfig {
    fontFiles?: readonly string[];
    fontFamilies?: readonly string[];
    monoFamilies?: readonly string[];
}
export interface FontManagerDeps {
    canvas: CanvasApi;
    systemFontDirs?: readonly string[];
}
export declare const SYSTEM_FONT_DIRS: string[];
export declare function loadCanvasModule(): CanvasApi;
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
    get cjkChain(): readonly string[];
    get issues(): readonly string[];
    familyFor(cls: CharClass): string | undefined;
    codeFamilyFor(cls: CharClass): string | undefined;
    private ctx;
    private textMetric;
    charWidth(ch: string, family: string, size: number): number;
    ascent(family: string, size: number): number;
    descent(family: string, size: number): number;
    emojiWidth(size: number): number;
    width(ch: string, size: number, code: boolean): number;
    private inkCheck;
    private judge;
    private init;
    private scanSystemFonts;
}
