import { parseCookieJar } from '../cookie.js';
import { readSocialCredential, saveSocialCredential, socialCredentialFile } from '../credentials.js';
export function tiebaCredentialFile(stateDir) {
    return socialCredentialFile(stateDir, 'tieba.json');
}
export function parseTiebaCookie(raw) {
    const jar = parseCookieJar(raw);
    const bduss = jar.bduss ?? '';
    if (bduss === '')
        throw new Error('Cookie 里没找到 BDUSS（需要贴吧网页登录后的完整 Cookie）');
    return { bduss, stoken: jar.stoken ?? '' };
}
export function saveTiebaCredential(stateDir, credential) {
    return saveSocialCredential(tiebaCredentialFile(stateDir), credential);
}
export function readTiebaCredential(stateDir) {
    const data = readSocialCredential(tiebaCredentialFile(stateDir));
    if (data === undefined)
        return undefined;
    const bduss = String(data.bduss ?? '');
    if (bduss === '')
        return undefined;
    return { bduss, stoken: String(data.stoken ?? '') };
}
