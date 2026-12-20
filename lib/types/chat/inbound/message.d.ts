import type { MediaRef, MediaStore } from '../../media/index.js';
import type { MessageSegment } from '../../onebot/types.js';
import { PLAIN_INDENT, isPlainHeader, parsePlainEnvelope } from '../../shared/plain-envelope.js';
export { PLAIN_INDENT, isPlainHeader, parsePlainEnvelope };
import type { ChatId, ChatSettings, SessionLog, UserRole } from '../types.js';
export interface InboundTraceEvent {
    stage: string;
    ok?: boolean;
    reason?: string;
    data?: Record<string, unknown>;
}
export interface InboundTranscriber {
    enabled: boolean;
    transcribe(file: string): Promise<string>;
}
export interface ExpandContext {
    call(action: string, params: Record<string, unknown>): Promise<unknown>;
    media: MediaStore;
    transcriber: InboundTranscriber;
    gifFramesEnabled: boolean;
    inboundFileMaxBytes: number;
    promptStyle: 'tag' | 'plain';
    settings?: ChatSettings;
    log: SessionLog;
    trace?(event: InboundTraceEvent): void;
}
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
export interface ForwardExpansion {
    text: string;
    media: InboundMediaRef[];
}
export declare const VOICE_TURN_PREFIX = "[\u5C0F\u7231\u8BED\u97F3]";
export declare function faceDisplay(id: string): string;
export declare function parseInbound(segments: readonly MessageSegment[] | undefined): ParsedInbound;
export declare function sanitizeNickname(nickname: string): string;
export declare const whoOf: (nickname: string | undefined, userId: string | undefined) => string;
export declare function formatClock(seconds: number): string;
export declare function formatShortClock(seconds: number): string;
export declare function displayNameOf(source: {
    card?: unknown;
    nickname?: unknown;
    user_id?: unknown;
    userId?: unknown;
} | undefined, fallback?: string): string;
export declare function buildDirectMessagePrefix(nickname: string, userId: string, seconds: number, messageId?: string, voice?: boolean): string;
export declare function buildGroupMessagePrefix(nickname: string, userId: string, mentioned: boolean, role: UserRole, restricted: boolean, seconds: number, messageId?: string): string;
export declare const RESTRICTED_PREFIX = "[\u53D7\u9650\u7528\u6237] ";
export declare function buildPlainDirectHeader(nickname: string, userId: string, seconds: number, messageId?: string, voice?: boolean): string;
export declare function buildPlainPokeHeader(nickname: string, userId: string, seconds: number, messageId?: string): string;
export declare function buildPlainGroupPokeHeader(nickname: string, userId: string, role: UserRole, restricted: boolean, seconds: number, messageId?: string): string;
export declare function buildPlainGroupHeader(nickname: string, userId: string, mentioned: boolean, role: UserRole, restricted: boolean, seconds: number, messageId?: string): string;
export declare function indentPlainBody(content: string): string;
export declare function wrapPlainMessage(header: string, content: string): string;
export declare function neutralizeEnvelopeTags(content: string): string;
export declare function wrapUserMessage(content: string): string;
export interface EnvelopeInput {
    promptStyle: 'tag' | 'plain';
    kind: 'private' | 'group';
    nickname: string;
    userId: string;
    mentioned: boolean;
    role: UserRole;
    restricted: boolean;
    time: number;
    shortMid?: string;
    voiceTurn: boolean;
    poke: boolean;
    quoted: boolean;
    injected?: boolean;
    injectFrom?: string;
    content: string;
}
export declare function composeEnvelope(input: EnvelopeInput): string;
export declare function detectExplicitMention(segments: readonly MessageSegment[] | undefined, selfId: string, botQQ: string, atAll?: boolean): boolean;
export declare function detectMention(segments: readonly MessageSegment[] | undefined, selfId: string, botQQ: string, options?: {
    reply?: boolean;
    atAll?: boolean;
}): boolean;
export declare function detectWakeName(text: string, names: readonly string[]): boolean;
export declare function stripLeadingBotMention(text: string, segments: readonly MessageSegment[] | undefined, selfId: string, botQQ: string): string;
export declare function numericReplyId(messageId: string): number | undefined;
export declare function buildBody(ctx: ExpandContext, text: string, media: readonly InboundMediaRef[], chatId: ChatId): Promise<string>;
export declare function expandQuote(ctx: ExpandContext, messageId: string, verifiedData?: unknown): Promise<string>;
export declare function expandForward(ctx: ExpandContext, forwardId: string, depth?: number, visited?: Set<string>): Promise<ForwardExpansion>;
