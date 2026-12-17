const ARG_OPEN = '<＜([{（【';
const ARG_CLOSE = '>＞)]}）】';
export function normalizeArg(arg) {
    const trimmed = arg.trim();
    if (trimmed.length < 3)
        return trimmed;
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    return ARG_OPEN.includes(first) && ARG_CLOSE.includes(last) ? trimmed.slice(1, -1).trim() : trimmed;
}
const PENDING_SELECTION_TTL_MS = 5 * 60_000;
export function setPendingSelection(ctx, chatId, value) {
    const settings = ctx.registry.getSettings(chatId);
    if (value === undefined)
        delete settings.pendingSelection;
    else
        settings.pendingSelection = value;
}
export async function resolveNumericSelection(ctx, chatId, kind, arg, command) {
    if (!/^\d+$/.test(arg.trim()))
        return undefined;
    const settings = ctx.registry.getSettings(chatId);
    const pending = settings.pendingSelection;
    if (pending === undefined || pending.kind !== kind)
        return undefined;
    if (ctx.now() - pending.createdAt > PENDING_SELECTION_TTL_MS) {
        delete settings.pendingSelection;
        await ctx.send(chatId, `❌ 序号选择已过期，请重新执行 ${command} 查看。`);
        return null;
    }
    const item = pending.items[Number(arg.trim()) - 1];
    if (item === undefined) {
        await ctx.send(chatId, `❌ 序号越界，请回复 ${command} 重新查看列表。`);
        return null;
    }
    delete settings.pendingSelection;
    return { payload: item.payload, phase: pending.phase, provider: pending.provider };
}
