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
