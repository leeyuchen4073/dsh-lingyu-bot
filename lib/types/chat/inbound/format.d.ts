import type { UserRole } from '../types.js';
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
export declare function buildDirectMessagePrefix(nickname: string, userId: string, seconds: number, messageId?: string): string;
export declare function buildGroupMessagePrefix(nickname: string, userId: string, mentioned: boolean, role: UserRole, restricted: boolean, seconds: number, messageId?: string): string;
export declare const RESTRICTED_PREFIX = "[\u53D7\u9650\u7528\u6237] ";
export declare function buildPlainDirectHeader(nickname: string, userId: string, seconds: number, messageId?: string): string;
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
    poke: boolean;
    quoted: boolean;
    injected?: boolean;
    injectFrom?: string;
    content: string;
}
export declare function composeEnvelope(input: EnvelopeInput): string;
