export type MediaKind = 'image' | 'voice' | 'video' | 'file';
export type MediaLog = (level: 'debug' | 'info' | 'warn' | 'error', message: string) => void;
export declare const MEDIA_SUBDIRS: readonly ["pictures", "voices", "videos", "files"];
export interface MediaRef {
    kind: MediaKind;
    url?: string;
    file?: string;
}
export type HashResolver = (kind: MediaKind, file: string) => Promise<{
    url?: string;
    file?: string;
} | undefined>;
export interface ResolvedMedia {
    path: string;
    kind: MediaKind;
}
export interface MediaStoreOptions {
    dir: string;
    ttlHours?: number;
    imageMaxSize?: number;
    maxBytes?: number;
    allowPrivateHosts?: boolean;
    fileRefRoots?: readonly string[];
    allowCidrs?: readonly string[];
    log?: MediaLog;
}
export interface FileToBase64Options {
    maxBytes: number;
    allowedRoots: readonly string[];
}
export declare function extForKind(kind: MediaKind): string;
export declare function mediaSubdirForExt(ext: string): string;
export declare function extForUrl(url: string, kind: MediaKind): string;
export declare function extForInboundName(name: string): string;
export declare function sniffImageExt(head: Buffer): string | undefined;
export declare function matchImageExt(path: string, log?: MediaLog): Promise<string>;
export declare function resolveContainedPath(allowedRoots: readonly string[], target: string): Promise<string | null>;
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
    applyConfig(options: MediaStoreOptions): void;
    ensure(): Promise<void>;
    freshPath(ext: string): Promise<string>;
    cleanupExpired(): Promise<void>;
    resolve(ref: MediaRef, resolveHash: HashResolver): Promise<ResolvedMedia | undefined>;
    private resolveInner;
    private resolveValue;
    private exceedsCap;
    private refuseCap;
    private writeBase64;
    private copyFileRef;
    /** 下载到临时目录；逐跳复检、30s 总时限、按 maxBytes 截断。 */
    downloadUrl(url: string, ext: string, maxBytes?: number): Promise<string>;
}
