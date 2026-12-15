/**
 * 标题同步 + firstMessageAsUser。
 * - claim：会话第一条真正的 QQ 用户消息按 source.kind='user' 注入，宿主才会自动起标题；记号按 sessionId 落
 *   stateDir/chat-claims.json，幂等且只认本实例新建（fresh）的会话，接管/恢复/重载后不再重复按 user 注入。
 * - 标题同步：派发后按 titleSyncEnabled 触发宿主 dsh-session-title refresh；用户钉住的标题（source.kind='user'）
 *   永不覆盖；服务缺失/失败静默降级（仅 warn）。
 */
import { join } from 'node:path';
import { atomicWriteJson, readJsonFile, SerialQueue } from '../../shared/store.js';
import { describeError } from './chat.js';
export const CHAT_CLAIMS_FILE = 'chat-claims.json';
export const CLAIM_MAX_ENTRIES = 500;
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
    stateDir;
    log;
    now;
    maxClaims;
    titleSyncEnabled;
    service;
    firstMessageAsUser;
    claims = new Map();
    queue = new SerialQueue();
    loading;
    constructor(options) {
        this.stateDir = options.stateDir;
        this.log = options.log ?? (() => undefined);
        this.now = options.now ?? (() => Date.now());
        this.titleSyncEnabled = options.titleSyncEnabled === true;
        this.service = options.service;
        this.firstMessageAsUser = options.firstMessageAsUser !== false;
        this.maxClaims = options.claimMaxEntries !== undefined && Number.isFinite(options.claimMaxEntries) && options.claimMaxEntries > 0
            ? Math.floor(options.claimMaxEntries)
            : CLAIM_MAX_ENTRIES;
    }
    applyConfig(options) {
        if (options.titleSyncEnabled !== undefined)
            this.titleSyncEnabled = options.titleSyncEnabled;
        if (options.firstMessageAsUser !== undefined)
            this.firstMessageAsUser = options.firstMessageAsUser;
    }
    get claimPath() { return this.stateDir === '' ? '' : join(this.stateDir, CHAT_CLAIMS_FILE); }
    load() {
        this.loading ??= (async () => {
            const file = this.claimPath;
            if (file === '')
                return;
            const result = await readJsonFile(file);
            if (!result.ok) {
                if (result.reason === 'invalid')
                    this.log('warn', 'chat-claims 文件损坏，按空记录继续: ' + describeError(result.error));
                return;
            }
            if (result.value === null || typeof result.value !== 'object' || Array.isArray(result.value))
                return;
            for (const [sessionId, at] of Object.entries(result.value)) {
                if (typeof at === 'number' && Number.isFinite(at) && at > 0)
                    this.claims.set(sessionId, at);
            }
            this.pruneClaims();
        })();
        return this.loading;
    }
    /**
     * 派发前调用（只对真正的 QQ 用户消息；旁观/问候/宿主注入不要调）：返回 true 表示 source.kind 应设 'user'。
     * 非 fresh（resume/接管）或已 claim 过（含重载前）都返回 false；同一 session 并发只有一次 true。
     */
    async claimFirstUser(session) {
        if (!this.firstMessageAsUser || !session.fresh)
            return false;
        const sessionId = String(session.sessionId);
        if (sessionId === '')
            return false;
        await this.load();
        if (this.claims.has(sessionId))
            return false;
        this.claims.set(sessionId, this.now());
        this.pruneClaims();
        await this.persistClaims();
        return true;
    }
    /** 派发回合后调用：开关关/服务缺失/已钉住时不动作；get 同步抛或 refresh 拒绝都只 warn。 */
    syncTitle(session) {
        if (!this.titleSyncEnabled || this.service === undefined)
            return;
        try {
            const snapshot = this.service.get(session);
            if (snapshot?.source?.kind === 'user')
                return;
            void this.service.refresh(session).catch((error) => {
                this.log('warn', '会话标题刷新失败 (' + String(session.id) + '): ' + describeError(error));
            });
        }
        catch (error) {
            this.log('warn', '会话标题刷新失败 (' + String(session.id) + '): ' + describeError(error));
        }
    }
    /** 每次 claim 已等落盘完成；stop 只等队列排空（没 claim 过不写空文件）。 */
    async stop() { await this.queue.idle(); }
    pruneClaims() {
        if (this.claims.size <= this.maxClaims)
            return;
        const keep = [...this.claims.entries()].sort((a, b) => b[1] - a[1]).slice(0, this.maxClaims);
        this.claims.clear();
        for (const [sessionId, at] of keep)
            this.claims.set(sessionId, at);
    }
    async persistClaims() {
        const file = this.claimPath;
        if (file === '')
            return;
        const payload = Object.fromEntries(this.claims);
        try {
            await this.queue.run(() => atomicWriteJson(file, payload));
        }
        catch (error) {
            this.log('warn', 'chat-claims 落盘失败: ' + describeError(error));
        }
    }
}
