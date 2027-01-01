/** 把浏览器 Cookie 串解析成名字小写的键值表；忽略空值，去掉首尾引号。 */
export function parseCookieJar(raw) {
    const jar = {};
    const text = String(raw ?? '').trim().replace(/^cookie\s*:\s*/i, '');
    for (const part of text.split(/[;\r\n]+/)) {
        const index = part.indexOf('=');
        if (index <= 0)
            continue;
        const name = part.slice(0, index).trim().toLowerCase();
        const value = part.slice(index + 1).trim().replace(/^["']+|["']+$/g, '').trim();
        if (name === '' || value === '')
            continue;
        jar[name] = value;
    }
    return jar;
}
