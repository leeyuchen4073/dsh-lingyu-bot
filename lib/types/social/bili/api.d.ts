import type { BiliCredential } from '../types.js';
export declare function readBiliCredential(stateDir: string): BiliCredential | undefined;
export declare function biliVerifyCredential(cred: BiliCredential): Promise<{
    ok: boolean;
    message: string;
}>;
export declare function biliWhoami(stateDir: string): Promise<Record<string, unknown>>;
export declare function biliSearch(stateDir: string, args: Record<string, unknown>): Promise<unknown>;
export declare function biliRecommend(stateDir: string, args: Record<string, unknown>): Promise<unknown>;
export declare function biliHot(stateDir: string, args: Record<string, unknown>): Promise<unknown>;
export declare function biliRank(stateDir: string, args: Record<string, unknown>): Promise<unknown>;
export declare function biliVideoInfo(stateDir: string, args: Record<string, unknown>): Promise<unknown>;
export declare function biliSubtitle(stateDir: string, args: Record<string, unknown>): Promise<unknown>;
export declare function biliComments(stateDir: string, args: Record<string, unknown>): Promise<unknown>;
export declare function biliDanmaku(stateDir: string, args: Record<string, unknown>): Promise<unknown>;
export declare function biliCover(stateDir: string, args: Record<string, unknown>): Promise<unknown>;
export declare function biliFrames(stateDir: string, args: Record<string, unknown>): Promise<unknown>;
