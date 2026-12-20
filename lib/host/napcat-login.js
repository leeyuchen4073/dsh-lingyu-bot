import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const QRCodeCore = require('qrcode/lib/core/qrcode.js');
const bearerCache = new Map();
function apiBase(webuiUrl) {
    const raw = String(webuiUrl ?? '').trim();
    if (raw === '')
        throw new Error('WebUI 地址为空');
    let parsed;
    try {
        parsed = new URL(raw);
    }
    catch {
        throw new Error('WebUI 地址无效');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
        throw new Error('WebUI 地址须为 http(s)://');
    return parsed.origin + '/api';
}
async function postJson(url, body, bearer) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
        let response;
        try {
            response = await fetch(url, {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(bearer !== undefined ? { authorization: 'Bearer ' + bearer } : {}) },
                body: JSON.stringify(body),
                signal: controller.signal,
            });
        }
        catch (cause) {
            const detail = cause instanceof Error ? cause.message : String(cause);
            throw new Error('连不上 NapCat WebUI：' + detail);
        }
        let payload = null;
        try {
            payload = await response.json();
        }
        catch {
            payload = null;
        }
        if (!response.ok)
            throw new Error('NapCat WebUI HTTP ' + response.status);
        if (payload == null || typeof payload !== 'object')
            throw new Error('NapCat WebUI 返回格式不对');
        if (typeof payload.code === 'number' && payload.code !== 0)
            throw new Error(String(payload.message ?? ('错误码 ' + payload.code)));
        return payload.data;
    }
    finally {
        clearTimeout(timer);
    }
}
async function bearerFor(base, token, fresh) {
    const key = base + '\n' + token;
    if (!fresh) {
        const cached = bearerCache.get(key);
        if (cached !== undefined)
            return cached;
    }
    const hash = createHash('sha256').update(token + '.napcat').digest('hex');
    const data = await postJson(base + '/auth/login', { hash });
    const credential = data != null && typeof data.Credential === 'string' ? data.Credential : '';
    if (credential === '')
        throw new Error('WebUI Token 不正确');
    bearerCache.set(key, credential);
    return credential;
}
async function authedPost(base, token, path, body) {
    const bearer = await bearerFor(base, token, false);
    try {
        return await postJson(base + path, body ?? {}, bearer);
    }
    catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        if (/HTTP 401/i.test(message) || /unauthor/i.test(message)) {
            bearerCache.delete(base + '\n' + token);
            const retry = await bearerFor(base, token, true);
            return await postJson(base + path, body ?? {}, retry);
        }
        throw cause;
    }
}
function qrOf(text) {
    if (typeof text !== 'string' || text.trim() === '')
        return undefined;
    try {
        const qr = QRCodeCore.create(text, { errorCorrectionLevel: 'M' });
        return { size: qr.modules.size, cells: Array.from(qr.modules.data) };
    }
    catch {
        return undefined;
    }
}
export async function getQqLoginState(webui) {
    const token = String(webui.token ?? '').trim();
    if (token === '')
        return { ok: false, configured: false, error: '还没填 WebUI Token' };
    try {
        const base = apiBase(webui.url);
        const data = await authedPost(base, token, '/QQLogin/CheckLoginStatus');
        const info = data != null && typeof data === 'object' ? data : {};
        const isLogin = info.isLogin === true;
        let qrcode = typeof info.qrcodeurl === 'string' ? info.qrcodeurl : '';
        if (!isLogin && qrcode === '') {
            try {
                const fresh = await authedPost(base, token, '/QQLogin/GetQQLoginQrcode');
                if (fresh != null && typeof fresh.qrcode === 'string')
                    qrcode = fresh.qrcode;
            }
            catch { /* 码还没出来，等下一次轮询 */ }
        }
        const state = {
            ok: true,
            isLogin,
            loginPhase: typeof info.loginPhase === 'string' ? info.loginPhase : '',
            loginError: typeof info.loginError === 'string' ? info.loginError : '',
        };
        if (!isLogin) {
            const qr = qrOf(qrcode);
            if (qr !== undefined)
                state.qr = qr;
        }
        return state;
    }
    catch (cause) {
        return { ok: false, error: cause instanceof Error ? cause.message : String(cause) };
    }
}
export async function refreshQqLoginQrcode(webui) {
    const token = String(webui.token ?? '').trim();
    if (token === '')
        return { ok: false, configured: false, error: '还没填 WebUI Token' };
    try {
        const base = apiBase(webui.url);
        await authedPost(base, token, '/QQLogin/RefreshQRcode');
    }
    catch (cause) {
        return { ok: false, error: cause instanceof Error ? cause.message : String(cause) };
    }
    return await getQqLoginState(webui);
}
