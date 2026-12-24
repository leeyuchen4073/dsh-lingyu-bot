import { describeError } from '../../chat/index.js';
import { resolveNumericSelection, setPendingSelection } from './selection.js';
function safeModel(getter, ctx, label) {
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
function rememberPick(ctx, chatId, phase, ids, provider) {
    setPendingSelection(ctx, chatId, { kind: 'model', phase, ...(provider === undefined ? {} : { provider }), items: ids.map(id => ({ label: id, payload: id })), createdAt: ctx.now() });
}
const listModels = async (ctx, provider) => (await ctx.host.llmCatalog?.listModels(provider)) ?? [];
async function availableProviders(ctx, only) {
    const catalog = ctx.host.llmCatalog;
    if (catalog === undefined)
        return [];
    try {
        const out = [];
        for (const provider of catalog.listProviders()) {
            if (only !== undefined && provider.id !== only)
                continue;
            try {
                const models = (await listModels(ctx, provider.id)).map(item => item.id);
                if (models.length > 0)
                    out.push({ id: provider.id, models });
            }
            catch (error) {
                ctx.log('warn', 'listModels failed for ' + provider.id + ': ' + describeError(error));
            }
        }
        return out;
    }
    catch (error) {
        ctx.log('warn', 'listProviders failed: ' + describeError(error));
        return [];
    }
}
async function modelError(ctx, provider, model) {
    if (ctx.host.llmCatalog === undefined)
        return undefined;
    const entry = (await availableProviders(ctx, provider))[0];
    if (entry === undefined)
        return `💥 没有可用的模型来源 ${provider}。\n\n💡 用法：/model 查看可用来源`;
    if (!entry.models.includes(model))
        return `💥 ${provider} 下没有模型 ${model}。可用：` + entry.models.slice(0, 10).join(', ') + '\n\n💞 用法：/model <provider> <model> 切换；/model 查看序号列表';
    return undefined;
}
async function sendModelPickList(ctx, chatId, provider) {
    let models;
    try {
        models = await listModels(ctx, provider);
    }
    catch (error) {
        ctx.log('warn', 'listModels failed for ' + provider + ': ' + describeError(error));
        await ctx.send(chatId, `💥 无法列出 ${provider} 的模型，请重新执行 /model 查看。`);
        return;
    }
    const shown = models.slice(0, 10);
    if (shown.length === 0) {
        await ctx.send(chatId, `（${provider} 下没有可用模型，请重新执行 /model 查看。）`);
        return;
    }
    rememberPick(ctx, chatId, 'models', shown.map(m => m.id), provider);
    await ctx.send(chatId, `🤖 ${provider} 模型列表：\n\n` + shown.map((m, i) => `${i + 1}. ${m.id}`).join('\n') + '\n\n💞 回复 /model <序号> 切换会话模型');
}
export async function cmdModel(ctx, chatId, arg) {
    const session = ctx.registry.getSession(chatId);
    if (arg === '') {
        let out = '🤖 当前模型：\n- ' + modelLabel(safeChatModel(session, ctx) ?? safeDefaultModel(ctx));
        const providers = await availableProviders(ctx);
        if (providers.length > 0) {
            out += '\n\n📦 可选来源：\n' + providers.map((provider, i) => `${i + 1}. ${provider.id}`).join('\n');
            // 以后想显示模型串时打开：每个来源下面逐行列出模型，避免逗号拼一行被 QQ 折在模型名中间。
            // const lines = providers.map((provider, i) => `${i + 1}. ${provider.id}\n` + provider.models.slice(0, 10).map(model => `   - ${model}`).join('\n'))
            // out += '\n\n📦 可选来源：\n' + lines.join('\n')
            out += '\n\n💡 回复 /model <序号> 查看来源模型';
            rememberPick(ctx, chatId, 'providers', providers.map(provider => provider.id));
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
        await ctx.send(chatId, '💥 参数不对\n\n💞 用法：/model <来源> <模型>\n\n例：/model siliconflow deepseek-ai/DeepSeek-V4.1-Flash\n加 --default 修改部署默认模型：\n/model --default siliconflow deepseek-ai/DeepSeek-V4.1-Flash');
        return;
    }
    const provider = matched[1];
    const model = matched[2];
    const invalid = await modelError(ctx, provider, model);
    if (invalid !== undefined) {
        await ctx.send(chatId, invalid);
        return;
    }
    const next = { provider, model };
    const defaultModel = ctx.host.defaultModel;
    const action = toDefault ? '修改部署默认模型' : '切换当前会话模型';
    const run = toDefault
        ? defaultModel === undefined ? undefined : () => defaultModel.saveSelection(next)
        : session === undefined ? undefined : () => session.agent.model.select(next);
    if (run === undefined) {
        await ctx.send(chatId, toDefault ? '💥 当前宿主没有提供部署默认模型接口，默认模型没改' : '💥 当前会话不可用，模型没切换');
        return;
    }
    try {
        await run();
    }
    catch (error) {
        ctx.log('warn', (toDefault ? 'saveSelection' : 'model select') + ' failed: ' + describeError(error));
        await ctx.send(chatId, '💥 ' + action + '失败：' + describeError(error));
        return;
    }
    await ctx.send(chatId, `💘 已${action}：${provider}/${model}（下一步生效）`);
}
