import { describeError } from '../../chat/index.js';
import { formatLocalClock } from '../../shared/clock.js';
import { SILENT_MAX_MINUTES } from '../commands.js';
import { resolveChat, textOutput } from './shared.js';
export function registerSilentTools(register, deps, define) {
    register(define({
        name: 'qq_silent',
        description: '当前会话静音 N 分钟：消息攒着到期补投；传 0 解除',
        parameters: {
            minutes: { type: 'number', description: '分钟（1–1440），0=解除' },
        },
        output: textOutput({ type: 'object', additionalProperties: true }, (value) => {
            const v = value;
            if (v?.ok !== true)
                return '没设成：' + String(v?.reason ?? '未知错误');
            if (v.lifted === true)
                return v.wasOn === true ? '已解除静音' : '本来就没在静音';
            return '已静音 ' + String(v.minutes ?? '') + ' 分钟（至 ' + String(v.until ?? '') + '）';
        }),
        execute: async (args, exec) => {
            const a = args;
            try {
                const chatId = resolveChat(deps, exec, undefined);
                const settings = deps.registry.getSettings(chatId);
                const now = deps.now?.() ?? Date.now();
                if (a.minutes === 0 || a.minutes === '0') {
                    const wasOn = (settings.silentUntil ?? 0) > now;
                    delete settings.silentUntil;
                    deps.registry.saveMappingDebounced();
                    deps.onSilentChanged?.(chatId);
                    deps.log('info', 'qq_silent lifted ' + chatId);
                    return { ok: true, lifted: true, wasOn };
                }
                if (a.minutes === undefined || a.minutes === null || a.minutes === '')
                    return { ok: false, reason: '要写分钟数（1–' + SILENT_MAX_MINUTES + '；0 = 解除）' };
                const minutes = Number(a.minutes);
                if (!Number.isInteger(minutes) || minutes < 1 || minutes > SILENT_MAX_MINUTES)
                    return { ok: false, reason: '分钟数无效（有效范围 1–' + SILENT_MAX_MINUTES + '）' };
                const until = now + minutes * 60_000;
                settings.silentUntil = until;
                deps.registry.saveMappingDebounced();
                deps.onSilentChanged?.(chatId);
                deps.log('info', 'qq_silent ' + minutes + 'm for ' + chatId);
                return { ok: true, minutes, until: formatLocalClock(new Date(until)) };
            }
            catch (error) {
                return { ok: false, reason: describeError(error) };
            }
        },
    }));
}
