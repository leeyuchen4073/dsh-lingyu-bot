import type { BiliCredential, BiliLoginPhase, BiliQr } from '../types.js';
export declare function biliQrOf(text: string): BiliQr | undefined;
export declare function biliLoginStart(): Promise<{
    key: string;
    url: string;
    qr: BiliQr;
}>;
export declare function biliLoginPoll(key: string): Promise<{
    state: BiliLoginPhase;
    credential?: BiliCredential;
    message?: string;
}>;
/** 从浏览器 Cookie 串里挑出需要的四个字段（名字不分大小写，SESSDATA 必须有）。 */
export declare function parseBiliCookie(raw: string): BiliCredential;
export declare function biliCredentialFile(stateDir: string): string;
export declare function saveBiliCredential(stateDir: string, credential: BiliCredential): string;
