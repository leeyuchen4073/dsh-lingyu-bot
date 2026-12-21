export interface QqLoginQr {
    size: number;
    cells: number[];
}
export interface QqLoginState {
    ok: boolean;
    configured?: boolean;
    isLogin?: boolean;
    loginPhase?: string;
    loginError?: string;
    qrError?: string;
    qr?: QqLoginQr;
    error?: string;
    connected?: boolean;
}
export interface NapcatWebuiConfig {
    url: string;
    token: string;
}
export declare function getQqLoginState(webui: NapcatWebuiConfig): Promise<QqLoginState>;
export declare function refreshQqLoginQrcode(webui: NapcatWebuiConfig): Promise<QqLoginState>;
