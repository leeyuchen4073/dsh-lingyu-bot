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
    /** 绑定持久文件并读回；损坏/不存在都当空账本。 */
    attach(file: string, io?: ReplyMidIo): void;
    load(): void;
    /** 记一条收到的消息，返回短号；空 message_id 不占号。 */
    record(chatId: string, messageId: string, at?: number): number | undefined;
    /** 解析引用目标：`#N` 查本 chat 账本；真实 message_id（不带 #）原样放行；解不出返回 undefined。 */
    resolve(chatId: string, token: string): string | undefined;
    forget(chatId: string): void;
    reset(): void;
    /** 立即原子落盘；没改过不写；写盘失败不影响记账（保持 dirty，下次再试）。 */
    flush(): void;
    stop(): void;
    private prune;
    private schedule;
    private clearTimer;
}
export declare function formatShortMid(seq: number): string;
/** 进程级单例：bridge 启动时 attach(join(stateDir, REPLY_MIDS_FILE))、停止 stop()；测试用独立实例。 */
export declare const replyMidLedger: ReplyMidLedger;
