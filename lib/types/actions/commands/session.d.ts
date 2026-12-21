import type { ChatId } from '../../chat/index.js';
import type { CommandContext } from '../commands.js';
import type { SessionPreviewEvent } from '../commands.js';
export declare const NEW_SESSION_NOTICE: "✅ 已开启新会话。";
export declare const SESSION_PREVIEW_MAX_CHARS = 40;
export declare function isRealUserMessageSource(source: {
    kind?: string;
} | undefined): boolean;
export declare function truncatePreview(text: string, maxLength: number): string;
export declare function sessionPreviewFromEvents(events: readonly SessionPreviewEvent[], maxLength?: number): string;
export declare function shortSessionId(id: string): string;
export declare function resetSession(ctx: CommandContext, chatId: ChatId, withTail: boolean): Promise<void>;
export declare function cmdSession(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
