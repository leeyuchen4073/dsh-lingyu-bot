/** WebUI 地址归一化：补 scheme、剥掉末尾 /webui，反代保留路径前缀。 */
export interface WebuiEndpoints {
    origin: string;
    basePath: string;
    apiBase: string;
    webuiUrl: string;
}
export type WebuiParseResult = {
    ok: true;
    endpoints: WebuiEndpoints;
} | {
    ok: false;
    error: 'empty' | 'invalid' | 'scheme';
};
export declare function parseWebui(raw: string): WebuiParseResult;
export declare function webuiApiBase(raw: string): string;
export declare function webuiOpenUrl(raw: string, token?: string): string | undefined;
