/**
 * 戳一戳：别人互相戳 → ambient 一行；戳机器人 → 伪消息（私聊直接；群聊补 @机器人 段过 @ 门），同一发起者 3 秒内只响应一次。
 * 只认目标为机器人（缺 target_id 视为戳机器人）且非自己发起的戳；pokeEnabled 由 pipeline 先判。
 */
import type { MessageEvent, NoticeEvent } from '../../onebot/types.js';
import type { SessionLog } from '../types.js';
export declare const POKE_THROTTLE_MS = 3000;
export declare const POKE_THROTTLE_MAX = 200;
export declare const POKE_THROTTLE_KEEP_MS = 60000;
export interface PokeResult {
    ambient?: string;
    pseudo?: MessageEvent;
}
export interface PokeHandlerOptions {
    selfId(): string;
    now?(): number;
    log?: SessionLog;
}
export declare class PokeHandler {
    private readonly throttle;
    private readonly selfId;
    private readonly now;
    private readonly log;
    constructor(options: PokeHandlerOptions);
    handle(notice: NoticeEvent): PokeResult | null;
}
