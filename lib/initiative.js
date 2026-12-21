/** 主动开口调度与记录。 */
import { describeError } from './shared/error.js';
import { parseJsonLines } from './shared/jsonl.js';
import { formatLocalClock } from './shared/clock.js';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const INITIATIVE_TAG = '唤醒';
const INITIATIVE_AUTO_WAKE = '这是插件的自动唤醒，没有具体的事；你想说什么、做什么，自己定。';
const INITIATIVE_LOG_FILE = 'initiative-log.jsonl';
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
const RETRY_MS = 60_000;
export class InitiativeScheduler {
    deps;
    timer;
    running = false;
    started = false;
    lastEnabled = false;
    lastCooldownKey = '';
    /** 上次成功开口的时刻（毫秒）。 */
    lastOpenAt = 0;
    /** 本次开口间隔（毫秒）：每次成功开口后在 [最短,最长] 里随机抽一次。 */
    intervalMs = 0;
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
        this.intervalMs = this.cooldownMs(cfg);
        this.lastOpenAt = this.now();
        this.resetTimer();
    }
    stop() {
        this.started = false;
        if (this.timer !== undefined) {
            clearTimeout(this.timer);
            this.timer = undefined;
        }
    }
    /** 配置热更新：开关/开口间隔范围变了就重排定时器；刚打开或范围改了时重新抽一次。 */
    applyConfig() {
        const cfg = this.deps.config();
        const enabled = cfg.initiativeEnabled === true;
        const cooldownKey = this.cooldownKey(cfg);
        const cooldownChanged = cooldownKey !== this.lastCooldownKey;
        if (this.started && enabled && (!this.lastEnabled || cooldownChanged)) {
            this.intervalMs = this.cooldownMs(cfg);
            this.lastOpenAt = this.now();
        }
        const timingChanged = enabled !== this.lastEnabled || cooldownChanged;
        this.lastEnabled = enabled;
        this.lastCooldownKey = cooldownKey;
        if (timingChanged)
            this.resetTimer();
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
    resetTimer() { this.scheduleAfter(this.lastOpenAt + this.intervalMs - this.now()); }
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
        const dueAt = this.lastOpenAt + this.intervalMs;
        if (now < dueAt) {
            this.scheduleAfter(dueAt - now);
            return;
        }
        if (inQuietHours(new Date(now).getHours(), cfg.initiativeQuietStart, cfg.initiativeQuietEnd)) {
            this.scheduleAfter(RETRY_MS);
            return;
        }
        const text = String(cfg.initiativeText ?? '').trim() || INITIATIVE_AUTO_WAKE;
        const lastMessageAt = this.deps.lastMessageAt;
        const eligible = [];
        let earliest = Infinity;
        for (const chatId of this.candidates(cfg)) {
            if (this.deps.isSilent?.(chatId) === true)
                continue;
            if (this.deps.isBusy(chatId)) {
                earliest = Math.min(earliest, now + RETRY_MS);
                continue;
            }
            const last = lastMessageAt?.(chatId);
            const chatDue = Math.max(this.lastOpenAt, last ?? 0) + this.intervalMs;
            if (chatDue <= now)
                eligible.push(chatId);
            else
                earliest = Math.min(earliest, chatDue);
        }
        if (eligible.length === 0) {
            this.scheduleAfter(Number.isFinite(earliest) ? Math.max(RETRY_MS, earliest - now) : RETRY_MS);
            return;
        }
        const chatId = eligible.length === 1 ? eligible[0] : eligible[Math.min(eligible.length - 1, Math.floor(this.random() * eligible.length))];
        this.running = true;
        try {
            if (await this.deps.inject(chatId, formatInitiativeText(text, now))) {
                this.lastOpenAt = this.now();
                this.intervalMs = this.cooldownMs(cfg);
                this.deps.log('info', '主动开口 ' + chatId + ' 已注入（下次不早于 ' + new Date(this.lastOpenAt + this.intervalMs).toLocaleTimeString('zh-CN', { hour12: false }) + '）');
                this.appendLog(cfg, { ts: this.now(), chatId, text, nextAt: this.lastOpenAt + this.intervalMs });
            }
        }
        catch (error) {
            this.deps.log('warn', '主动开口失败 (' + chatId + '): ' + describeError(error));
        }
        finally {
            this.running = false;
            if (this.lastEnabled) {
                const due = this.lastOpenAt + this.intervalMs;
                if (due > this.now())
                    this.scheduleAfter(due - this.now());
                else
                    this.scheduleAfter(RETRY_MS);
            }
        }
    }
}
