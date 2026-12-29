import { readFile, readdir, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { describeError } from '../../chat/index.js';
import { normalizeArg, resolveNumericSelection, setPendingSelection } from './selection.js';
import { resetSession } from './session.js';
import { workspaceDirectory } from '../../shared/workspace.js';
export async function workspaceSuffix(ctx, cwd) {
    try {
        const workspace = await ctx.host.workspaceRegistry?.resolveByPath(cwd);
        return workspace !== undefined ? `（${workspace.sessionIds.length} 个会话）` : '（无 workspace 记录）';
    }
    catch (error) {
        ctx.log('debug', 'resolveByPath failed: ' + describeError(error));
        return '';
    }
}
export async function cmdWorkspace(ctx, chatId, arg) {
    arg = normalizeArg(arg);
    const workspaces = ctx.host.workspaceRegistry;
    if (arg === '') {
        setPendingSelection(ctx, chatId, undefined);
        const cwd = ctx.registry.effectiveCwd(chatId);
        const suffix = await workspaceSuffix(ctx, cwd);
        let out = `📁 当前工作目录：\n${cwd}\n${suffix}`;
        try {
            const list = workspaces?.list?.() ?? [];
            const known = list.flatMap(item => { const path = workspaceDirectory(workspaces, item); return path === undefined ? [] : [{ item, path }]; });
            if (known.length > 0) {
                let cwdReal = cwd;
                try {
                    cwdReal = await realpath(cwd);
                }
                catch { /* 目录不存在时按原值标当前 */ }
                const entries = known.map((row, i) => `${i + 1}. ${row.path}（${row.item.sessionIds.length} 会话）${row.path === cwd || row.path === cwdReal ? ' ← 当前' : ''}`);
                out += '\n\n📂 工作区列表：\n\n' + entries.join('\n\n');
                out += '\n\n💞 回复 /workspace <序号> 切换；/workspace <目录> 切换';
                setPendingSelection(ctx, chatId, { kind: 'workspace', items: known.map(row => ({ label: row.path, payload: row.path })), createdAt: ctx.now() });
            }
            else {
                out += '\n\n💞 用法：/workspace <目录> 切换；/workspace list 列出全部';
            }
        }
        catch (error) {
            ctx.log('debug', 'workspace list failed: ' + describeError(error));
            out += '\n\n💞 用法：/workspace <目录> 切换；/workspace list 列出全部';
        }
        await ctx.send(chatId, out);
        return;
    }
    if (arg === 'list') {
        try {
            const list = workspaces?.list?.() ?? [];
            if (list.length === 0) {
                await ctx.send(chatId, '（没有任何 workspace 记录）');
                return;
            }
            await ctx.send(chatId, '📂 工作区列表：\n\n' + list.map((item, i) => `${i + 1}. 路径：${workspaceDirectory(workspaces, item) ?? '（目录未知）'}（${item.sessionIds.length} 会话）\n   ID：${item.id}`).join('\n\n'));
        }
        catch (error) {
            ctx.log('debug', 'workspace list failed: ' + describeError(error));
            await ctx.send(chatId, '💥 无法列出工作区。\n\n💡 发 /workspace 查看当前工作目录');
        }
        return;
    }
    // 切换会 resetChat 打断运行中回合；只读的裸查看/list 在上方不受忙限制，pending 不能被忙拒消费。
    if (ctx.turn.isBusy(chatId)) {
        await ctx.send(chatId, '💥 当前正在生成回复，请先 /stop 再切换工作区。');
        return;
    }
    const picked = await resolveNumericSelection(ctx, chatId, 'workspace', arg, '/workspace');
    if (picked === null)
        return;
    if (picked !== undefined)
        arg = picked.payload;
    try {
        const path = await realpath(arg);
        const info = await stat(path);
        if (!info.isDirectory()) {
            await ctx.send(chatId, `💥 不是目录：${arg}\n\n💡 发 /workspace 看编号列表，或 /workspace list 看全部`);
            return;
        }
        const hadChat = ctx.registry.getSession(chatId) !== undefined;
        ctx.registry.getSettings(chatId).workspacePath = path;
        ctx.registry.noteWorkspaceOverride(chatId);
        ctx.registry.saveMappingDebounced();
        if (hadChat)
            await resetSession(ctx, chatId, false);
        await ctx.send(chatId, `💘 工作区已切换：${path}\n\n下一条消息将使用新工作区（新会话）。`);
        ctx.log('info', 'workspace switch for ' + chatId + ' -> ' + path);
    }
    catch (error) {
        ctx.log('debug', 'workspace switch failed: ' + describeError(error));
        await ctx.send(chatId, `💥 目录无效或不可访问：${arg}\n\n💡 发 /workspace 看编号列表，或 /workspace list 看全部`);
    }
}
async function listPresets(dshHome, log) {
    if (dshHome === undefined || dshHome === '')
        return [];
    const root = join(dshHome, '.agent-presets');
    try {
        const out = [];
        for (const entry of await readdir(root, { withFileTypes: true })) {
            if (!entry.isDirectory())
                continue;
            let label = entry.name;
            try {
                const matched = /^name\s*:\s*(.+?)\s*$/m.exec(await readFile(join(root, entry.name, 'preset.yml'), 'utf8'));
                if (matched !== null && matched[1].trim() !== '')
                    label = matched[1].trim();
            }
            catch { /* 没有 preset.yml 用目录名 */ }
            out.push(entry.name + (label !== entry.name ? '（' + label + '）' : ''));
        }
        return out.sort();
    }
    catch (error) {
        log('debug', 'preset enumeration failed: ' + describeError(error));
        return [];
    }
}
export async function cmdPreset(ctx, chatId, arg) {
    arg = normalizeArg(arg);
    const listed = await listPresets(ctx.host.dshHome, ctx.log);
    const settings = ctx.registry.getSettings(chatId);
    if (arg.trim() === '') {
        const current = settings.presetOverride ?? await ctx.registry.resolvePresetId(chatId) ?? ctx.host.agentPresets?.defaultId;
        let out = '🎭 当前预设：' + (current ?? '（未记录）') + (settings.presetOverride !== undefined ? '（/preset 覆盖）' : '');
        if (listed.length > 0) {
            out += '\n\n📋 可用预设：\n\n' + listed.map((item, i) => `${i + 1}. ${item}`).join('\n\n');
            setPendingSelection(ctx, chatId, { kind: 'preset', items: listed.map(item => ({ label: item, payload: item.split('（')[0] })), createdAt: ctx.now() });
        }
        out += '\n\n💞 用法：/preset <id> 切换（重建会话）；/preset 查看';
        if (listed.length > 0)
            out += '\n\n💞 回复 /preset <序号> 切换';
        await ctx.send(chatId, out);
        return;
    }
    // 切换会重建会话；裸查看（上方）忙时仍可用，这里只拦切换且不动 pending/设置。
    if (ctx.turn.isBusy(chatId)) {
        await ctx.send(chatId, '💥 当前正在生成回复，请先 /stop 再切换预设。');
        return;
    }
    const picked = await resolveNumericSelection(ctx, chatId, 'preset', arg, '/preset');
    if (picked === null)
        return;
    if (picked !== undefined)
        arg = picked.payload;
    const id = arg.trim();
    if (ctx.host.agentPresets === undefined) {
        await ctx.send(chatId, '💥 当前宿主未提供 agentPresets 服务。');
        return;
    }
    let resolvedId;
    try {
        resolvedId = (await ctx.host.agentPresets.resolve(id)).id;
    }
    catch (error) {
        ctx.log('debug', 'preset resolve failed: ' + describeError(error));
        await ctx.send(chatId, '💥 预设不存在：' + id + (listed.length > 0 ? '\n可用：' + listed.join(', ') : '\n（空缺）') + '\n\n💞 用法：/preset <id|序号> 切换（重建会话）');
        return;
    }
    settings.presetOverride = resolvedId;
    ctx.registry.saveMappingDebounced();
    if (ctx.registry.getSession(chatId) !== undefined || await ctx.registry.sessionIdFromMapping(chatId) !== undefined)
        await resetSession(ctx, chatId, false);
    ctx.log('info', 'preset switch for ' + chatId + ' -> ' + resolvedId);
    await ctx.send(chatId, `💘 预设已切换：${resolvedId}\n\n下一条消息将重建会话并按新预设运行。`);
}
