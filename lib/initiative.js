/** 主动开口调度与记录。 */
import { describeError } from './shared/error.js';
import { parseJsonLines } from './shared/jsonl.js';
import { formatLocalClock } from './shared/clock.js';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const INITIATIVE_TAG = '唤醒';
const INITIATIVE_AUTO_WAKE = '还是当前会话；想说什么、做什么，自己定';
const INITIATIVE_LOG_FILE = 'initiative-log.jsonl';
const INITIATIVE_STATE_FILE = 'initiative-next.json';
function wakeTextSnippet(raw) {
    const text = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (text === '')
        return undefined;
    return text.length > 200 ? text.slice(0, 200) + '…' : text;
}
/** 读各会话上次排好的下次开口时间（不存在/坏文件返回空表）。 */
function readInitiativeSchedules(stateDir) {
    const out = new Map();
    if (stateDir === '')
        return out;
    try {
        const raw = JSON.parse(readFileSync(join(stateDir, INITIATIVE_STATE_FILE), 'utf8'));
        if (raw === null || typeof raw !== 'object' || Array.isArray(raw))
            return out;
        for (const [chatId, value] of Object.entries(raw)) {
            const item = value;
            if (chatId === '' || typeof item.ts !== 'number' || !Number.isFinite(item.ts) || typeof item.nextAt !== 'number' || !Number.isFinite(item.nextAt))
                continue;
            const saved = { ts: item.ts, nextAt: item.nextAt };
            if (typeof item.lastWakeText === 'string' && item.lastWakeText !== '')
                saved.lastWakeText = item.lastWakeText;
            if (typeof item.pausedUntil === 'number' && Number.isFinite(item.pausedUntil) && item.pausedUntil > 0)
                saved.pausedUntil = item.pausedUntil;
            if (item.fixedNext === true)
                saved.fixedNext = true;
            out.set(chatId, saved);
        }
    }
    catch { /* 没有或坏了就重算 */ }
    return out;
}
/** 读最近 limit 条主动开口记录（文件不存在/坏行就跳过）。 */
export function readInitiativeLog(stateDir, limit = 10) {
    const file = join(stateDir, INITIATIVE_LOG_FILE);
    if (stateDir === '')
        return [];
    let lines = [];
    try {
        lines = readFileSync(file, 'utf8').split(/\r?\n/).filter(line => line.trim() !== '');
    }
    catch {
        return [];
    }
    const count = Math.min(Math.max(Math.floor(limit), 1), 50);
    const out = [];
    for (const item of parseJsonLines(lines.slice(-count).join('\n'))) {
        if (typeof item.ts === 'number' && typeof item.chatId === 'string' && typeof item.text === 'string') {
            out.push({ ts: item.ts, chatId: item.chatId, text: item.text, nextAt: typeof item.nextAt === 'number' ? item.nextAt : 0 });
        }
    }
    return out;
}
function formatInitiativeText(text, ts = Date.now()) {
    return '[' + formatLocalClock(new Date(ts)) + ']\n<' + INITIATIVE_TAG + '>\n' + text + '\n</' + INITIATIVE_TAG + '>';
}
/** 手动目标：逗号、顿号、分号、换行或空白分隔；只认 private:<QQ> / group:<群号>。 */
function parseInitiativeChatIds(raw) {
    const out = [];
    for (const part of String(raw ?? '').split(/[,，;；、､\s]+/)) {
        const id = part.trim();
        if (/^(?:private|group):\d+$/.test(id) && !out.includes(id))
            out.push(id);
    }
    return out;
}
/** 安静时段（小时，含起不含止）；起止相同 = 不启用；跨零点单独处理。 */
function inQuietHours(hour, start, end) {
    if (start === end)
        return false;
    return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}
function clampNumber(value, min, max, fallback) {
    return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}
