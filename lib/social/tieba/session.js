import { parseTiebaCookie, readTiebaCredential, saveTiebaCredential, tiebaCredentialFile } from './login.js';
import { removeSocialCredential } from '../credentials.js';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const TBS_URL = 'http://tieba.baidu.com/dc/common/tbs';
const TIMEOUT_MS = 15_000;
function cookieOf(cred) {
    return 'BDUSS=' + cred.bduss + (cred.stoken === '' ? '' : '; STOKEN=' + cred.stoken);
}
async function verifyTiebaCredential(cred) {
    try {
        const res = await fetch(TBS_URL, {
            headers: { 'user-agent': UA, referer: 'https://tieba.baidu.com/', cookie: cookieOf(cred) },
            redirect: 'manual',
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok)
            return { ok: false, message: 'HTTP ' + res.status };
        const data = await res.json();
        if (Number(data.is_login) !== 1 || typeof data.tbs !== 'string' || data.tbs === '')
            return { ok: false, message: 'Cookie 已失效或未登录' };
        return { ok: true, message: '' };
    }
    catch (error) {
        return { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
}
export function hasTiebaCredential(stateDir) {
    return readTiebaCredential(stateDir) !== undefined;
}
export async function getTiebaState(stateDir) {
    const cred = readTiebaCredential(stateDir);
    if (cred === undefined)
        return { ok: true, loggedIn: false };
    const checked = await verifyTiebaCredential(cred);
    if (checked.ok)
        return { ok: true, loggedIn: true };
    return { ok: false, loggedIn: false, error: '贴吧登录状态检查失败：' + checked.message };
}
export async function importTiebaCookie(stateDir, raw) {
    const cred = parseTiebaCookie(raw);
    const checked = await verifyTiebaCredential(cred);
    if (!checked.ok)
        throw new Error('这个贴吧 Cookie 用不了：' + checked.message);
    saveTiebaCredential(stateDir, cred);
    return { ok: true, loggedIn: true };
}
export function logoutTieba(stateDir) {
    removeSocialCredential(tiebaCredentialFile(stateDir));
    return { ok: true, loggedIn: false };
}
