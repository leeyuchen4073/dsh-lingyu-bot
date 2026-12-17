/** 会话标题同步。 */
import type { Session } from '@deepseek-ai/dsh-session';
import type { SessionLog, SessionTitlePort } from '../types.js';
/** 宿主 dsh-session-title 服务（dsh-base 提供）；ctx.get 取不到/抛错都归一 undefined，不冒泡。 */
export declare function resolveSessionTitle(host: unknown): SessionTitlePort | undefined;
export interface ChatTitlesOptions {
    titleSyncEnabled: boolean;
    log?: SessionLog;
    /** 宿主标题服务；缺失 = 跳过同步 */
    service?: SessionTitlePort;
}
export declare class ChatTitles {
    private readonly log;
    private titleSyncEnabled;
    private readonly service;
    constructor(options: ChatTitlesOptions);
    applyConfig(titleSyncEnabled: boolean): void;
    /** 派发回合后调用：开关关/服务缺失/已钉住时不动作；get 同步抛或 refresh 拒绝都只 warn。 */
    syncTitle(session: Session): void;
}
