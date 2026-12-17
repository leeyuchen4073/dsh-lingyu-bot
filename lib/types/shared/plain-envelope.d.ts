export declare const PLAIN_INDENT = "\u3000\u3000";
export declare function isPlainHeader(line: string): boolean;
export declare function parsePlainEnvelope(text: string): {
    header: string;
    body: string;
} | null;
