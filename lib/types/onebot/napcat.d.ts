export interface NapcatActionSpec {
    name: string;
    summary: string;
    /** 参数名；带 `?` 后缀的是可选参数，其余必填。 */
    params: readonly string[];
    defaultAllowed?: true;
}
/** 顺序即默认白名单顺序：前 16 条必须与 config.napcatApiAllow 缺省值逐项一致（napcat.spec 防漂移）。 */
export declare const NAPCAT_ACTIONS: readonly NapcatActionSpec[];
export declare const DEFAULT_NAPCAT_API_ALLOW: readonly string[];
