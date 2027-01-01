import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { webuiApiBase } from './webui-url.js';
const require = createRequire(import.meta.url);
const QRCodeCore = require('qrcode/lib/core/qrcode.js');
const bearerCache = new Map();
const bearerInFlight = new Map();
const BEARER_TTL_MS = 10 * 60 * 1000;
const BEARER_MAX = 16;
function bearerCacheGet(key) {
    const entry = bearerCache.get(key);
    if (entry === undefined)
        return undefined;
    if (entry.expiresAt <= Date.now()) {
        bearerCache.delete(key);
        return undefined;
    }
    return entry.credential;
}
function bearerCacheSet(key, credential) {
    bearerCache.delete(key);
    bearerCache.set(key, { credential, expiresAt: Date.now() + BEARER_TTL_MS });
    while (bearerCache.size > BEARER_MAX) {
        const oldest = bearerCache.keys().next().value;
        if (oldest === undefined)
            break;
        bearerCache.delete(oldest);
    }
}
class WebuiAuthError extends Error {
}
function isAuthFailure(message) {
    return /unauthor|未授权/i.test(message);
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
            throw response.status === 401 || response.status === 403
                ? new WebuiAuthError('NapCat WebUI HTTP ' + response.status)
                : new Error('NapCat WebUI HTTP ' + response.status);
        if (payload == null || typeof payload !== 'object')
            throw new Error('NapCat WebUI 返回格式不对');
        if (typeof payload.code === 'number' && payload.code !== 0) {
            const message = String(payload.message ?? ('错误码 ' + payload.code));
            throw isAuthFailure(message) || payload.code === 401 ? new WebuiAuthError(message) : new Error(message);
        }
        return payload.data;
    }
    finally {
        clearTimeout(timer);
    }
}
async function bearerFor(base, token, fresh) {
    const key = base + '\n' + token;
    if (!fresh) {
        const cached = bearerCacheGet(key);
        if (cached !== undefined)
            return cached;
        const pending = bearerInFlight.get(key);
        if (pending !== undefined)
            return pending;
    }
    const request = (async () => {
        const hash = createHash('sha256').update(token + '.napcat').digest('hex');
        const data = await postJson(base + '/auth/login', { hash });
        const credential = data != null && typeof data.Credential === 'string' ? data.Credential : '';
        if (credential === '')
            throw new Error('WebUI Token 不正确');
        bearerCacheSet(key, credential);
        return credential;
    })();
    if (!fresh) {
        bearerInFlight.set(key, request);
        try {
            return await request;
        }
        finally {
            if (bearerInFlight.get(key) === request)
                bearerInFlight.delete(key);
        }
    }
    return await request;
}
async function authedPost(base, token, path, body) {
    const attempt = async (fresh) => {
        const bearer = await bearerFor(base, token, fresh);
        return await postJson(base + path, body ?? {}, bearer);
    };
    try {
        return await attempt(false);
    }
    catch (cause) {
        if (!(cause instanceof WebuiAuthError))
            throw cause;
        bearerCache.delete(base + '\n' + token);
        return await attempt(true);
    }
}
function qrTextOf(value) {
    if (value == null || typeof value !== 'object')
        return '';
    for (const key of ['qrcodeurl', 'qrcodeUrl', 'qrcode', 'url']) {
        const text = value[key];
        if (typeof text === 'string' && text !== '')
            return text;
    }
    return '';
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
        const base = webuiApiBase(webui.url);
        const data = await authedPost(base, token, '/QQLogin/CheckLoginStatus');
        const info = data != null && typeof data === 'object' ? data : {};
        const isLogin = info.isLogin === true;
        let qrcode = qrTextOf(info);
        let qrError = '';
        if (!isLogin && qrcode === '') {
            try {
                const fresh = await authedPost(base, token, '/QQLogin/GetQQLoginQrcode');
                qrcode = qrTextOf(fresh);
            }
            catch (cause) {
                qrError = cause instanceof Error ? cause.message : String(cause);
            }
        }
        const state = {
            ok: true,
            configured: true,
            isLogin,
            loginPhase: typeof info.loginPhase === 'string' ? info.loginPhase : '',
            loginError: typeof info.loginError === 'string' ? info.loginError : '',
        };
        if (qrError !== '')
            state.qrError = qrError;
        if (!isLogin) {
            const qr = qrOf(qrcode);
            if (qr !== undefined)
                state.qr = qr;
        }
        return state;
    }
    catch (cause) {
        return { ok: false, configured: true, error: cause instanceof Error ? cause.message : String(cause) };
    }
}
export async function refreshQqLoginQrcode(webui) {
    const token = String(webui.token ?? '').trim();
    if (token === '')
        return { ok: false, configured: false, error: '还没填 WebUI Token' };
    try {
        const base = webuiApiBase(webui.url);
        await authedPost(base, token, '/QQLogin/RefreshQRcode');
    }
    catch (cause) {
        return { ok: false, configured: true, error: cause instanceof Error ? cause.message : String(cause) };
    }
    return await getQqLoginState(webui);
}
