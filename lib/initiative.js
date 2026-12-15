/**
 * 主动开口：每隔「主动说话间隔」看一次；不在安静时段、不在冷却里、chat 不忙时，
 * 从候选 chat（跟随管理员私聊 + 手动 chat id）里挑一个，注入一条 <念头> 起一轮。
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
export const INITIATIVE_TAG = '念头';
export const INITIATIVE_AUTO_WAKE = '这是插件的自动唤醒，没有具体的事；你想说什么、做什么，自己定。';
export const INITIATIVE_LOG_FILE = 'initiative-log.jsonl';
/** 读最近 limit 条主动开口记录（文件不存在/坏行就跳过）。 */
export function readInitiativeLog(stateDir, limit = 10) {
    const file = join(stateDir, INITIATIVE_LOG_FILE);
    if (stateDir === '' || !existsSync(file))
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
    for (const line of lines.slice(-count)) {
        try {
            const item = JSON.parse(line);
            if (typeof item.ts === 'number' && typeof item.chatId === 'string' && typeof item.text === 'string') {
                out.push({ ts: item.ts, chatId: item.chatId, text: item.text, nextAt: typeof item.nextAt === 'number' ? item.nextAt : 0 });
            }
        }
        catch { /* 坏行跳过 */ }
    }
    return out;
}
function formatClock(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
export function formatInitiativeText(text, ts = Date.now()) {
    return '[' + formatClock(ts) + ']\n<' + INITIATIVE_TAG + '>\n' + text + '\n</' + INITIATIVE_TAG + '>';
}
/** 手动目标：逗号、顿号、分号、换行或空白分隔；只认 private:<QQ> / group:<群号>。 */
export function parseInitiativeChatIds(raw) {
    const out = [];
    for (const part of String(raw ?? '').split(/[,，、;；\s]+/)) {
        const id = part.trim();
        if (/^(?:private|group):\d+$/.test(id) && !out.includes(id))
            out.push(id);
    }
    return out;
}
/** 安静时段（小时，含起不含止）；起止相同 = 不启用；跨零点单独处理。 */
export function inQuietHours(hour, start, end) {
    if (start === end)
        return false;
    return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}
function clampNumber(value, min, max, fallback) {
    return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}
export class InitiativeScheduler {
    deps;
    timer;
    running = false;
    started = false;
    lastEnabled = false;
    lastIntervalMinutes = -1;
    /** 下次允许主动开口的时刻（毫秒）；每次成功搭话后在 [min,max] 里重新随机。 */
    nextAt = 0;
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
        this.lastIntervalMinutes = this.intervalMinutes(cfg);
        this.nextAt = this.now() + this.cooldownMs(cfg);
        this.resetTimer();
    }
    stop() {
        this.started = false;
        if (this.timer !== undefined) {
            clearInterval(this.timer);
            this.timer = undefined;
        }
    }
    /** 配置热更新：开关/间隔变了就重排定时器；刚打开时重新抽一次冷却。 */
    applyConfig() {
        const cfg = this.deps.config();
        const enabled = cfg.initiativeEnabled === true;
        const interval = this.intervalMinutes(cfg);
        if (this.started && !this.lastEnabled && enabled)
            this.nextAt = this.now() + this.cooldownMs(cfg);
        const timingChanged = enabled !== this.lastEnabled || interval !== this.lastIntervalMinutes;
        this.lastEnabled = enabled;
        this.lastIntervalMinutes = interval;
        if (timingChanged)
            this.resetTimer();
    }
    intervalMinutes(cfg) {
        return clampNumber(cfg.initiativeIntervalMinutes, 1, 1440, 10);
    }
    cooldownMs(cfg) {
        const min = clampNumber(cfg.initiativeCooldownMinMinutes, 0, 60, 10);
        const max = clampNumber(cfg.initiativeCooldownMaxMinutes, 0, 60, 30);
        const lo = Math.min(min, max);
        const hi = Math.max(min, max);
        return (lo + this.random() * (hi - lo)) * 60_000;
    }
    resetTimer() {
        if (this.timer !== undefined) {
            clearInterval(this.timer);
            this.timer = undefined;
        }
        if (!this.started || !this.lastEnabled)
            return;
        this.timer = setInterval(() => { void this.tick(); }, this.lastIntervalMinutes * 60_000);
        this.timer.unref?.();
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
            this.deps.log('debug', '主动开口记录写失败: ' + (error instanceof Error ? error.message : String(error)));
        }
    }
    async tick() {
        if (this.running)
            return;
        const cfg = this.deps.config();
        if (cfg.initiativeEnabled !== true)
            return;
        const now = this.now();
        if (inQuietHours(new Date(now).getHours(), cfg.initiativeQuietStart, cfg.initiativeQuietEnd))
            return;
        if (now < this.nextAt)
            return;
        const text = String(cfg.initiativeText ?? '').trim() || INITIATIVE_AUTO_WAKE;
        const skipBaseMs = clampNumber(cfg.initiativeSkipAfterChatMinutes, 0, 1440, 10) * 60_000;
        const jitter = clampNumber(cfg.initiativeSkipAfterChatJitter, 0, 1, 0.25);
        const skipMs = jitter > 0 ? skipBaseMs * (1 - jitter + this.random() * jitter * 2) : skipBaseMs;
        const lastMessageAt = this.deps.lastMessageAt;
        const candidates = this.candidates(cfg).filter(chatId => {
            if (this.deps.isBusy(chatId))
                return false;
            if (skipMs > 0 && lastMessageAt !== undefined) {
                const last = lastMessageAt(chatId);
                if (last !== undefined && now - last < skipMs)
                    return false;
            }
            return true;
        });
        if (candidates.length === 0)
            return;
        const chatId = candidates[Math.min(candidates.length - 1, Math.floor(this.random() * candidates.length))];
        this.running = true;
        try {
            if (await this.deps.inject(chatId, formatInitiativeText(text, now))) {
                this.nextAt = this.now() + this.cooldownMs(cfg);
                this.deps.log('info', '主动开口 ' + chatId + ' 已注入（下次不早于 ' + new Date(this.nextAt).toLocaleTimeString('zh-CN', { hour12: false }) + '）');
                this.appendLog(cfg, { ts: this.now(), chatId, text, nextAt: this.nextAt });
            }
        }
        catch (error) {
            this.deps.log('warn', '主动开口失败 (' + chatId + '): ' + (error instanceof Error ? error.message : String(error)));
        }
        finally {
            this.running = false;
        }
    }
}
