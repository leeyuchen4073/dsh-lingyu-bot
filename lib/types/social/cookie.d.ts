/** 把浏览器 Cookie 串解析成名字小写的键值表；忽略空值，去掉首尾引号。 */
export declare function parseCookieJar(raw: string): Record<string, string>;
