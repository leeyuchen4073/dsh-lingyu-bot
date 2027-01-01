export interface SocialLoginState {
    ok: boolean;
    loggedIn: boolean;
    error?: string;
}
export interface BiliQr {
    size: number;
    cells: number[];
}
export interface BiliCredential {
    sessdata: string;
    bili_jct: string;
    buvid3: string;
    dedeuserid: string;
}
export type BiliLoginPhase = 'waiting' | 'scanned' | 'expired' | 'ok' | 'unknown';
export interface BiliState extends SocialLoginState {
    toolConflict?: boolean;
    loginPhase?: BiliLoginPhase;
    loginMessage?: string;
    qr?: BiliQr;
}
export interface TiebaCredential {
    bduss: string;
    stoken: string;
}
export type TiebaState = SocialLoginState;
