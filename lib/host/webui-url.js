export function parseWebui(raw) {
    const text = String(raw ?? '').trim();
    if (text === '')
        return { ok: false, error: 'empty' };
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) && !/^https?:\/\//i.test(text))
        return { ok: false, error: 'scheme' };
    let parsed;
    try {
        parsed = new URL(/^https?:\/\//i.test(text) ? text : 'http://' + text);
    }
    catch {
        return { ok: false, error: 'invalid' };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
        return { ok: false, error: 'scheme' };
    const pathname = parsed.pathname.replace(/\/+$/, '');
    const basePath = /\/webui$/i.test(pathname) ? pathname.slice(0, -6).replace(/\/+$/, '') : pathname;
    return {
        ok: true,
        endpoints: {
            origin: parsed.origin,
            basePath,
            apiBase: parsed.origin + basePath + '/api',
            webuiUrl: parsed.origin + basePath + '/webui',
        },
    };
}
export function webuiApiBase(raw) {
    const parsed = parseWebui(raw);
    if (parsed.ok)
        return parsed.endpoints.apiBase;
    if (parsed.error === 'empty')
        throw new Error('WebUI 地址为空');
    if (parsed.error === 'scheme')
        throw new Error('WebUI 地址须为 http(s)://');
    throw new Error('WebUI 地址无效');
}
export function webuiOpenUrl(raw, token) {
    const parsed = parseWebui(raw);
    if (!parsed.ok)
        return undefined;
    const target = new URL(parsed.endpoints.webuiUrl);
    const secret = String(token ?? '').trim();
    if (secret !== '')
        target.searchParams.set('token', secret);
    return target.toString();
}
