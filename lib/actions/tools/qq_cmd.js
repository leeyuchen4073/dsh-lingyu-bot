import { chatTargetOfSessionId } from '../../chat/index.js';
import { formatTargetList, listTargetSessions } from './sessions.js';
import { sessionIdOf, textOutput } from './shared.js';
function resolveLine(args) {
    if (args === null || typeof args !== 'object')
        throw new Error('goal、plan、permission、compact、model 必须且只能传一个');
    const a = args;
    const picked = [
        ['goal', a.goal],
        ['plan', a.plan],
        ['permission', a.permission],
        ['compact', a.compact],
        ['model', a.model],
    ].filter(([, value]) => value !== undefined && value !== null);
    if (picked.length !== 1)
        throw new Error('goal、plan、permission、compact、model 必须且只能传一个');
    const [kind, raw] = picked[0];
    if (kind === 'compact') {
        if (raw !== true)
            throw new Error('compact 只接受 true');
        return '/compact';
    }
    if (typeof raw !== 'string')
        throw new Error(kind + ' 要是字符串');
    const content = raw.trim();
    return content === '' ? '/' + kind : '/' + kind + ' ' + content;
}
export function registerHostCommandTools(register, deps, define) {
    register(define({
        name: 'qq_cmd',
        description: '执行宿主斜杠命令：goal/plan/permission/compact/model 直接传参；默认当前会话，可传 session_id 指定其他会话。',
        parameters: {
            goal: { type: 'string', description: '目标内容（也支持 clear、pause、resume、edit …），内部执行 /goal <内容>' },
            plan: { type: 'string', description: '计划内容或 off：进入计划模式并带上内容，off 退出，留空只进入' },
            permission: { type: 'string', description: '权限预设，如 workspace-write、danger-full-access、read-only；内部执行 /permission <值>' },
            compact: { type: 'boolean', description: '传 true 执行 /compact 压缩当前会话上下文' },
            model: { type: 'string', description: '模型参数，如 provider/model；内部执行 /model <值>' },
            list: { type: 'boolean', description: '只列出可注入会话，不执行命令' },
            session_id: { type: 'string', description: '目标 session id（如 astra-123456789）；省略=当前会话' },
        },
        output: textOutput({ type: 'object', additionalProperties: true }, (value) => {
            const v = value;
            return v?.ok === true ? (v.text !== undefined && v.text !== '' ? v.text : '已执行') : '执行失败：' + String(v?.text ?? '未知错误');
        }),
        execute: async (args, exec) => {
            try {
                const a = (args ?? {});
                if (a.list === true) {
                    if ([a.goal, a.plan, a.permission, a.compact, a.model].some(v => v !== undefined && v !== null))
                        return { ok: false, text: 'list 不能和命令字段同时传' };
                    return { ok: true, text: formatTargetList(await listTargetSessions(deps, sessionIdOf(exec))) };
                }
                const line = resolveLine(args);
                const rawSession = args?.session_id;
                const sessionId = typeof rawSession === 'string' && rawSession.trim() !== '' ? rawSession.trim() : sessionIdOf(exec);
                if (sessionId === undefined)
                    return { ok: false, text: '无法确定当前会话' };
                if (deps.registry.isSessionArchived(sessionId))
                    return { ok: false, text: '目标会话已归档' };
                const chatId = deps.registry.chatForSession(sessionId) ?? deps.registry.sessionAccess(sessionId)?.chatId ?? chatTargetOfSessionId(sessionId);
                let agent;
                if (chatId !== undefined) {
                    const active = deps.registry.getSession(chatId);
                    if (active !== undefined && String(active.sessionId) === sessionId)
                        agent = active.agent;
                }
                if (agent === undefined) {
                    if (chatId === undefined)
                        return { ok: false, text: '找不到目标会话对应的 QQ 会话' };
                    agent = await deps.registry.resumeExternalSession(chatId, sessionId);
                }
                const commands = deps.host?.commands;
                if (commands === undefined)
                    return { ok: false, text: '宿主没提供 commands 服务' };
                const executed = await commands.execute(agent, line, [], new AbortController().signal);
                const inner = executed !== null && typeof executed === 'object' ? executed.result : undefined;
                const record = inner !== null && typeof inner === 'object' ? inner : undefined;
                const text = typeof record?.text === 'string' ? record.text : '';
                return record?.kind === 'error' ? { ok: false, text } : { ok: true, text };
            }
            catch (error) {
                return { ok: false, text: error instanceof Error ? error.message : String(error) };
            }
        },
    }));
}
