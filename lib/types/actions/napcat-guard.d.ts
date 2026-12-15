export { DEFAULT_NAPCAT_API_ALLOW } from '../onebot/napcat.js';
export declare const NAPCAT_API_DENY: readonly string[];
export declare const NAPCAT_API_LIST_ACTION = "list";
export declare function normalizeActionName(action: string): string;
export declare function isDeniedAction(action: string): boolean;
export interface NapcatApiConfig {
    allow?: readonly string[];
    fileRoots?: readonly string[];
}
export interface NapcatRules {
    /** 缺省白名单且未配放行目录：工具说明与行为走固定 legacy 文案。 */
    legacy: boolean;
    all: boolean;
    allow: string[];
    fileRoots: string[];
}
export declare function resolveNapcatRules(config: NapcatApiConfig | undefined): NapcatRules;
export declare function napcatConfigWarnings(config: NapcatApiConfig | undefined): string[];
export declare function napcatToolDescription(r: NapcatRules): string;
export declare function napcatActionDescription(r: NapcatRules): string;
export declare function napcatApiListing(r: NapcatRules): Record<string, unknown>;
export declare function checkNapcatAction(action: unknown, r: NapcatRules): string | undefined;
export interface LocalPathCandidate {
    where: string;
    value: string;
}
export declare function looksLikeLocalPath(value: string): boolean;
export declare function collectLocalPathCandidates(params: unknown): LocalPathCandidate[];
export declare function checkNapcatParamPaths(params: unknown, r: NapcatRules): Promise<string | undefined>;
