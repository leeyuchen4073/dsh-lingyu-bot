export interface NapcatActionSpec {
    name: string;
    summary: string;
    /** 参数名；带 `?` 后缀的是可选参数，其余必填。 */
    params: readonly string[];
    defaultAllowed?: true;
}
/** 动作目录顺序与 defaultAllowed 标记共源；旧默认白名单测试对照这里（防漂移）。 */
export declare const NAPCAT_ACTIONS: readonly NapcatActionSpec[];
export declare const DEFAULT_NAPCAT_API_ALLOW: readonly string[];
