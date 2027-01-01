import { createRequire } from 'node:module';
import { parseCookieJar } from '../cookie.js';
import { saveSocialCredential, socialCredentialFile } from '../credentials.js';
const require = createRequire(import.meta.url);
const QRCodeCore = require('qrcode/lib/core/qrcode.js');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const QR_GENERATE_URL = 'https://passport.bilibili.com/x/passport-login/web/qrcode/generate?source=main-fe-header';
const QR_POLL_URL = 'https://passport.bilibili.com/x/passport-login/web/qrcode/poll?qrcode_key=';
const FINGERPRINT_URL = 'https://api.bilibili.com/x/frontend/finger/spi';
export function biliQrOf(text) {
    if (text.trim() === '')
        return undefined;
    try {
        const qr = QRCodeCore.create(text, { errorCorrectionLevel: 'M' });
        return { size: qr.modules.size, cells: Array.from(qr.modules.data) };
    }
    catch {
        return undefined;
    }
}
function pickCookies(list) {
    const jar = {};
    const want = {
        SESSDATA: 'sessdata',
        bili_jct: 'bili_jct',
        DedeUserID: 'dedeuserid',
        buvid3: 'buvid3',
    };
    for (const raw of list) {
        const first = String(raw).split(';')[0] ?? '';
        const index = first.indexOf('=');
        if (index <= 0)
            continue;
        const name = first.slice(0, index).trim();
        const value = first.slice(index + 1).trim();
        const key = want[name];
        if (key !== undefined)
            jar[key] = value;
    }
    return jar;
}
async function ensureBuvid3(jar) {
    if (jar.buvid3 !== undefined && jar.buvid3 !== '')
        return jar;
    try {
        const response = await fetch(FINGERPRINT_URL, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
        const payload = await response.json();
        const value = payload?.data?.b_3;
        if (typeof value === 'string' && value !== '')
            jar.buvid3 = value;
    }
    catch { /* 拿不到就算了 */ }
    return jar;
}
export async function biliLoginStart() {
    const response = await fetch(QR_GENERATE_URL, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
    const payload = await response.json();
    const data = payload?.data;
    if (typeof data?.qrcode_key !== 'string' || typeof data?.url !== 'string' || data.qrcode_key === '' || data.url === '') {
        throw new Error('B站二维码生成失败：' + (typeof payload?.message === 'string' && payload.message !== '' ? payload.message : '返回里没有 qrcode_key'));
    }
    const qr = biliQrOf(data.url);
    if (qr === undefined)
        throw new Error('B站二维码画不出来：链接是空的');
    return { key: data.qrcode_key, url: data.url, qr };
}
export async function biliLoginPoll(key) {
    const response = await fetch(QR_POLL_URL + encodeURIComponent(key) + '&source=main-fe-header', {
        headers: { 'User-Agent': UA },
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
    });
    const headers = response.headers;
    const setCookies = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
    let body = {};
    try {
        body = await response.json();
    }
    catch { /* poll 有时返回空体 */ }
    const code = body?.data?.code;
    if (code === 0) {
        const jar = await ensureBuvid3(pickCookies(setCookies));
        if (typeof jar.sessdata !== 'string' || jar.sessdata === '') {
            return { state: 'unknown', message: '登录成功了，但响应里没有 SESSDATA' };
        }
        return {
            state: 'ok',
            credential: {
                sessdata: jar.sessdata,
                bili_jct: jar.bili_jct ?? '',
                buvid3: jar.buvid3 ?? '',
                dedeuserid: jar.dedeuserid ?? '',
            },
        };
    }
    const map = { 86101: 'waiting', 86090: 'scanned', 86038: 'expired' };
    const state = typeof code === 'number' && map[code] !== undefined ? map[code] : 'unknown';
    return { state, ...(typeof body?.message === 'string' && body.message !== '' ? { message: body.message } : {}) };
}
/** 从浏览器 Cookie 串里挑出需要的四个字段（名字不分大小写，SESSDATA 必须有）。 */
export function parseBiliCookie(raw) {
    const jar = parseCookieJar(raw);
    if (jar.sessdata === undefined)
        throw new Error('Cookie 里没找到 SESSDATA，检查一下粘贴的内容');
    return {
        sessdata: jar.sessdata,
        bili_jct: jar.bili_jct ?? '',
        buvid3: jar.buvid3 ?? '',
        dedeuserid: jar.dedeuserid ?? '',
    };
}
export function biliCredentialFile(stateDir) {
    return socialCredentialFile(stateDir, 'bili.json');
}
export function saveBiliCredential(stateDir, credential) {
    return saveSocialCredential(biliCredentialFile(stateDir), credential);
}
