export declare const MAX_DECODE_EDGE = 8192;
export declare function webpToPngBase64(src: string, maxBytes: number): Promise<string | undefined>;
export declare function shrinkImage(src: string, maxSize: number): Promise<string | undefined>;
