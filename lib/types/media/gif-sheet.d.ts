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
export type GifSheetFn = (input: string, output: string) => Promise<unknown>;
export interface GifFramesNoteOptions {
    enabled: boolean;
    /** 测试注入点；生产用 gifSheet。 */
    sheet?: GifSheetFn;
}
/** 解 GIF 并拼图；任何失败都抛错，静默降级在 gifFramesNote。 */
export declare function gifSheet(input: string, output: string): Promise<GifSheetResult>;
/** 收到 .gif 时在旁边拼最多六格（2 列，最多 3 行）分帧图；关闭、非 GIF 或任何失败都返回空串（绝不挡住消息）。 */
export declare function gifFramesNote(path: string, options: GifFramesNoteOptions): Promise<string>;
