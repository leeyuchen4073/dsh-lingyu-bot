import { checkNapcatAction, checkNapcatParamPaths, napcatActionDescription, napcatApiListing, napcatToolDescription, normalizeActionName, resolveNapcatRules, NAPCAT_API_LIST_ACTION, } from '../napcat-guard.js';
import { assertNapcatAllowed } from './gating.js';
import { sessionIdOf, textOutput } from './shared.js';
export function registerNapcatTools(register, deps, define) {
    const napcatRules = () => deps.napcat ?? resolveNapcatRules({
        allow: deps.config.napcatApiAllow,
        fileRoots: deps.config.napcatApiFileRoots,
    });
    const napcat = napcatRules();
    register(define({
        name: 'qq_napcat_api',
        description: napcatToolDescription(napcat),
        parameters: {
            action: { type: 'string', required: true, description: napcatActionDescription(napcat) },
            params: { type: 'object', additionalProperties: true, description: 'action 参数（JSON 对象）' },
        },
        output: textOutput({ type: 'json' }, value => JSON.stringify(value, null, 2)),
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const a = args;
            const memberTier = deps.registry.toolAccessForSession(sessionIdOf(exec)).memberTier;
            const rules = napcatRules();
            if (!rules.legacy && a.action === NAPCAT_API_LIST_ACTION) {
                if (memberTier)
                    throw new Error('成员档不能查看 napcat 放行清单');
                return napcatApiListing(rules);
            }
            const refused = checkNapcatAction(a.action, rules);
            if (refused !== undefined)
                throw new Error(refused);
            const action = a.action;
            const actionName = normalizeActionName(action);
            assertNapcatAllowed(actionName, memberTier, deps.config.memberNapcatActions);
            const params = typeof a.params === 'object' && a.params !== null ? a.params : {};
            const badPath = await checkNapcatParamPaths(params, rules);
            if (badPath !== undefined)
                throw new Error(badPath);
            if (memberTier && actionName === 'delete_msg') {
                const messageId = params.message_id;
                if (messageId === undefined || messageId === null || messageId === '')
                    throw new Error('成员档撤回需要 message_id');
                let sender = '';
                try {
                    const info = await deps.connection.callApi('get_msg', { message_id: messageId });
                    sender = String(info?.sender?.user_id ?? info?.user_id ?? '');
                }
                catch {
                    throw new Error('成员档只能撤回机器人自己发的消息（查询原消息失败）');
                }
                const selfId = String(deps.connection.selfId ?? '');
                if (selfId === '' || sender !== selfId)
                    throw new Error('成员档只能撤回机器人自己发的消息');
            }
            return await deps.connection.callApi(action, params);
        },
    }));
}
