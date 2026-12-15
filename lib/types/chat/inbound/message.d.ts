import type { MediaRef, MediaStore } from '../../media/index.js';
import type { MessageSegment } from '../../onebot/types.js';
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
    /** 该消息所属 chat 的运行态设置（lastImagePath / pendingImageRef）；缺省只读不写。 */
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
/** 秒（Unix）→ 本地 YYYY-MM-DD HH:MM；无效时间退回现在。 */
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
export declare const PLAIN_INDENT = "\u3000\u3000";
export declare function indentPlainBody(content: string): string;
export declare function wrapPlainMessage(header: string, content: string): string;
export declare function isPlainHeader(line: string): boolean;
export declare function parsePlainEnvelope(text: string): {
    header: string;
    body: string;
} | null;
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
    content: string;
}
/** 生成最终信封文本（tag/plain 与 outbound/chat-tails 的识别格式一致）；正文数据总在边界内。 */
export declare function composeEnvelope(input: EnvelopeInput): string;
/** 显式 @ 机器人（atAll 仅当配置开启）；私聊返回 false。 */
export declare function detectExplicitMention(segments: readonly MessageSegment[] | undefined, selfId: string, botQQ: string, atAll?: boolean): boolean;
/** 是否算叫到机器人：显式 @、引用（引用即叫 / reply 段自称 qq=bot）、@全体；引用作者核验由调用方做。 */
export declare function detectMention(segments: readonly MessageSegment[] | undefined, selfId: string, botQQ: string, options?: {
    reply?: boolean;
    atAll?: boolean;
}): boolean;
/** 唤醒词只认消息开头（startsWith，大小写不敏感、两端去空白）；句中偶然出现不误唤醒。 */
export declare function detectWakeName(text: string, names: readonly string[]): boolean;
/** 去掉开头的 @机器人（按首段判断，不靠文本前缀切）；没有则原样返回。 */
export declare function stripLeadingBotMention(text: string, segments: readonly MessageSegment[] | undefined, selfId: string, botQQ: string): string;
/** 十进制消息 id 严格校验（负数/大整数保留，非法/溢出返回 undefined，不发 get_msg）。 */
export declare function numericReplyId(messageId: string): number | undefined;
/** 把段文本里的媒体占位符替换成本地路径标注；语音等 STT 完成再返回（只派发一次）。 */
export declare function buildBody(ctx: ExpandContext, text: string, media: readonly InboundMediaRef[], chatId: ChatId): Promise<string>;
/** 展开引用：get_msg（或用核验时已取到的响应）；被引用消息是合并转发时同步展开；图片落盘注记。 */
export declare function expandQuote(ctx: ExpandContext, messageId: string, verifiedData?: unknown): Promise<string>;
/** 展开合并转发（NapCat/OneBot 各种节点形状），返回带 id 的头部 + 逐行 `名字: 正文`；失败/空给原因码占位，不抛。 */
export declare function expandForward(ctx: ExpandContext, forwardId: string, depth?: number, visited?: Set<string>): Promise<ForwardExpansion>;
