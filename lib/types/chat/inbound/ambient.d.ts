/**
 * 群聊 ambient 桶：别人之间的互戳 / 撤回 / 进退群 / 管理/禁言/上传等事件先攒着，下次给机器人开口时作为
 * 「[你不在的时候]」事件流水注入（在 <msg> 封套内 / plain 缩进块内），只带一次。
 */
import type { NoticeEvent } from '../../onebot/types.js';
import type { ChatId } from '../types.js';
export declare const AMBIENT_MAX = 12;
export declare class AmbientStore {
    readonly max: number;
    private readonly byChat;
    constructor(max?: number);
    push(chatId: ChatId, line: unknown): void;
    drain(chatId: ChatId): string[];
    get(chatId: ChatId): string[];
    size(): number;
}
export declare function formatAmbientBlock(lines: readonly string[] | undefined): string;
/** 封套内注入：tag 插在最后一个 </msg> 前；plain 并进缩进正文；认不出信封返回 null（调用方留着下次带）。 */
export declare function injectAmbientBlock(text: string, lines: readonly string[]): string | null;
/** 撤回/进退群/管理/禁言/上传 → 一行 ambient；非群聊、自己参与的、无信息的事件返回 null。 */
export declare function ambientLineForNotice(notice: NoticeEvent, selfId: string): string | null;
