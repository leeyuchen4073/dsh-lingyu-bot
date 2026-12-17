export declare const REPLY_MIDS_FILE = "reply-mids.json";
export declare const REPLY_MID_MAX_PER_CHAT = 200;
export declare const REPLY_MID_MAX_CHATS = 100;
export declare const REPLY_MID_SAVE_DEBOUNCE_MS = 1000;
export interface ReplyMidIo {
    readText?: (file: string) => string;
    writeText?: (file: string, text: string) => void;
}
export declare class ReplyMidLedger {
    private readonly chats;
    private file;
    private io;
    private timer;
    private dirty;
    attach(file: string, io?: ReplyMidIo): void;
    load(): void;
    record(chatId: string, messageId: string, at?: number): number | undefined;
    resolve(chatId: string, token: string): string | undefined;
    forget(chatId: string): void;
    reset(): void;
    flush(): void;
    stop(): void;
    private prune;
    private schedule;
    private clearTimer;
    private touch;
}
export declare function formatShortMid(seq: number): string;
export declare const replyMidLedger: ReplyMidLedger;
