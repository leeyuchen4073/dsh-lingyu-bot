import type { InboundEvent } from '../onebot/types.js';
export declare const INBOX_FILE = "qq-inbox.jsonl";
export declare function inboxRotatedFile(generation: number): string;
export declare const INBOX_MAX_BYTES: number;
export declare const INBOX_KEEP_ROTATED = 2;
export declare const INBOX_WRITE_WARN_WINDOW_MS: number;
export interface InboxDecision {
    stage: string;
    ok: boolean;
    reason?: string;
}
export interface InboxLine {
    v: 1;
    ts: number;
    kind: string;
    event: InboundEvent;
    decision?: InboxDecision;
}
export interface InboundRecorderOptions {
    dir: string;
    redact?: boolean;
    maxBytes?: number;
    keepRotated?: number;
    now?: () => number;
    log?: (level: 'warn', message: string) => void;
}
export declare function redactDigits(text: string): string;
/** 深拷贝并把所有字符串里的 6 位以上数字串打码（QQ 号/群号/消息 id 等），数值型时间戳保留。 */
export declare function redactEvent(event: InboundEvent): InboundEvent;
export interface InboundRecordSession {
    note(event: {
        stage: string;
        ok?: boolean;
        reason?: string;
    }): void;
    end(): void;
}
export declare function runWithRecord<T>(session: InboundRecordSession | undefined, fn: () => T): T;
export declare function currentRecord(): InboundRecordSession | undefined;
export declare class InboundRecorder {
    private readonly dir;
    readonly redact: boolean;
    private readonly maxBytes;
    private readonly keepRotated;
    private readonly nowFn;
    private readonly log;
    private writeChain;
    private dirEnsured;
    private lastWriteWarnAt;
    private readonly stats;
    constructor(options: InboundRecorderOptions);
    begin(event: InboundEvent): InboundRecordSession;
    private write;
    private fileAtCap;
    private rotate;
    flush(): Promise<void>;
    getStats(): {
        written: number;
        writeFailures: number;
        rotated: number;
    };
}
