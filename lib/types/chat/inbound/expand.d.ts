import type { MediaStore } from '../../media/index.js';
import type { ChatId, ChatSettings, SessionLog, TurnImage } from '../types.js';
import type { InboundMediaRef } from './parse.js';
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
    gifFramesColumns: number;
    gifFramesRows: number;
    inboundFileMaxBytes: number;
    promptStyle: 'tag' | 'plain';
    selfId?: string;
    settings?: ChatSettings;
    images?: TurnImage[];
    log: SessionLog;
    trace?(event: InboundTraceEvent): void;
}
export interface ForwardExpansion {
    text: string;
    media: InboundMediaRef[];
}
export interface BuiltBody {
    content: string;
    fallback: string;
}
export declare function buildBody(ctx: ExpandContext, text: string, media: readonly InboundMediaRef[], chatId: ChatId, source?: TurnImage['source']): Promise<BuiltBody>;
export declare function isCrossChatQuote(chatId: ChatId | undefined, raw: unknown, selfId?: string): boolean;
export declare function expandQuote(ctx: ExpandContext, messageId: string, verifiedData: unknown, chatId: ChatId): Promise<{
    text: string;
    fallback: string;
}>;
export declare function expandForward(ctx: ExpandContext, forwardId: string, depth?: number, visited?: Set<string>): Promise<ForwardExpansion>;
