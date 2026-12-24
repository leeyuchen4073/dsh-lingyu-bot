export declare const MAX_FILE_BYTES: number;
export declare const MAX_DIMENSION = 1024;
export declare const MAX_FRAMES = 150;
export interface GifSheetResult {
    frames: number;
    picked: number;
    /** 单帧（格）尺寸；整张拼图 = width*columns × height*rows。 */
    width: number;
    height: number;
    columns: number;
    rows: number;
    output: string;
}
export interface GifFramesOptions {
    enabled: boolean;
    columns?: number;
    rows?: number;
}
/** 解 GIF 并拼图；任何失败都抛错，静默降级在 gifFrames。 */
export declare function gifSheet(input: string, output: string, layout?: {
    columns?: number;
    rows?: number;
}): Promise<GifSheetResult>;
/** 收到 .gif 时按列 × 行拼分帧图（默认 2×3，最大 3×4）；关闭、非 GIF 或任何失败都返回 undefined（绝不挡住消息）。 */
export declare function gifFrames(path: string, options: GifFramesOptions): Promise<string | undefined>;
