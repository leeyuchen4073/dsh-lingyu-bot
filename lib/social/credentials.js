import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
export function socialPath(stateDir, ...parts) {
    return join(stateDir, 'social', ...parts);
}
export function socialCredentialFile(stateDir, fileName) {
    return socialPath(stateDir, fileName);
}
export function saveSocialCredential(file, data) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
    if (process.platform !== 'win32') {
        try {
            chmodSync(file, 0o600);
        }
        catch { /* 收紧失败也不影响登录 */ }
    }
    return file;
}
export function readSocialCredential(file) {
    try {
        if (!existsSync(file))
            return undefined;
        const data = JSON.parse(readFileSync(file, 'utf8'));
        return data !== null && typeof data === 'object' && !Array.isArray(data) ? data : undefined;
    }
    catch {
        return undefined;
    }
}
export function removeSocialCredential(file) {
    rmSync(file, { force: true });
}
