import type { Session } from '@deepseek-ai/dsh-session';
import type { ChatSession, SessionLog, SessionTitlePort } from '../types.js';
export declare const CHAT_CLAIMS_FILE = "chat-claims.json";
export declare const CLAIM_MAX_ENTRIES = 500;
/** 宿主 dsh-session-title 服务（dsh-base 提供）；ctx.get 取不到/抛错都归一 undefined，不冒泡。 */
export declare function resolveSessionTitle(host: unknown): SessionTitlePort | undefined;
export interface ChatTitlesOptions {
    stateDir: string;
    log?: SessionLog;
    /** config.titleSyncEnabled（默认关） */
    titleSyncEnabled?: boolean;
    /** 宿主标题服务；缺失 = 跳过同步 */
    service?: SessionTitlePort;
    /** config.firstMessageAsUser（默认开） */
    firstMessageAsUser?: boolean;
    now?: () => number;
    claimMaxEntries?: number;
}
export declare class ChatTitles {
    private readonly stateDir;
    private readonly log;
    private readonly now;
    private readonly maxClaims;
    private titleSyncEnabled;
    private readonly service;
    private firstMessageAsUser;
    private readonly claims;
    private readonly queue;
    private loading;
    constructor(options: ChatTitlesOptions);
    applyConfig(options: {
        titleSyncEnabled?: boolean;
        firstMessageAsUser?: boolean;
    }): void;
    get claimPath(): string;
    load(): Promise<void>;
    /**
     * 派发前调用（只对真正的 QQ 用户消息；旁观/问候/宿主注入不要调）：返回 true 表示 source.kind 应设 'user'。
     * 非 fresh（resume/接管）或已 claim 过（含重载前）都返回 false；同一 session 并发只有一次 true。
     */
    claimFirstUser(session: Pick<ChatSession, 'sessionId' | 'fresh'>): Promise<boolean>;
    /** 派发回合后调用：开关关/服务缺失/已钉住时不动作；get 同步抛或 refresh 拒绝都只 warn。 */
    syncTitle(session: Session): void;
    /** 每次 claim 已等落盘完成；stop 只等队列排空（没 claim 过不写空文件）。 */
    stop(): Promise<void>;
    private pruneClaims;
    private persistClaims;
}
