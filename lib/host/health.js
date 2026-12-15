/**
 * 诊断：/doctor 文本报告（连接、重试、去重、写闸门、录制/注入/追踪统计、最近失败与故障参考号）、
 * 脱敏诊断包（zip：报告 + 配置快照 + trace/inbox/audit，密钥按值抹掉，导出前 fail-closed 复检）。
 * 只读状态、只走公开统计；配置与密钥由调用方传入（bridge 的 healthDeps）。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACTION_AUDIT_FILE } from '../chat/index.js';
import { INBOX_FILE, inboxRotatedFile } from './record.js';
import { TRACE_FILE, traceRotatedFile } from './trace.js';
export const HEALTH_RECENT_FAILURES = 5;
const PLUGIN_PACKAGE = 'dsh-lingyu-bot';
function packageRoot() {
    return dirname(dirname(dirname(fileURLToPath(import.meta.url))));
}
let cachedVersion;
/** 插件版本（package.json）；读不到返回 undefined。 */
export function pluginVersion() {
    if (cachedVersion === undefined) {
        try {
            const pkg = JSON.parse(readFileSync(join(packageRoot(), 'package.json'), 'utf8'));
            cachedVersion = typeof pkg.version === 'string' ? pkg.version : '';
        }
        catch {
            cachedVersion = '';
        }
    }
    return cachedVersion === '' ? undefined : cachedVersion;
}
let cachedCommit;
/** 源码短 commit（仅开发/仓库内可用；发布包读不到返回 undefined）。 */
export function pluginCommit() {
    if (cachedCommit === undefined) {
        try {
            const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: packageRoot(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
            cachedCommit = commit;
        }
        catch {
            cachedCommit = '';
        }
    }
    return cachedCommit === '' ? undefined : cachedCommit;
}
/** 诊断包脱敏用：把配置里所有密钥键的非空字符串值收出来（导出时逐个抹掉，正则只兜底）。 */
export function collectConfigSecrets(config) {
    const out = [];
    const walk = (node) => {
        for (const [key, value] of Object.entries(node)) {
            if (isSecretKey(key)) {
                if (typeof value === 'string' && value !== '')
                    out.push(value);
                continue;
            }
            if (Array.isArray(value)) {
                for (const item of value)
                    if (typeof item === 'object' && item !== null)
                        walk(item);
                continue;
            }
            if (typeof value === 'object' && value !== null)
                walk(value);
        }
    };
    walk(config);
    return out;
}
export function redactSnapshot(config) {
    const out = {};
    for (const [key, value] of Object.entries(config)) {
        if (isSecretKey(key)) {
            out[key] = typeof value === 'string' && value !== '' ? '已配置' : '未配置';
            continue;
        }
        if (Array.isArray(value)) {
            out[key] = value.map(item => (typeof item === 'object' && item !== null ? redactSnapshot(item) : item));
            continue;
        }
        if (typeof value === 'object' && value !== null) {
            out[key] = redactSnapshot(value);
            continue;
        }
        out[key] = value;
    }
    return out;
}
function isSecretKey(key) {
    return /token|secret|password|passwd|api[-_]?key|authorization/i.test(key);
}
export function scrubSecrets(text, secrets) {
    let out = text;
    for (const secret of secrets) {
        if (secret !== '')
            out = out.split(secret).join('[REDACTED]');
    }
    out = out.replace(/(access[_-]?token|authorization|bearer|api[-_]?key)(["'\s:=]+)[^\s"',}\]]+/gi, (_m, name, sep) => name + sep + '[REDACTED]');
    return out;
}
export function formatBytes(size) {
    if (size < 1024)
        return size + 'B';
    if (size < 1024 * 1024)
        return (size / 1024).toFixed(1) + 'KiB';
    return (size / (1024 * 1024)).toFixed(2) + 'MiB';
}
export async function healthReport(deps) {
    const lines = [];
    lines.push('▍' + PLUGIN_PACKAGE + ' 体检');
    const version = pluginVersion();
    const commit = pluginCommit();
    lines.push('插件：v' + (version ?? '?') + (commit !== undefined ? ' (' + commit + ')' : ''));
    const conn = deps.connection.connected ? '已连接' : '未连接';
    lines.push('连接：' + conn + '（mode=' + deps.transport.mode + ' ' + deps.transport.host + ':' + deps.transport.port + '，selfId=' + (deps.connection.selfId !== '' ? deps.connection.selfId : '未学习') + '）');
    const retry = deps.retryState;
    lines.push('重试/自愈：reverse 接管重试 ' + (retry.reverseRetryAttempts ?? '未知') + ' 次 · forward 重连 ' + (retry.reconnectAttempts ?? '未知') + ' 次 · 自愈中 ' + (retry.selfHealing === undefined ? '未知' : retry.selfHealing ? '是' : '否'));
    if (deps.dedup.entries === undefined)
        lines.push('去重窗口：窗口 ' + deps.dedup.windowSeconds + ' 秒（在窗条数未提供）');
    else
        lines.push('去重窗口：' + deps.dedup.entries + ' 条在窗（dedupWindowSeconds=' + deps.dedup.windowSeconds + '）');
    lines.push('写闸门：本分钟 ' + deps.writeGate.minuteUsed + '/' + deps.writeGate.minuteLimit + ' · 今日 ' + deps.writeGate.dayUsed + '/' + deps.writeGate.dayLimit);
    lines.push('录制：' + (deps.recorder?.enabled ? '开启（redact=' + (deps.recorder.redact ? 'on' : 'off') + '，已写 ' + deps.recorder.written + ' 行）' : '关闭'));
    lines.push('注入：' + (deps.inject?.enabled ? '开启（dryRun=' + (deps.inject.dryRun ? 'on' : 'off') + '，已消费 ' + deps.inject.consumed + ' 行、拦截出站 ' + deps.inject.intercepted + ' 次、跳过历史 ' + deps.inject.skippedHistory + ' 条）' : '关闭'));
    const traceStats = deps.trace?.getStats();
    if (traceStats === undefined) {
        lines.push('追踪：关闭（traceEnabled=false 时不构造 sink、不落盘）');
    }
    else {
        lines.push('追踪：开启（written=' + traceStats.written + ' · writeFailures=' + traceStats.writeFailures + ' · dropped=' + traceStats.dropped + ' · suppressed=' + traceStats.suppressed + ' · rotated=' + traceStats.rotated + '）');
    }
    const files = [];
    for (const [name, rotated] of [[TRACE_FILE, traceRotatedFile], [INBOX_FILE, inboxRotatedFile]]) {
        const size = await fileSize(join(deps.stateDir, name));
        files.push(name + ' ' + (size === undefined ? '无' : formatBytes(size) + rotatedSuffixInfo(deps.stateDir, rotated)));
    }
    const auditSize = await fileSize(join(deps.stateDir, ACTION_AUDIT_FILE));
    files.push(ACTION_AUDIT_FILE + ' ' + (auditSize === undefined ? '无' : formatBytes(auditSize)));
    lines.push('文件：' + files.join(' · '));
    const retired = deps.retiredSessions ?? [];
    if (retired.length === 0) {
        lines.push('退休会话：无');
    }
    else {
        const shown = retired.slice(0, 8);
        lines.push('退休会话：' + retired.length + ' 个（' + shown.join('、') + (retired.length > shown.length ? '…' : '') + '）——要恢复某个，把它的 id 从 ' + join(deps.stateDir, 'retired-sessions.json') + ' 里删掉再重启');
    }
    const recent = await recentFailures(join(deps.stateDir, TRACE_FILE), HEALTH_RECENT_FAILURES);
    if (recent.length === 0) {
        lines.push('最近 ok:false 事件：无（或 trace 未开启）');
    }
    else {
        lines.push('最近 ok:false 事件（' + recent.length + ' 条）：');
        for (const event of recent) {
            const ref = traceEventRef(event);
            lines.push('  ' + new Date(event.ts).toISOString() + ' [' + event.stage + '] ' + (event.reason ?? '') + ' (' + event.traceId + ')' + (ref !== undefined ? '（参考号 ' + ref + '）' : ''));
        }
    }
    const refs = deps.failureRefs?.() ?? [];
    if (refs.length === 0) {
        lines.push('最近故障参考号：无（参考号仅在故障事件生成，正常流量零发号）');
    }
    else {
        lines.push('最近故障参考号（' + refs.length + ' 条）——在 ' + TRACE_FILE + ' 中 grep 任一参考号即可定位该次故障的全部决策事件：');
        for (const record of refs) {
            lines.push('  ' + new Date(record.ts).toISOString() + ' ' + record.ref + ' [' + record.stage + ']' + (record.traceId !== undefined ? ' trace=' + record.traceId : '') + ' ' + record.detail);
        }
    }
    if (deps.triggerRef !== undefined && deps.triggerRef !== '')
        lines.push('本次导出参考号：' + deps.triggerRef);
    return lines.join('\n');
}
function rotatedSuffixInfo(dir, rotated) {
    let kept = 0;
    for (let i = 1; i <= 5; i++) {
        if (existsSync(join(dir, rotated(i))))
            kept = i;
        else
            break;
    }
    return kept > 0 ? '（轮转 ' + kept + ' 代）' : '';
}
async function fileSize(file) {
    try {
        return (await stat(file)).size;
    }
    catch {
        return undefined;
    }
}
function traceEventRef(event) {
    return typeof event.data?.ref === 'string' && event.data.ref !== '' ? event.data.ref : undefined;
}
export async function recentFailures(file, count) {
    if (count <= 0)
        return [];
    const dir = dirname(file);
    const candidates = [traceRotatedFile(2), traceRotatedFile(1), file].map(path => (isAbsolute(path) ? path : join(dir, path)));
    const out = [];
    for (const candidate of candidates) {
        if (!existsSync(candidate))
            continue;
        let text;
        try {
            text = await readFile(candidate, 'utf8');
        }
        catch {
            continue;
        }
        for (const line of text.split('\n')) {
            const trimmed = line.trim();
            if (trimmed === '')
                continue;
            try {
                const event = JSON.parse(trimmed);
                if (event.ok === false)
                    out.push(event);
            }
            catch {
            }
        }
    }
    return out.slice(-count);
}
export async function exportDiagnostics(deps) {
    const reportText = await healthReport(deps);
    const entries = [];
    entries.push({ name: 'health-report.txt', data: Buffer.from(scrubSecrets(reportText, deps.secrets ?? []), 'utf8') });
    entries.push({ name: 'config-snapshot.json', data: Buffer.from(scrubSecrets(JSON.stringify(deps.configSnapshot, null, 2), deps.secrets ?? []), 'utf8') });
    for (const name of artifactNames()) {
        const file = join(deps.stateDir, name);
        if (!existsSync(file))
            continue;
        try {
            const raw = await readFile(file, 'utf8');
            entries.push({ name, data: Buffer.from(scrubSecrets(raw, deps.secrets ?? []), 'utf8') });
        }
        catch (error) {
            deps.log('warn', '诊断包读取 ' + name + ' 失败，已跳过: ' + (error instanceof Error ? error.message : String(error)));
        }
    }
    const zip = buildZip(entries);
    for (const secret of deps.secrets ?? []) {
        if (secret !== '' && zip.includes(Buffer.from(secret, 'utf8'))) {
            throw new Error('诊断包脱敏失败：归档中仍含明文密钥，已放弃导出');
        }
    }
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
    const refStamp = (deps.triggerRef ?? '').replace(/[^A-Za-z0-9-]/g, '');
    const archive = join(deps.stateDir, 'qq-diagnostics-' + stamp + (refStamp !== '' ? '-' + refStamp : '') + '.zip');
    await writeFile(archive, zip);
    return archive;
}
function artifactNames() {
    const names = [TRACE_FILE, INBOX_FILE, ACTION_AUDIT_FILE];
    for (let i = 1; i <= 2; i++)
        names.push(traceRotatedFile(i), inboxRotatedFile(i));
    return names;
}
export function crc32(buf) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) {
        crc = CRC_TABLE[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
}
const CRC_TABLE = (() => {
    const table = new Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++)
            c = (c & 1) !== 0 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();
export function buildZip(entries) {
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const locals = [];
    const centrals = [];
    let offset = 0;
    for (const entry of entries) {
        const name = Buffer.from(entry.name, 'utf8');
        const crc = crc32(entry.data);
        const local = Buffer.alloc(30 + name.length);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0x0800, 6);
        local.writeUInt16LE(0, 8);
        local.writeUInt16LE(dosTime, 10);
        local.writeUInt16LE(dosDate, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(entry.data.length, 18);
        local.writeUInt32LE(entry.data.length, 22);
        local.writeUInt16LE(name.length, 26);
        local.writeUInt16LE(0, 28);
        name.copy(local, 30);
        locals.push(local, entry.data);
        const central = Buffer.alloc(46 + name.length);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0x0800, 8);
        central.writeUInt16LE(0, 10);
        central.writeUInt16LE(dosTime, 12);
        central.writeUInt16LE(dosDate, 14);
        central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(entry.data.length, 20);
        central.writeUInt32LE(entry.data.length, 24);
        central.writeUInt16LE(name.length, 28);
        central.writeUInt16LE(0, 30);
        central.writeUInt16LE(0, 32);
        central.writeUInt16LE(0, 34);
        central.writeUInt16LE(0, 36);
        central.writeUInt32LE(0, 38);
        central.writeUInt32LE(offset, 42);
        name.copy(central, 46);
        centrals.push(central);
        offset += local.length + entry.data.length;
    }
    const centralSize = centrals.reduce((sum, buf) => sum + buf.length, 0);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralSize, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);
    return Buffer.concat([...locals, ...centrals, eocd]);
}
