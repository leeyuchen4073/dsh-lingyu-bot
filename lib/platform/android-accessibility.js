import { describeError } from '../shared/error.js';
import { execFile } from 'node:child_process';
import process from 'node:process';
const DEFAULT_TIMEOUT_MS = 6000;
const SERVICE_REF = /^[A-Za-z0-9._]+\/[A-Za-z0-9._$]+$/;
const EXE_HOST = /\/data\/(?:user\/\d+|data)\/([A-Za-z0-9._]+)\//;
const DUMP_HEADER = 'android.accessibilityservice.AccessibilityService:';
const GET_LIST = 'settings get secure enabled_accessibility_services';
const GET_ENABLED = 'settings get secure accessibility_enabled';
const PUT_LIST = 'settings put secure enabled_accessibility_services ';
const PUT_ENABLED = 'settings put secure accessibility_enabled ';
let lastResolved;
let chain = Promise.resolve();
let pending = 0;
function defaultRun(command) {
    return new Promise((resolve, reject) => {
        execFile('su', ['-c', command], { encoding: 'utf8', timeout: DEFAULT_TIMEOUT_MS }, (error, stdout) => {
            if (error !== null)
                reject(error);
            else
                resolve(String(stdout).trim());
        });
    });
}
function probeContext(options) {
    return { log: options.log ?? (() => undefined), service: options.service ?? '' };
}
const hostFromPath = (path) => EXE_HOST.exec(path ?? '')?.[1];
function splitServices(raw) {
    return (raw.trim() === 'null' ? '' : raw).split(':').map(part => part.trim()).filter(part => part !== '');
}
function quoteForShell(value) {
    return "'" + value.replace(/'/g, "'\\''") + "'";
}
function trustedService(configured, log) {
    if (configured === '')
        return '';
    if (!SERVICE_REF.test(configured)) {
        log('debug', '无障碍服务：配置值「' + configured + '」不是 包名/类名 的形状，已忽略');
        return '';
    }
    return configured;
}
const isOwn = (service, pkg) => pkg !== undefined && SERVICE_REF.test(service) && service.startsWith(pkg + '/');
async function detectHostPackage(probe) {
    try {
        const fromArgv0 = hostFromPath(process.argv0);
        if (fromArgv0 !== undefined)
            return fromArgv0;
    }
    catch { }
    try {
        const uid = typeof process.getuid === 'function' ? process.getuid() : undefined;
        if (uid === undefined || uid < 0)
            return undefined;
        const out = await defaultRun(`pm list packages -U | grep " uid:${uid}$" || true`);
        for (const line of out.split('\n')) {
            const hit = /^package:([A-Za-z0-9._]+) uid:(\d+)$/.exec(line.trim());
            if (hit !== null && Number(hit[2]) === uid)
                return hit[1];
        }
    }
    catch { }
    return undefined;
}
async function componentFromDump(probe, pkg) {
    try {
        const out = await defaultRun(`pm dump ${pkg} | grep -A1 "${DUMP_HEADER}" || true`);
        return out.split(/\s+/).find(token => isOwn(token, pkg));
    }
    catch {
        return undefined;
    }
}
async function probeOwn(probe, existing) {
    const filled = trustedService(probe.service, probe.log);
    if (filled !== '')
        return { filled, listed: existing.find(service => service === filled) };
    const pkg = await detectHostPackage(probe);
    return { pkg, filled: '', listed: pkg === undefined ? undefined : existing.find(service => isOwn(service, pkg)) };
}
async function resolveOwn(probe, existing) {
    const { pkg, filled, listed } = await probeOwn(probe, existing);
    let own;
    if (filled !== '')
        own = { component: filled, source: 'config' };
    else if (pkg !== undefined) {
        if (listed !== undefined)
            own = { component: listed, source: 'enabled' };
        else if (lastResolved !== undefined && isOwn(lastResolved.component, pkg) && lastResolved.source !== 'config')
            own = lastResolved;
        else {
            const dumped = await componentFromDump(probe, pkg);
            if (dumped !== undefined)
                own = { component: dumped, source: 'pm dump' };
        }
    }
    if (own !== undefined)
        lastResolved = own;
    return own;
}
async function writeSettings(probe, next, enabled) {
    await defaultRun(PUT_LIST + quoteForShell(next.join(':')));
    await defaultRun(PUT_ENABLED + enabled);
}
async function addOwn(probe, existing) {
    const own = await resolveOwn(probe, existing);
    if (own === undefined) {
        probe.log('debug', '无障碍服务：探测不到（已启用列表 / pm dump / 配置都没有），跳过补回');
        return 'no-service';
    }
    probe.log('info', '无障碍服务：' + own.component + '（来源：' + (own.source === 'config' ? '配置' : own.source) + '）');
    if (existing.includes(own.component)) {
        try {
            if ((await defaultRun(GET_ENABLED)).trim() !== '1') {
                await defaultRun(PUT_ENABLED + '1');
                probe.log('info', '无障碍总开关关着，已补开（服务本来在列表里）');
            }
        }
        catch (error) {
            probe.log('info', '无障碍总开关检查失败（不影响启动）：' + shortError(error));
        }
        return 'already';
    }
    try {
        await writeSettings(probe, [...existing, own.component], '1');
    }
    catch (error) {
        probe.log('info', '无障碍补回：失败（不影响启动）：' + shortError(error));
        return 'failed';
    }
    probe.log('info', '无障碍补回：成功，当前服务列表 = ' + [...existing, own.component].join(':'));
    return 'added';
}
async function removeOwn(probe, existing) {
    const { listed } = await probeOwn(probe, existing);
    if (listed === undefined)
        return 'already';
    const next = existing.filter(service => service !== listed);
    try {
        await writeSettings(probe, next, next.length === 0 ? '0' : '1');
    }
    catch (error) {
        probe.log('info', '无障碍关闭失败（不影响启动）：' + shortError(error));
        return 'failed';
    }
    probe.log('info', '无障碍已关闭：' + (next.length === 0 ? '（列表已空，总开关归零）' : next.join(':')));
    return 'removed';
}
async function syncOnce(options) {
    if (process.platform !== 'android')
        return 'skipped';
    const probe = probeContext(options);
    let current;
    try {
        current = await defaultRun(GET_LIST);
    }
    catch (error) {
        probe.log('info', '无障碍' + (options.enabled === false ? '关闭' : '补回') + '：未执行（没有 root 或 su 不可用，不影响启动）：' + shortError(error));
        return 'no-root';
    }
    const existing = splitServices(current);
    return options.enabled === false ? removeOwn(probe, existing) : addOwn(probe, existing);
}
export function accessibilitySyncPending() { return pending > 0; }
export function syncAndroidAccessibility(options) {
    pending += 1;
    const task = chain.then(() => syncOnce(options)).catch(error => {
        try {
            options.log?.('info', '无障碍执行失败：' + shortError(error));
        }
        catch { /* 日志失败不影响队列 */ }
        return 'failed';
    }).finally(() => { pending -= 1; });
    chain = task.then(() => undefined, () => undefined);
    return task;
}
export async function getAccessibilityState(options = {}) {
    if (process.platform !== 'android')
        return { ok: false, hasOwn: false, accessibilityEnabled: false, raw: '' };
    const probe = probeContext(options);
    try {
        const services = splitServices(await defaultRun(GET_LIST));
        const accessibilityEnabled = (await defaultRun(GET_ENABLED)).trim() === '1';
        const { filled, listed } = await probeOwn(probe, services);
        const hasOwn = listed !== undefined;
        const cached = lastResolved?.source === 'config' && filled === '' ? undefined : lastResolved;
        const component = filled !== '' ? filled : listed ?? cached?.component;
        const source = filled !== '' ? 'config' : listed !== undefined ? 'enabled' : cached?.source;
        return { ok: true, hasOwn, accessibilityEnabled, raw: services.join(':'), component, source };
    }
    catch {
        return { ok: false, hasOwn: false, accessibilityEnabled: false, raw: '' };
    }
}
function shortError(error) {
    return describeError(error).trim().slice(0, 200);
}
