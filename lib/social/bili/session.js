import { biliCredentialFile, biliLoginPoll, biliLoginStart, parseBiliCookie, saveBiliCredential } from './login.js';
import { readBiliCredential, biliVerifyCredential } from './api.js';
import { removeSocialCredential } from '../credentials.js';
import { hasBiliToolConflict } from './conflict.js';
const LOGIN_TTL_MS = 170_000;
const POLL_GAP_MS = 900;
let pending;
let running;
export function hasBiliCredential(stateDir) {
    return readBiliCredential(stateDir) !== undefined;
}
async function startPending(now) {
    const started = await biliLoginStart();
    return { key: started.key, qr: started.qr, startedAt: now, polledAt: 0, phase: 'waiting' };
}
async function advance(stateDir) {
    const base = { ok: true, toolConflict: hasBiliToolConflict() };
    if (hasBiliCredential(stateDir))
        return { ...base, loggedIn: true };
    try {
        const now = Date.now();
        if (pending === undefined || now - pending.startedAt > LOGIN_TTL_MS)
            pending = await startPending(now);
        if (hasBiliCredential(stateDir)) {
            pending = undefined;
            return { ...base, loggedIn: true };
        }
        const current = pending;
        if (now - current.polledAt >= POLL_GAP_MS) {
            current.polledAt = now;
            const result = await biliLoginPoll(current.key);
            // 轮询期间可能已导入 Cookie 或刷新了二维码，不能再用旧 pending
            if (hasBiliCredential(stateDir)) {
                if (pending === current)
                    pending = undefined;
                return { ...base, loggedIn: true };
            }
            if (pending !== current) {
                const latest = pending;
                if (latest === undefined)
                    return { ...base, loggedIn: false, loginPhase: 'waiting' };
                return {
                    ...base,
                    loggedIn: false,
                    loginPhase: latest.phase,
                    qr: latest.qr,
                    ...(latest.message !== undefined ? { loginMessage: latest.message } : {}),
                };
            }
            if (result.state === 'ok' && result.credential !== undefined) {
                saveBiliCredential(stateDir, result.credential);
                pending = undefined;
                return { ...base, loggedIn: true };
            }
            if (result.state === 'expired') {
                pending = await startPending(Date.now());
                return { ...base, loggedIn: false, loginPhase: 'waiting', qr: pending.qr };
            }
            current.phase = result.state;
            current.message = result.message;
        }
        const latest = pending ?? current;
        return {
            ...base,
            loggedIn: false,
            loginPhase: latest.phase,
            qr: latest.qr,
            ...(latest.message !== undefined ? { loginMessage: latest.message } : {}),
        };
    }
    catch (error) {
        return {
            ok: false,
            toolConflict: hasBiliToolConflict(),
            loggedIn: false,
            error: 'B站登录状态获取失败：' + (error instanceof Error ? error.message : String(error)),
        };
    }
}
export function getBiliState(stateDir) {
    if (running === undefined) {
        running = advance(stateDir).finally(() => { running = undefined; });
    }
    return running;
}
export async function importBiliCookie(stateDir, raw) {
    const cred = parseBiliCookie(raw);
    const checked = await biliVerifyCredential(cred);
    if (!checked.ok)
        throw new Error('这个 Cookie 好像用不了：' + checked.message);
    saveBiliCredential(stateDir, cred);
    pending = undefined;
    return { ok: true, loggedIn: true, toolConflict: hasBiliToolConflict() };
}
export async function logoutBili(stateDir) {
    removeSocialCredential(biliCredentialFile(stateDir));
    pending = undefined;
    if (running !== undefined) {
        try {
            await running;
        }
        catch { /* 旧轮询不影响退出 */ }
    }
    return getBiliState(stateDir);
}
export async function refreshBiliQr(stateDir) {
    const base = { ok: true, toolConflict: hasBiliToolConflict() };
    if (hasBiliCredential(stateDir))
        return { ...base, loggedIn: true };
    try {
        pending = await startPending(Date.now());
        if (hasBiliCredential(stateDir)) {
            pending = undefined;
            return { ...base, loggedIn: true };
        }
        return { ...base, loggedIn: false, loginPhase: 'waiting', qr: pending.qr };
    }
    catch (error) {
        return { ok: false, toolConflict: hasBiliToolConflict(), loggedIn: false, error: 'B站二维码刷新失败：' + (error instanceof Error ? error.message : String(error)) };
    }
}
