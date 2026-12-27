/** 出站文本清洗与分段。 */
import type { OutboundSegment } from '../types.js';
import { isPlainHeader } from '../../shared/plain-envelope.js';
export { isPlainHeader };
export interface OutboundCleanOptions {
    promptStyle?: 'tag' | 'plain';
}
export interface BubbleGapConfig {
    bubbleGapBaseMs?: number;
    bubbleGapJitter?: number;
    bubbleGapMinMs?: number;
    bubbleGapMaxMs?: number;
}
export interface ForwardBlockNode {
    name: string;
    content: string;
}
export declare function stripMarkdown(text: string): string;
export declare const FORWARD_BLOCK_RE: RegExp;
export declare function extractForwardBlocks(text: string, defaultName: string): {
    body: string;
    nodes: ForwardBlockNode[];
};
export declare function scanSensitive(text: string, patterns: readonly string[]): string[];
export declare function textOfContentBlocks(content: readonly {
    type?: string;
    text?: string;
}[] | undefined): string;
export declare const SILENCE_TOKEN = "[[\u4E0D\u56DE]]";
export declare function isSilenceText(text: string): boolean;
export declare function splitAtSegments(text: string): OutboundSegment[];
export declare function stripAcpNoise(text: string): string;
export declare function sanitizeAcpSegments(segments: OutboundSegment[]): OutboundSegment[];
export declare function filterBlankTextSegments(segments: OutboundSegment[]): OutboundSegment[];
export declare function collapseRepeats(raw: string): string;
export declare function cutLeakedEnvelope(raw: string): string;
export declare function cutPlainEcho(text: string, whole: 'drop' | 'keep'): string;
export declare function cleanOutboundText(raw: string, options?: OutboundCleanOptions): string;
export declare function stripToolCallResidue(text: string): string;
export declare function scrubLeftoverMarkers(raw: string): string;
export declare function isAsideOnly(text: string): boolean;
export declare function stripBoundaryLeakage(text: string, options?: OutboundCleanOptions): string;
export declare function splitBubbles(text: string): string[];
export declare function bubbleGapMs(next: string, config?: BubbleGapConfig): number;
export declare const SEGMENTS_INTERVAL_MAX_MS = 3000;
export declare function clampSegmentsInterval(ms: number): number;
