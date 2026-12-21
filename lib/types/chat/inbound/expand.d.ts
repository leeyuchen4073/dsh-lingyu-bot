import type { MediaStore } from '../../media/index.js';
import type { ChatId, ChatSettings, SessionLog } from '../types.js';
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
    inboundFileMaxBytes: number;
    promptStyle: 'tag' | 'plain';
    settings?: ChatSettings;
    log: SessionLog;
    trace?(event: InboundTraceEvent): void;
}
export interface ForwardExpansion {
    text: string;
    media: InboundMediaRef[];
}
export declare function buildBody(ctx: ExpandContext, text: string, media: readonly InboundMediaRef[], chatId: ChatId): Promise<string>;
export declare function expandQuote(ctx: ExpandContext, messageId: string, verifiedData: unknown, chatId: ChatId): Promise<string>;
export declare function expandForward(ctx: ExpandContext, forwardId: string, depth?: number, visited?: Set<string>): Promise<ForwardExpansion>;