const RETRY_MS = 30_000;
const SILENT_INTERVAL_FLOOR_MS = 5 * 60_000;
const DIRECTIVE_MIN_MS = 60_000;
const DIRECTIVE_MAX_MS = 12 * 60 * 60_000;
function planDue(plan) {
    return Math.max(plan.lastOpenAt + plan.intervalMs, plan.pausedUntil ?? 0);
}
function restorePlan(saved, lo, hi) {
    if (saved === undefined)
        return undefined;
    const span = saved.nextAt - saved.ts;
    if (!(Number.isFinite(span) && span > 0))
        return undefined;
    if (saved.fixedNext !== true && (span < lo * 60_000 || span > hi * 60_000))
        return undefined;
    return {
        lastOpenAt: saved.ts, intervalMs: span,
        ...(saved.lastWakeText !== undefined ? { lastWakeText: saved.lastWakeText } : {}),
        ...(saved.pausedUntil !== undefined ? { pausedUntil: saved.pausedUntil } : {}),
        ...(saved.fixedNext === true ? { fixedNext: true } : {}),
    };
}
export class InitiativeScheduler {
    deps;
    timer;
    running = false;
    started = false;
    lastEnabled = false;
    lastCooldownKey = '';
    schedules = new Map();
    now;
    random;
    constructor(deps) {
        this.deps = deps;
        this.now = deps.now ?? (() => Date.now());
        this.random = deps.random ?? Math.random;
    }
    start() {
        this.started = true;
        const cfg = this.deps.config();
        this.lastEnabled = cfg.initiativeEnabled === true;
        this.lastCooldownKey = this.cooldownKey(cfg);
        this.schedules.clear();
        this.ensureSchedules(cfg, 'init');
        this.saveSchedules(cfg);
        this.resetTimer();
    }
    /** 补/重置候选会话计划；init 从状态文件/日志恢复，sync 只补新会话，reset 全部重抽。 */
    ensureSchedules(cfg, mode) {
        const now = this.now();
        const stateDir = String(cfg.stateDir ?? '').trim();
        const persisted = mode === 'init' ? readInitiativeSchedules(stateDir) : undefined;
        const fromLog = new Map();
        if (mode === 'init') {
            for (const entry of readInitiativeLog(stateDir, 50)) {
                if (entry.chatId !== '')
                    fromLog.set(entry.chatId, { ts: entry.ts, nextAt: entry.nextAt });
            }
        }
        const { lo, hi } = this.cooldownBounds(cfg);
        let changed = false;
        for (const chatId of this.candidates(cfg)) {
            if (mode !== 'reset' && this.schedules.has(chatId))
                continue;
            const saved = mode === 'init' ? (persisted?.get(chatId) ?? fromLog.get(chatId)) : undefined;
            this.schedules.set(chatId, restorePlan(saved, lo, hi) ?? { lastOpenAt: now, intervalMs: this.cooldownMs(cfg) });
            changed = true;
        }
        return changed;
    }
    saveSchedules(cfg) {
        const stateDir = String(cfg.stateDir ?? '').trim();
        if (stateDir === '')
            return;
        try {
            mkdirSync(stateDir, { recursive: true });
            const data = {};
            for (const [chatId, plan] of this.schedules) {
                data[chatId] = {
                    ts: plan.lastOpenAt, nextAt: plan.lastOpenAt + plan.intervalMs,
                    ...(plan.lastWakeText !== undefined ? { lastWakeText: plan.lastWakeText } : {}),
                    ...(plan.pausedUntil !== undefined ? { pausedUntil: plan.pausedUntil } : {}),
                    ...(plan.fixedNext === true ? { fixedNext: true } : {}),
                };
            }
            writeFileSync(join(stateDir, INITIATIVE_STATE_FILE), JSON.stringify(data));
        }
        catch (error) {
            this.deps.log('debug', '主动开口计划写失败: ' + describeError(error));
        }
    }
    stop() {
        this.started = false;
        if (this.timer !== undefined) {
            clearTimeout(this.timer);
            this.timer = undefined;
        }
    }
    noteTurnSettled(chatId) {
        const plan = this.schedules.get(chatId);
        const wakeAt = plan?.awakeAt;
        if (plan === undefined || wakeAt === undefined)
            return;
        delete plan.awakeAt;
        const fixedNext = plan.fixedNext === true;
        if (fixedNext)
            delete plan.fixedNext;
        const spokeAt = this.deps.lastOutboundAt?.(chatId);
        if (spokeAt !== undefined && spokeAt >= wakeAt) {
            const said = wakeTextSnippet(this.deps.lastOutboundText?.(chatId));
            if (said === undefined)
                delete plan.lastWakeText;
            else
                plan.lastWakeText = said;
            this.saveSchedules(this.deps.config());
            return;
        }
        delete plan.lastWakeText;
        if (fixedNext) {
            this.saveSchedules(this.deps.config());
            return;
        }
        plan.lastOpenAt = this.now();
        plan.intervalMs = Math.max(SILENT_INTERVAL_FLOOR_MS, plan.intervalMs / 2);
        this.saveSchedules(this.deps.config());
        this.resetTimer();
    }
    setDirective(chatId, kind, delayMs) {
        const cfg = this.deps.config();
        if (this.ensureSchedules(cfg, 'sync'))
            this.saveSchedules(cfg);
        const plan = this.schedules.get(chatId);
        if (plan === undefined || !Number.isFinite(delayMs))
            return;
        const delay = Math.min(DIRECTIVE_MAX_MS, Math.max(DIRECTIVE_MIN_MS, delayMs));
        const now = this.now();
        if (kind === 'next') {
            plan.lastOpenAt = now;
            plan.intervalMs = delay;
            plan.fixedNext = true;
            delete plan.pausedUntil;
        }
        else {
            plan.pausedUntil = now + delay;
        }
        this.saveSchedules(cfg);
        this.resetTimer();
    }
    /** 配置热更新：开关/开口间隔范围变了就重排定时器；刚打开或范围改了时重新抽一次。 */
    applyConfig() {
        const cfg = this.deps.config();
        const enabled = cfg.initiativeEnabled === true;
        const cooldownKey = this.cooldownKey(cfg);
        const cooldownChanged = cooldownKey !== this.lastCooldownKey;
        if (this.started && enabled && (!this.lastEnabled || cooldownChanged)) {
            this.ensureSchedules(cfg, 'reset');
            this.saveSchedules(cfg);
        }
        this.lastEnabled = enabled;
        this.lastCooldownKey = cooldownKey;
        if (this.started) {
            if (this.ensureSchedules(cfg, 'sync'))
                this.saveSchedules(cfg);
            this.resetTimer();
        }
    }
    cooldownBounds(cfg) {
        const min = clampNumber(cfg.initiativeCooldownMinMinutes, 0, 60, 10);
        const max = clampNumber(cfg.initiativeCooldownMaxMinutes, 0, 60, 60);
        return { lo: Math.min(min, max), hi: Math.max(min, max) };
    }
    cooldownKey(cfg) {
        const { lo, hi } = this.cooldownBounds(cfg);
        return lo + '-' + hi;
    }
    cooldownMs(cfg) {
        const { lo, hi } = this.cooldownBounds(cfg);
        return (lo + this.random() * (hi - lo)) * 60_000;
    }
    scheduleAfter(delayMs) {
        if (this.timer !== undefined) {
            clearTimeout(this.timer);
            this.timer = undefined;
        }
        if (!this.started || !this.lastEnabled || this.running)
            return;
        this.timer = setTimeout(() => { this.timer = undefined; void this.tick(); }, Math.max(0, delayMs));
        this.timer.unref?.();
    }
    earliestDue(cfg) {
        let earliest = Infinity;
        for (const chatId of this.candidates(cfg)) {
            const plan = this.schedules.get(chatId);
            if (plan === undefined)
                continue;
            const due = planDue(plan);
            earliest = Math.min(earliest, due);
        }
        return Number.isFinite(earliest) ? earliest : this.now() + RETRY_MS;
    }
    resetTimer() {
        if (!this.started || !this.lastEnabled) {
            this.scheduleAfter(0);
            return;
        }
        this.scheduleAfter(this.earliestDue(this.deps.config()) - this.now());
    }
    /** 候选 chat：跟随管理员私聊（只挑已有会话的）+ 手动 id（群聊只能从这来）。 */
    candidates(cfg) {
        const known = new Set(this.deps.chats());
        const out = [];
        if (cfg.initiativeFollowPrivate !== false) {
            for (const chatId of known) {
                if (chatId.startsWith('private:') && cfg.adminUsers.includes(chatId.slice('private:'.length)))
                    out.push(chatId);
            }
        }
        for (const id of parseInitiativeChatIds(cfg.initiativeChatIds))
            if (!out.includes(id))
                out.push(id);
        return out;
    }
    appendLog(cfg, entry) {
        try {
            const dir = String(cfg.stateDir ?? '').trim();
            if (dir === '')
                return;
            mkdirSync(dir, { recursive: true });
            appendFileSync(join(dir, INITIATIVE_LOG_FILE), JSON.stringify(entry) + '\n');
        }
        catch (error) {
            this.deps.log('debug', '主动开口记录写失败: ' + describeError(error));
        }
    }
    async tick() {
        if (this.running)
            return;
        const cfg = this.deps.config();
        if (cfg.initiativeEnabled !== true)
            return;
        const now = this.now();
        if (this.ensureSchedules(cfg, 'sync'))
            this.saveSchedules(cfg);
        if (inQuietHours(new Date(now).getHours(), cfg.initiativeQuietStart, cfg.initiativeQuietEnd)) {
            this.scheduleAfter(RETRY_MS);
            return;
        }
        const custom = String(cfg.initiativeText ?? '').trim();
        const text = custom === '' ? INITIATIVE_AUTO_WAKE : INITIATIVE_AUTO_WAKE + '\n' + custom;
        const eligible = [];
        let earliest = Infinity;
        for (const chatId of this.candidates(cfg)) {
            const plan = this.schedules.get(chatId);
            if (plan === undefined)
                continue;
            if (this.deps.isSilent?.(chatId) === true)
                continue;
            if (this.deps.isBusy(chatId)) {
                earliest = Math.min(earliest, now + RETRY_MS);
                continue;
            }
            const due = planDue(plan);
            if (due <= now)
                eligible.push({ chatId, due });
            else
                earliest = Math.min(earliest, due);
        }
        if (eligible.length === 0) {
            this.scheduleAfter(Number.isFinite(earliest) ? Math.max(RETRY_MS, earliest - now) : RETRY_MS);
            return;
        }
        eligible.sort(function (a, b) { return a.due - b.due; });
        const chatId = eligible[0].chatId;
        const plan = this.schedules.get(chatId);
        const prompt = plan.lastWakeText === undefined ? text : text + '\n上次醒来时你说：' + plan.lastWakeText;
        let opened = false;
        this.running = true;
        try {
            if (await this.deps.inject(chatId, formatInitiativeText(prompt, now))) {
                opened = true;
                plan.awakeAt = now;
                delete plan.pausedUntil;
                delete plan.fixedNext;
                plan.lastOpenAt = this.now();
                plan.intervalMs = this.cooldownMs(cfg);
                this.deps.log('info', '主动开口 ' + chatId + ' 已注入（下次不早于 ' + new Date(plan.lastOpenAt + plan.intervalMs).toLocaleTimeString('zh-CN', { hour12: false }) + '）');
                this.appendLog(cfg, { ts: this.now(), chatId, text, nextAt: plan.lastOpenAt + plan.intervalMs });
                this.saveSchedules(cfg);
            }
        }
        catch (error) {
            this.deps.log('warn', '主动开口失败 (' + chatId + '): ' + describeError(error));
        }
        finally {
            this.running = false;
            if (this.lastEnabled) {
                if (this.ensureSchedules(cfg, 'sync'))
                    this.saveSchedules(cfg);
                if (opened)
                    this.resetTimer();
                else
                    this.scheduleAfter(RETRY_MS);
            }
        }
    }
}
