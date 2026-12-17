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
export declare function injectAmbientBlock(text: string, lines: readonly string[]): string | null;
export declare function ambientLineForNotice(notice: NoticeEvent, selfId: string): string | null;
