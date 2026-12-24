import { readInitiativeLog } from '../../initiative.js';
import { formatLocalClock } from '../../shared/clock.js';
import { normalizeArg } from './selection.js';
export const SILENT_DEFAULT_MINUTES = 30;
export const SILENT_MAX_MINUTES = 24 * 60;
export async function cmdSilent(ctx, chatId, arg) {
    const trimmed = normalizeArg(arg);
    const settings = ctx.registry.getSettings(chatId);
    const now = ctx.now();
    const defaulted = trimmed === '';
    if (defaulted && (settings.silentUntil ?? 0) > now) {
        delete settings.silentUntil;
        ctx.registry.saveMappingDebounced();
        ctx.onSilentChanged?.(chatId);
        ctx.log('info', 'slash /silent lifted early for ' + chatId);
        await ctx.send(chatId, '🔔 已解除静音，恢复正常响应。');
        return;
    }
    const minutes = defaulted ? SILENT_DEFAULT_MINUTES : Number(trimmed);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > SILENT_MAX_MINUTES) {
        await ctx.send(chatId, `💥 分钟数无效：${trimmed}（1–${SILENT_MAX_MINUTES}）\n\n💡 用法：/silent [分钟]（默认 ${SILENT_DEFAULT_MINUTES}）；/silent 提前解除`);
        return;
    }
    const until = now + minutes * 60_000;
    settings.silentUntil = until;
    ctx.registry.saveMappingDebounced();
    ctx.onSilentChanged?.(chatId);
    ctx.log('info', 'slash /silent (' + (defaulted ? 'default ' : '') + minutes + 'm) for ' + chatId);
    await ctx.send(chatId, `🔇 已静音 ${minutes} 分钟\n\n⏰ 至：${formatLocalClock(new Date(until))}\n消息攒着、到期补投，命令不受影响\n\n💞 再发 /silent 提前解除`);
}
export async function cmdInitiative(ctx, chatId, arg) {
    const trimmed = normalizeArg(arg);
    const count = trimmed === '' ? 10 : Number(trimmed);
    if (!Number.isInteger(count) || count < 1 || count > 50) {
        await ctx.send(chatId, '💡 用法：/initiative [条数]（1–50，默认 10）');
        return;
    }
    const dir = typeof ctx.config.stateDir === 'string' ? ctx.config.stateDir : '';
    const entries = readInitiativeLog(dir, count);
    if (entries.length === 0) {
        await ctx.send(chatId, '📝 主动开口还没有记录。');
        return;
    }
    const lines = entries.map(entry => formatLocalClock(new Date(entry.ts)).slice(11) + ' ' + entry.chatId + ' · ' + entry.text.replace(/\s+/g, ' ').slice(0, 60)
        + (entry.nextAt > 0 ? '（下次不早于 ' + formatLocalClock(new Date(entry.nextAt)).slice(11) + '）' : ''));
    await ctx.send(chatId, '📝 最近主动开口：\n\n' + lines.join('\n\n'));
}
