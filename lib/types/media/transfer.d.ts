export type MediaKind = 'image' | 'voice' | 'video' | 'file';
export type MediaLog = (level: 'debug' | 'info' | 'warn' | 'error', message: string) => void;
export declare const MEDIA_SUBDIRS: readonly ["pictures", "voices", "videos", "files"];
export interface MediaRef {
    kind: MediaKind;
    url?: string;
    file?: string;
}
/** 需要 OneBot 动作（get_image / get_record 等）的 hash 引用解析；由入站层注入，media 不碰连接。 */
export type HashResolver = (kind: MediaKind, file: string) => Promise<{
    url?: string;
    file?: string;
} | undefined>;
export interface ResolvedMedia {
    path: string;
    kind: MediaKind;
}
export interface MediaStoreOptions {
    /** config.mediaDir */
    dir: string;
    /** config.tempTtlHours；<=0 用 6 */
    ttlHours?: number;
    /** config.inboundImageMaxPx；<=0 不压缩 */
    imageMaxSize?: number;
    /** config.inboundFileMaxBytes；0 不限制 */
    maxBytes?: number;
    /** config.allowPrivateHosts；缺省 false（fail closed） */
    allowPrivateHosts?: boolean;
    /** config.fileRefRoots；空数组拒绝一切 file:// */
    fileRefRoots?: readonly string[];
    /** config.allowCidrs；非法条目在构造时抛错 */
    allowCidrs?: readonly string[];
    log?: MediaLog;
}
export interface FileToBase64Options {
    maxBytes: number;
    /** 必须显式传入（空数组 = 全部拒绝）；哪些目录放行由 actions 的策略决定。 */
    allowedRoots: readonly string[];
}
export declare function extForKind(kind: MediaKind): string;
export declare function mediaSubdirForExt(ext: string): string;
export declare function extForUrl(url: string, kind: MediaKind): string;
/** 入站文件名只取尾部白名单扩展名；原文件名绝不参与落盘路径。 */
export declare function extForInboundName(name: string): string;
export declare function sniffImageExt(head: Buffer): string | undefined;
/** 下载的图片按魔数改名：QQ 下载 URL 常不带扩展名，全按 .jpg 落盘会让宿主的 read_image 拒读。 */
export declare function matchImageExt(path: string, log?: MediaLog): Promise<string>;
/** 按 realpath 判断 target 是否落在 roots 内（分隔符边界，root /foo 不包含 /foobar）；缺失或越界返回 null。 */
export declare function resolveContainedPath(allowedRoots: readonly string[], target: string): Promise<string | null>;
/** 读本地文件为 base64://，受 maxBytes 与 allowedRoots 双重约束。 */
export declare function fileToBase64(path: string, options: FileToBase64Options): Promise<string>;
export declare function isUrl(value: string): boolean;
export declare class MediaStore {
    dir: string;
    private ttlMs;
    private imageMaxSize;
    private maxBytes;
    private allowPrivateHosts;
    private fileRefRoots;
    private allowCidrs;
    private readonly log;
    constructor(options: MediaStoreOptions);
    /** 设置热应用：原地换选项（dir/过期/图片压缩上限/下载限制白名单）。 */
    applyConfig(options: MediaStoreOptions): void;
    ensure(): Promise<void>;
    /** 新落盘路径：media_<时间戳>_<uuid8><白名单扩展名>，按类型放子目录；扩展名先过白名单，路径不接收外部文件名。 */
    freshPath(ext: string): Promise<string>;
    /** 只清 media_* 与 stt_*（状态文件如 chat-sessions.json 同目录，不能碰）；stt_* 是 asr 工作目录的命名约定。 */
    cleanupExpired(): Promise<void>;
    resolve(ref: MediaRef, resolveHash: HashResolver): Promise<ResolvedMedia | undefined>;
    private resolveInner;
    private resolveValue;
    private exceedsCap;
    private refuseCap;
    private writeBase64;
    private copyFileRef;
    /**
     * 下载到临时目录：仅 http/https；私网/环回默认拒绝（allowPrivateHosts 或 allowCidrs 例外）；
     * 重定向逐跳复检（最多 3 跳）；整次下载共用 30s 时限；边读边按 maxBytes 截断（<=0/undefined 不限）。
     */
    downloadUrl(url: string, ext: string, maxBytes?: number): Promise<string>;
}
