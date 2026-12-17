import { describeError } from '../../chat/index.js';
import { resolveNumericSelection, setPendingSelection } from './selection.js';
export function safeModel(getter, ctx, label) {
    try {
        return getter();
    }
    catch (error) {
        ctx.log('debug', label + ' failed: ' + describeError(error));
        return undefined;
    }
}
export const safeDefaultModel = (ctx) => safeModel(() => ctx.host.defaultModel?.currentSelection(), ctx, 'currentSelection');
export const safeChatModel = (session, ctx) => safeModel(() => session?.agent.model.current(), ctx, 'model.current');
export const modelLabel = (model) => (model !== undefined ? model.provider + '/' + model.model : '（未设置）');
async function sendModelPickList(ctx, chatId, provider) {
    let models;
    try {
        models = (await ctx.host.llmCatalog?.listModels(provider)) ?? [];
    }
    catch (error) {
        ctx.log('warn', 'listModels failed for ' + provider + ': ' + describeError(error));
        await ctx.send(chatId, `❌ 无法列出 ${provider} 的模型，请重新执行 /model 查看。`);
        return;
    }
    const shown = models.slice(0, 10);
    if (shown.length === 0) {
        await ctx.send(chatId, `（${provider} 下没有可用模型，请重新执行 /model 查看。）`);
        return;
    }
    setPendingSelection(ctx, chatId, { kind: 'model', phase: 'models', provider, items: shown.map(m => ({ label: m.id, payload: m.id })), createdAt: ctx.now() });
    await ctx.send(chatId, `模型列表（${provider}）：\n` + shown.map((m, i) => `${i + 1}. ${m.id}`).join('\n') + '\n回复 /model <序号> 切换当前会话模型。');
}
export async function cmdModel(ctx, chatId, arg) {
    const session = ctx.registry.getSession(chatId);
    if (arg === '') {
        let out = '当前模型：' + modelLabel(safeChatModel(session, ctx) ?? safeDefaultModel(ctx));
        const providerIds = [];
        try {
            for (const provider of (ctx.host.llmCatalog?.listProviders() ?? []).slice(0, 6)) {
                providerIds.push(provider.id);
                try {
                    const models = (await ctx.host.llmCatalog?.listModels(provider.id)) ?? [];
                    out += '\n' + provider.id + ': ' + models.slice(0, 10).map(m => m.id).join(', ');
                }
                catch (error) {
                    out += '\n' + provider.id + ': （列表不可用）';
                    ctx.log('warn', 'listModels failed for ' + provider.id + ': ' + describeError(error));
                }
            }
        }
        catch (error) {
            out += '\n（模型列表不可用）';
            ctx.log('warn', 'listProviders failed: ' + describeError(error));
        }
        if (providerIds.length > 0) {
            out += '\n可选来源：\n' + providerIds.map((id, i) => `${i + 1}. ${id}`).join('\n') + '\n回复 /model <序号> 查看该来源的模型。';
            setPendingSelection(ctx, chatId, { kind: 'model', phase: 'providers', items: providerIds.map(id => ({ label: id, payload: id })), createdAt: ctx.now() });
        }
        await ctx.send(chatId, out);
        return;
    }
    const picked = await resolveNumericSelection(ctx, chatId, 'model', arg, '/model');
    if (picked === null)
        return;
    if (picked !== undefined) {
        if (picked.phase === 'providers') {
            await sendModelPickList(ctx, chatId, picked.payload);
            return;
        }
        if (picked.phase === 'models' && picked.provider !== undefined)
            arg = picked.provider + ' ' + picked.payload;
    }
    const first = arg.split(/\s+/, 1)[0] ?? '';
    const toDefault = first === '--default';
    const rest = toDefault ? arg.slice(first.length).trim() : arg;
    const matched = /^(\S+)[\s/]+(\S+)$/.exec(rest);
    if (matched === null) {
        await ctx.send(chatId, '❌ 参数不完整或无法识别。\n用法：/model <provider> <model> 切换当前会话；/model --default <provider> <model> 修改部署默认');
        return;
    }
    const provider = matched[1];
    const model = matched[2];
    try {
        const models = (await ctx.host.llmCatalog?.listModels(provider)) ?? [];
        if (models.length > 0 && !models.some(x => x.id === model)) {
            await ctx.send(chatId, `❌ ${provider} 下没有模型 ${model}。可用：` + models.slice(0, 10).map(x => x.id).join(', ') + '\n用法：/model <provider> <model> 切换；/model 查看序号列表');
            return;
        }
    }
    catch (error) {
        ctx.log('debug', 'model switch precheck failed for ' + provider + ': ' + describeError(error));
    }
    const next = { provider, model };
    if (toDefault) {
        const defaultModel = ctx.host.defaultModel;
        if (defaultModel === undefined) {
            await ctx.send(chatId, '❌ 当前宿主没有提供部署默认模型接口，默认模型没改');
            return;
        }
        try {
            await defaultModel.saveSelection(next);
        }
        catch (error) {
            ctx.log('warn', 'saveSelection failed: ' + describeError(error));
            await ctx.send(chatId, '❌ 修改部署默认模型失败：' + describeError(error));
            return;
        }
        await ctx.send(chatId, `✅ 已修改部署默认模型：${provider}/${model}（下一步生效）`);
        return;
    }
    if (session === undefined || safeChatModel(session, ctx) === undefined) {
        await ctx.send(chatId, '❌ 当前会话不可用，模型没切换');
        return;
    }
    session.agent.model.select(next);
    await ctx.send(chatId, `✅ 已切换当前会话模型：${provider}/${model}（下一步生效）`);
}
