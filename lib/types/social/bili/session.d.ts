import type { BiliState } from '../types.js';
export declare function hasBiliCredential(stateDir: string): boolean;
export declare function getBiliState(stateDir: string): Promise<BiliState>;
export declare function importBiliCookie(stateDir: string, raw: string): Promise<BiliState>;
export declare function logoutBili(stateDir: string): Promise<BiliState>;
export declare function refreshBiliQr(stateDir: string): Promise<BiliState>;
