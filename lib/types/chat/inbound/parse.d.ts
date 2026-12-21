/** 入站解析：消息段 → 文本与媒体引用（无业务依赖）。 */
import type { MediaRef } from '../../media/index.js';
import type { MessageSegment } from '../../onebot/types.js';
export interface InboundMediaRef extends MediaRef {
    fileId?: string;
    name?: string;
    subType?: string;
    stickerLabel?: string;
}
export interface ParsedInbound {
    text: string;
    media: InboundMediaRef[];
    replyId?: string;
    forwardId?: string;
}
export declare function faceDisplay(id: string): string;
export declare function parseInbound(segments: readonly MessageSegment[] | undefined): ParsedInbound;
export declare function detectExplicitMention(segments: readonly MessageSegment[] | undefined, selfId: string, botQQ: string, atAll?: boolean): boolean;
export declare function detectMention(segments: readonly MessageSegment[] | undefined, selfId: string, botQQ: string, options?: {
    reply?: boolean;
    atAll?: boolean;
}): boolean;
export declare function detectWakeName(text: string, names: readonly string[]): boolean;
export declare function stripLeadingBotMention(text: string, segments: readonly MessageSegment[] | undefined, selfId: string, botQQ: string): string;
export declare function numericReplyId(messageId: string): number | undefined;
