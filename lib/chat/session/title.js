import { describeError } from './chat.js';
/** 宿主 dsh-session-title 服务（dsh-base 提供）；ctx.get 取不到/抛错都归一 undefined，不冒泡。 */
export function resolveSessionTitle(host) {
    try {
        const ctx = host;
        if (ctx === undefined || ctx === null)
            return undefined;
        return ((typeof ctx.get === 'function' ? ctx.get('sessionTitle') : ctx.sessionTitle) ?? undefined);
    }
    catch {
        return undefined;
    }
}
export class ChatTitles {
    log;
    titleSyncEnabled;
    service;
    constructor(options) {
        this.log = options.log ?? (() => undefined);
        this.titleSyncEnabled = options.titleSyncEnabled;
        this.service = options.service;
    }
    applyConfig(titleSyncEnabled) { this.titleSyncEnabled = titleSyncEnabled; }
    /** 派发回合后调用：开关关/服务缺失/已钉住时不动作；get 同步抛或 refresh 拒绝都只 warn。 */
    syncTitle(session) {
        if (!this.titleSyncEnabled || this.service === undefined)
            return;
        const warn = (error) => { this.log('warn', '会话标题刷新失败 (' + String(session.id) + '): ' + describeError(error)); };
        try {
            const snapshot = this.service.get(session);
            if (snapshot?.source?.kind === 'user')
                return;
            void this.service.refresh(session).catch(warn);
        }
        catch (error) {
            warn(error);
        }
    }
}
