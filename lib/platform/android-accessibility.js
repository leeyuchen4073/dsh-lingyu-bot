import { execFile } from 'node:child_process';
import { readlink } from 'node:fs/promises';
const DEFAULT_TIMEOUT_MS = 6000;
const SERVICE_REF = /^[A-Za-z0-9._]+\/[A-Za-z0-9._$]+$/;
const EXE_HOST = /\/data\/(?:user\/\d+|data)\/([A-Za-z0-9._]+)\//;
const DUMP_HEADER = 'android.accessibilityservice.AccessibilityService:';
const GET_LIST = 'settings get secure enabled_accessibility_services';
const GET_ENABLED = 'settings get secure accessibility_enabled';
const PUT_LIST = 'settings put secure enabled_accessibility_services ';
const PUT_ENABLED = 'settings put secure accessibility_enabled ';
// 面板在服务被摘掉后仍要显示上次定下来的组件与来源。
let lastResolved;
/** 测试缝：清掉上次探测结果，避免用例间串状态。 */
export function resetAndroidAccessibilityForTest() {
    lastResolved = undefined;
}
function defaultRun(command, timeoutMs) {
    return new Promise((resolve, reject) => {
        execFile('su', ['-c', command], { encoding: 'utf8', timeout: timeoutMs }, (error, stdout) => {
            if (error !== null)
                reject(error);
            else
                resolve(String(stdout).trim());
        });
    });
}
function probeContext(options) {
    const uidOfHost = typeof process.getuid === 'function' ? process.getuid.bind(process) : () => undefined;
    return {
        run: options.run ?? defaultRun,
        timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        log: options.log ?? (() => undefined),
        argv0: options.argv0 ?? (() => process.argv0),
        exeLink: options.exeLink ?? (() => readlink('/proc/self/exe')),
        uid: options.uid ?? (() => uidOfHost()),
        service: options.service ?? '',
    };
}
function hostFromPath(path) {
    return EXE_HOST.exec(path ?? '')?.[1];
}
function splitServices(raw) {
    return (raw.trim() === 'null' ? '' : raw).split(':').map(part => part.trim()).filter(part => part !== '');
}
// 整串只加一层单引号：别人的条目内容是系统里的原值，可能带引号 / $，只原样写回，不解析、不筛选。
function quoteForShell(value) {
    return "'" + value.replace(/'/g, "'\\''") + "'";
}
function trustedService(configured, pkg, log) {
    if (configured === '')
        return '';
    if (!SERVICE_REF.test(configured)) {
        log('debug', '无障碍服务：配置值「' + configured + '」不是 包名/类名 的形状，已忽略');
        return '';
    }
    if (pkg === undefined || configured.startsWith(pkg + '/'))
        return configured;
    log('warn', 'androidAccessibilityService 不属于本宿主包名，已忽略：' + configured + '（本宿主包名 ' + pkg + '）');
    return '';
}
function isOwn(service, pkg) {
    return pkg !== undefined && SERVICE_REF.test(service) && service.startsWith(pkg + '/');
}
function sourceLabel(source) {
    if (source === 'enabled')
        return 'enabled';
    if (source === 'pm dump')
        return 'pm dump';
    return '配置';
}
async function detectHostPackage(probe) {
    // Android 的 /proc/self/exe 指向 linker64，真实路径在 argv0，所以先看 argv0。
    try {
        const fromArgv0 = hostFromPath(probe.argv0());
        if (fromArgv0 !== undefined)
            return fromArgv0;
    }
    catch { }
    try {
        const fromExe = hostFromPath(await probe.exeLink());
        if (fromExe !== undefined)
            return fromExe;
    }
    catch { }
    try {
        const uid = probe.uid();
        if (uid === undefined || uid < 0)
            return undefined;
        const out = await probe.run(`pm list packages -U | grep " uid:${uid}$" || true`, probe.timeoutMs);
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
        const out = await probe.run(`pm dump ${pkg} | grep -A1 "${DUMP_HEADER}" || true`, probe.timeoutMs);
        return out.split(/\s+/).find(token => SERVICE_REF.test(token) && token.startsWith(pkg + '/'));
    }
    catch {
        return undefined;
    }
}
function remember(service) {
    if (service !== undefined)
        lastResolved = service;
    return service;
}
async function resolveOwn(probe, existing) {
    const pkg = await detectHostPackage(probe);
    const filled = trustedService(probe.service, pkg, probe.log);
    // 宿主包名探测不到时无法校验手填值，它是唯一线索；日志标「宿主包名未知」。
    if (pkg === undefined) {
        return remember(filled === '' ? undefined : { component: filled, source: 'config', hostUnknown: true });
    }
    const listed = existing.find(service => isOwn(service, pkg));
    if (listed !== undefined)
        return remember({ component: listed, source: 'enabled' });
    const dumped = await componentFromDump(probe, pkg);
    if (dumped !== undefined)
        return remember({ component: dumped, source: 'pm dump' });
    return remember(filled === '' ? undefined : { component: filled, source: 'config' });
}
async function writeSettings(probe, next, enabled) {
    await probe.run(PUT_LIST + quoteForShell(next.join(':')), probe.timeoutMs);
    await probe.run(PUT_ENABLED + enabled, probe.timeoutMs);
}
async function rereadList(probe) {
    try {
        return splitServices(await probe.run(GET_LIST, probe.timeoutMs));
    }
    catch {
        return undefined;
    }
}
async function addOwn(probe, existing) {
    const own = await resolveOwn(probe, existing);
    if (own === undefined) {
        probe.log('debug', '无障碍服务：探测不到（已启用列表 / pm dump / 配置都没有），跳过补回');
        return 'no-service';
    }
    const hostNote = own.hostUnknown === true ? '（宿主包名未知）' : '';
    probe.log('info', '无障碍服务：' + own.component + '（来源：' + sourceLabel(own.source) + hostNote + '）');
    if (existing.includes(own.component)) {
        try {
            if ((await probe.run(GET_ENABLED, probe.timeoutMs)).trim() !== '1') {
                await probe.run(PUT_ENABLED + '1', probe.timeoutMs);
                probe.log('info', '无障碍总开关关着，已补开（服务本来在列表里）');
            }
        }
        catch (error) {
            probe.log('info', '无障碍总开关检查失败（不影响启动）：' + shortError(error));
        }
        return 'already';
    }
    const next = [...existing, own.component];
    try {
        await writeSettings(probe, next, '1');
    }
    catch (error) {
        probe.log('info', '无障碍补回：失败（不影响启动）：' + shortError(error));
        return 'failed';
    }
    const after = await rereadList(probe);
    if (after !== undefined && after.includes(own.component)) {
        probe.log('info', '无障碍补回：成功，当前服务列表 = ' + next.join(':'));
        return 'added';
    }
    probe.log('info', '无障碍补回：写入成功但回读没看到自己的服务（可能被系统拒绝，不影响启动）');
    return 'failed';
}
async function removeOwn(probe, existing) {
    const pkg = await detectHostPackage(probe);
    const filled = trustedService(probe.service, pkg, probe.log);
    let target = pkg === undefined ? undefined : existing.find(service => isOwn(service, pkg));
    if (target === undefined && filled !== '' && existing.includes(filled))
        target = filled;
    if (target === undefined)
        return 'already';
    const next = existing.filter(service => service !== target);
    try {
        // 只有摘完列表为空才归零总开关；还有别人的服务时保持开启。
        await writeSettings(probe, next, next.length === 0 ? '0' : '1');
    }
    catch (error) {
        probe.log('info', '无障碍关闭失败（不影响启动）：' + shortError(error));
        return 'failed';
    }
    const after = await rereadList(probe);
    if (after !== undefined && !after.includes(target)) {
        probe.log('info', '无障碍已关闭：' + (next.length === 0 ? '（列表已空，总开关归零）' : next.join(':')));
        return 'removed';
    }
    probe.log('info', '无障碍关闭后回读还能看到自己的服务，可能被系统拒绝');
    return 'failed';
}
export async function syncAndroidAccessibility(options) {
    if ((options.platform ?? process.platform) !== 'android')
        return 'skipped';
    const probe = probeContext(options);
    let current;
    try {
        current = await probe.run(GET_LIST, probe.timeoutMs);
    }
    catch (error) {
        probe.log('info', '无障碍' + (options.enabled === false ? '关闭' : '补回') + '：未执行（没有 root 或 su 不可用，不影响启动）：' + shortError(error));
        return 'no-root';
    }
    const existing = splitServices(current);
    return options.enabled === false ? removeOwn(probe, existing) : addOwn(probe, existing);
}
export async function getAccessibilityState(options = {}) {
    if ((options.platform ?? process.platform) !== 'android') {
        return { ok: false, hasOwn: false, accessibilityEnabled: false, raw: '', reason: 'not-android' };
    }
    const probe = probeContext(options);
    try {
        const services = splitServices(await probe.run(GET_LIST, probe.timeoutMs));
        const accessibilityEnabled = (await probe.run(GET_ENABLED, probe.timeoutMs)).trim() === '1';
        const pkg = await detectHostPackage(probe);
        const filled = trustedService(probe.service, pkg, probe.log);
        const listed = pkg === undefined ? undefined : services.find(service => isOwn(service, pkg));
        const hasOwn = listed !== undefined || (pkg === undefined && filled !== '' && services.includes(filled));
        const component = listed ?? (filled === '' ? undefined : filled) ?? lastResolved?.component;
        const source = listed !== undefined
            ? 'enabled'
            : filled !== ''
                ? 'config'
                : lastResolved?.source;
        return { ok: true, hasOwn, accessibilityEnabled, raw: services.join(':'), component, source };
    }
    catch {
        return { ok: false, hasOwn: false, accessibilityEnabled: false, raw: '', reason: 'no-root' };
    }
}
function shortError(error) {
    const message = error instanceof Error ? error.message : String(error);
    return message.trim().slice(0, 200);
}
