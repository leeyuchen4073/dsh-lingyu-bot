export const modeLabel = (interimOverride, globalInterim) => (interimOverride ?? globalInterim) ? 'interim（合并卡片）' : 'instant（逐条即时）';
export async function cmdMode(ctx, chatId, arg) {
    const value = arg.trim().toLowerCase();
    const settings = ctx.registry.getSettings(chatId);
    const label = () => modeLabel(settings.interimOverride, ctx.config.interimMessages === true);
    if (value === '' || value === 'status' || value === 'view') {
        const suffix = settings.interimOverride !== undefined ? '（/mode 覆盖）' : '（全局配置）';
        await ctx.send(chatId, `📤 当前出站模式：\n\n${label()}${suffix}\n\n💞 用法：/mode interim|instant 切换`);
        return;
    }
    if (['interim', 'on', 'merge', 'instant', 'off', 'direct'].includes(value)) {
        settings.interimOverride = ['interim', 'on', 'merge'].includes(value);
        ctx.registry.saveMappingDebounced();
        await ctx.send(chatId, '💘 出站模式已切换为 ' + (settings.interimOverride ? 'interim（合并卡片）' : 'instant（逐条即时）') + '\n\n下一条回复生效。');
        return;
    }
    await ctx.send(chatId, `💥 无法识别的出站模式：${arg.trim()}\n当前生效：${label()}\n\n💞 用法：/mode interim|instant 切换；/mode 查看当前`);
}
