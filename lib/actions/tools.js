import { defineTool } from '@deepseek-ai/dsh-tools';
import { bubbleGapMs, clampSegmentsInterval, cleanOutboundText, displayNameOf, numericReplyId, parseInbound, parseTarget, stripMarkdown, } from '../chat/index.js';
import { extForUrl, fileToBase64, isUrl } from '../media/index.js';
import { normalizeMessageSnapshot } from '../onebot/normalize.js';
import { checkNapcatAction, checkNapcatParamPaths, napcatActionDescription, napcatApiListing, napcatToolDescription, resolveNapcatRules, NAPCAT_API_LIST_ACTION, } from './napcat-guard.js';
import { SILENT_MAX_MINUTES } from './commands.js';
export const MEMBER_ALLOWED_TOOLS = new Set([
    'qq_send_text', 'qq_send_image', 'qq_send_voice', 'qq_send_video', 'qq_send_file', 'qq_send_segments', 'qq_poke',
    'qq_group_history', 'qq_napcat_api',
]);
export const MEMBER_ALLOWED_NAPCAT_ACTIONS = new Set(['delete_msg', 'get_forward_msg']);
const MEMBER_TOOL_HINT = '群里成员可用文字/图片/语音/视频/文件/分段/戳一戳/群历史；qq_napcat_api 仅撤回自己的消息与合并转发自查（get_forward_msg）；发送合并转发仅管理员';
const IMAGE_MAX = 8 * 1024 * 1024;
const VOICE_MAX = 15 * 1024 * 1024;
const FILE_MAX = 20 * 1024 * 1024;
const sessionIdOf = (exec) => (exec?.agent?.session?.id === undefined ? undefined : String(exec.agent.session.id));
const describeError = (error) => (error instanceof Error ? (error.message !== '' ? error.message : error.name) : String(error));
function resolveChat(deps, exec, chatIdArg) {
    const sessionId = sessionIdOf(exec);
    const own = sessionId === undefined ? undefined : deps.registry.chatForSession(sessionId);
    const explicit = typeof chatIdArg === 'string' && chatIdArg.trim() !== '' ? chatIdArg.trim() : undefined;
    const chatId = explicit ?? own;
    if (chatId === undefined)
        throw new Error('无法确定目标会话：请传 chat_id（格式 private:<qq> 或 group:<群号>）');
    const access = deps.registry.toolAccessForSession(sessionId);
    if (access.memberTier && own !== undefined && chatId !== own)
        throw new Error('成员档只能操作当前会话：' + own);
    return chatId;
}
/** 管理员/成员 alike：媒体目录 + 该会话工作区（成员档不再有单独箱子）。 */
function mediaRoots(deps, chatId) {
    return [deps.media.dir, deps.registry.effectiveCwd(chatId)];
}
async function fencedMediaFile(path, maxBytes, allowedRoots) {
    try {
        return await fileToBase64(path, { maxBytes, allowedRoots });
    }
    catch (error) {
        if (error instanceof Error && error.message.startsWith('path not allowed or does not exist'))
            throw new Error('本地路径不在允许的媒体目录内（媒体目录或会话工作区），或文件不存在：' + path);
        throw error;
    }
}
function sendOutput() {
    return {
        schema: { type: 'json' },
        render: (_args, value) => [{ type: 'text', text: value?.messageId != null ? '已发送（message_id=' + value.messageId + '）' : '已发送' }],
    };
}
async function sendPath(deps, exec, args, tool, segmentType, maxBytes, withName) {
    if (typeof args.path !== 'string' || args.path === '')
        throw new Error(tool + ': path 必填');
    const chatId = resolveChat(deps, exec, args.chat_id);
    const file = await fencedMediaFile(args.path, maxBytes, mediaRoots(deps, chatId));
    const data = { file };
    if (withName)
        data.name = typeof args.name === 'string' && args.name !== '' ? args.name : args.path.split(/[\\/]/).pop() ?? 'file';
    const messageId = await deps.outbound.sendSegments(chatId, [{ type: segmentType, data }]);
    return { sent: true, messageId: messageId ?? null };
}
function forwardNodeId(raw) {
    if (typeof raw !== 'string')
        return undefined;
    const text = raw.trim();
    const value = numericReplyId(text);
    return value === undefined || value === 0 ? undefined : text;
}
export function registerTools(agentCtx, deps) {
    const disposers = [];
    const napcatRules = () => deps.napcat ?? resolveNapcatRules({ allow: deps.config.napcatApiAllow, fileRoots: deps.config.napcatApiFileRoots });
    const napcat = napcatRules();
    const wait = deps.wait ?? ((ms) => (ms > 0 ? new Promise(resolve => { setTimeout(resolve, ms); }) : Promise.resolve()));
    const register = (tool) => {
        const execute = tool.execute;
        const toolName = tool.name;
        const gated = {
            ...tool,
            execute: async (args, exec) => {
                if (!deps.registry.toolAccessForSession(sessionIdOf(exec)).allTools && !MEMBER_ALLOWED_TOOLS.has(toolName))
                    throw new Error('当前发言人为成员档位，' + toolName + ' 不对成员开放：' + MEMBER_TOOL_HINT);
                return execute(args, exec);
            },
        };
        disposers.push(agentCtx.tools.register(gated));
    };
    register(defineTool({
        name: 'qq_send_image',
        description: '向 QQ 会话发送一张或多张图片（本地文件路径或 http(s) URL，最多 9 张）。用于回复用户时附带截图/生成图等。',
        parameters: {
            sources: { type: 'array', items: { type: 'string' }, required: true, description: '图片来源：本地绝对路径或 http(s) URL，最多 9 个' },
            chat_id: { type: 'string', description: '目标会话，格式 private:<QQ号> 或 group:<群号>；省略时默认当前会话' },
            caption: { type: 'string', description: '图片说明文字（可选，作为图片前的文本发送）' },
        },
        output: sendOutput(),
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const imageMax = deps.config.outboundImageMaxBytes ?? IMAGE_MAX;
            const a = args;
            const sources = Array.isArray(a.sources) ? a.sources.filter((s) => typeof s === 'string' && s.trim() !== '') : [];
            if (sources.length === 0)
                throw new Error('qq_send_image: sources 不能为空');
            if (sources.length > 9)
                throw new Error('qq_send_image: 一次最多 9 张图片');
            const chatId = resolveChat(deps, exec, a.chat_id);
            const segments = [];
            if (typeof a.caption === 'string' && a.caption !== '') {
                const caption = stripMarkdown(a.caption).trim();
                if (caption !== '')
                    segments.push({ type: 'text', data: { text: caption } });
            }
            for (const source of sources) {
                if (isUrl(source)) {
                    let downloaded;
                    try {
                        downloaded = await deps.media.downloadUrl(source, extForUrl(source, 'image'), imageMax);
                    }
                    catch (error) {
                        throw new Error('qq_send_image: 图片来源下载失败或不被允许（' + source + '）：' + describeError(error));
                    }
                    segments.push({ type: 'image', data: { file: await fileToBase64(downloaded, { maxBytes: imageMax, allowedRoots: [deps.media.dir] }) } });
                }
                else
                    segments.push({ type: 'image', data: { file: await fencedMediaFile(source, imageMax, mediaRoots(deps, chatId)) } });
            }
            const messageId = await deps.outbound.sendSegments(chatId, segments);
            return { sent: true, messageId: messageId ?? null };
        },
    }));
    register(defineTool({
        name: 'qq_send_voice',
        description: '向 QQ 会话发送一条语音消息（本地音频文件路径，mp3/wav/silk 等；NapCat 负责转码）。',
        parameters: {
            path: { type: 'string', required: true, description: '本地音频文件绝对路径' },
            chat_id: { type: 'string', description: '目标会话；省略时默认当前会话' },
        },
        output: sendOutput(),
        isConcurrencySafe: () => true,
        execute: (args, exec) => sendPath(deps, exec, args, 'qq_send_voice', 'record', deps.config.maxVoiceBytes ?? VOICE_MAX, false),
    }));
    register(defineTool({
        name: 'qq_send_video',
        description: '向 QQ 会话发送一条视频消息（本地视频文件绝对路径）。',
        parameters: {
            path: { type: 'string', required: true, description: '本地视频文件绝对路径' },
            chat_id: { type: 'string', description: '目标会话；省略时默认当前会话' },
        },
        output: sendOutput(),
        isConcurrencySafe: () => true,
        execute: (args, exec) => sendPath(deps, exec, args, 'qq_send_video', 'video', deps.config.maxFileBytes ?? FILE_MAX, false),
    }));
    register(defineTool({
        name: 'qq_send_file',
        description: '向 QQ 会话发送一个文件（本地文件绝对路径）。',
        parameters: {
            path: { type: 'string', required: true, description: '本地文件绝对路径' },
            name: { type: 'string', description: '文件名（默认取路径文件名）' },
            chat_id: { type: 'string', description: '目标会话；省略时默认当前会话' },
        },
        output: sendOutput(),
        isConcurrencySafe: () => true,
        execute: (args, exec) => sendPath(deps, exec, args, 'qq_send_file', 'file', deps.config.maxFileBytes ?? FILE_MAX, true),
    }));
    register(defineTool({
        name: 'qq_send_forward',
        description: '以「合并转发」形式向 QQ 会话发送多条消息（适合代码+说明、分步报告、把几条聊天记录转给别人等）。每个节点二选一：自己写的 { name, content }；或 { id } 转发一条已有消息（显示原发送者和原内容）。两种可以混排。',
        parameters: {
            messages: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: {
                        id: { type: 'string', description: '要转发的已有消息的 message_id（十进制数字串，如前缀行里的 #12 那个）；填了就转发那条消息，name/content 不用填、填了也不用' },
                        name: { type: 'string', description: '自写节点的显示名（≤24 字，默认「助手」）' },
                        content: { type: 'string', description: '自写节点的消息内容（≤500 字；不带 id 时必填）' },
                    },
                    additionalProperties: true,
                },
                required: true,
                description: '合并转发的消息节点列表，按顺序展示',
            },
            chat_id: { type: 'string', description: '目标会话；省略时默认当前会话' },
        },
        output: sendOutput(),
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const a = args;
            if (!Array.isArray(a.messages) || a.messages.length === 0)
                throw new Error('qq_send_forward: messages 不能为空');
            const nodes = a.messages.map((item, index) => {
                const node = (item ?? {});
                if (node.id !== undefined && node.id !== null && node.id !== '') {
                    const id = forwardNodeId(node.id);
                    if (id === undefined)
                        throw new Error('qq_send_forward: 第 ' + (index + 1) + ' 条的 id 不是有效的消息 id（要十进制数字串，如前缀行里的 #12 那个）');
                    return { id };
                }
                return { name: typeof node.name === 'string' && node.name !== '' ? node.name : '助手', content: typeof node.content === 'string' ? node.content : '' };
            });
            if (nodes.some(node => 'content' in node && node.content === ''))
                throw new Error('qq_send_forward: 每条消息都需要 content（转发已有消息用 id）');
            const chatId = resolveChat(deps, exec, a.chat_id);
            await deps.outbound.sendForward(chatId, nodes);
            return { sent: true, messageId: null };
        },
    }));
    register(defineTool({
        name: 'qq_send_text',
        description: '向 QQ 会话发送一条独立的文字消息，可选地引用某条消息（reply_to=那条消息的 messageId）。对方一次连发多条时用它一条一条答。',
        parameters: {
            text: { type: 'string', required: true, description: '要发送的文字' },
            chat_id: { type: 'string', description: '目标会话，格式 private:<QQ号> 或 group:<群号>；省略时默认当前会话' },
            reply_to: {
                type: 'string',
                description: deps.config.promptStyle === 'plain'
                    ? '要引用的消息 id（消息抬头里「这条编号」后面那串），省略=不引用'
                    : '要引用的消息 id：入站前缀行里的 #12，或真实的 message id；省略=不引用',
            },
        },
        output: sendOutput(),
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const a = args;
            const raw = typeof a.text === 'string' ? a.text : '';
            const text = deps.config.outboundDefenseEnabled === false ? raw : cleanOutboundText(raw, { promptStyle: deps.config.promptStyle });
            if (text.trim() === '')
                throw new Error('qq_send_text: text 不能为空');
            const chatId = resolveChat(deps, exec, a.chat_id);
            const replyTo = typeof a.reply_to === 'string' && a.reply_to.trim() !== '' ? a.reply_to.trim() : undefined;
            const ids = await deps.outbound.sendText(chatId, text, replyTo === undefined ? {} : { replyTo });
            return { sent: true, messageId: ids.length > 0 ? String(ids[ids.length - 1]) : null };
        },
    }));
    if (deps.config.segments?.enabled === true)
        register(defineTool({
            name: 'qq_send_segments',
            description: '向 QQ 会话按顺序发送多条独立的纯文本气泡（每段一条单独消息）。仅在你明确需要分条呈现时使用——不会自动分段，需自行拆好每段文字；相邻两段的等待默认跟正文分条一个节奏（按下一段的字数算，带随机抖动），插件配置了固定间隔时用它（可用本工具的 intervalMs 参数临时覆盖）。普通回复请直接输出文本即可。',
            parameters: {
                segments: { type: 'array', items: { type: 'string' }, required: true, description: '文本段列表：按顺序逐条发送为独立气泡；最多 9 段，每段 ≤500 字且不能为空' },
                intervalMs: { type: 'number', description: '可选：覆盖全局的相邻段发送间隔（毫秒，0–3000，超界按边界截断）；省略时用插件页配置 segments.intervalMs（默认 1000 = 每段之间隔 1 秒）' },
                chat_id: { type: 'string', description: '目标会话，格式 private:<QQ号> 或 group:<群号>；省略时默认当前会话' },
            },
            output: {
                schema: { type: 'json' },
                render: (_args, value) => {
                    const v = value;
                    return [{ type: 'text', text: '已发送 ' + (v.count ?? 0) + ' 条分段消息' }];
                },
            },
            isConcurrencySafe: () => false,
            execute: async (args, exec) => {
                const a = args;
                const texts = Array.isArray(a.segments) ? a.segments.filter((s) => typeof s === 'string' && s.trim() !== '') : [];
                if (texts.length === 0)
                    throw new Error('qq_send_segments: segments 不能为空（需为非空文本段数组）');
                if (texts.length > 9)
                    throw new Error('qq_send_segments: 一次最多 9 段');
                if (texts.some(t => t.length > 500))
                    throw new Error('qq_send_segments: 每段最多 500 字');
                const override = typeof a.intervalMs === 'number' && Number.isFinite(a.intervalMs);
                const configured = clampSegmentsInterval(deps.config.segments?.intervalMs ?? 0);
                const intervalMs = override ? clampSegmentsInterval(a.intervalMs) : configured;
                const autoGap = !override && configured === 0 && deps.config.bubblesEnabled !== false;
                const cleaned = texts.map(t => stripMarkdown(t).trim()).filter(t => t !== '');
                if (cleaned.length === 0)
                    throw new Error('qq_send_segments: 去掉 Markdown 后没有可发送内容');
                const chatId = resolveChat(deps, exec, a.chat_id);
                if (cleaned.length < texts.length)
                    deps.log('info', 'qq_send_segments: ' + (texts.length - cleaned.length) + '/' + texts.length + ' 段 Markdown 清洗后为空，已丢弃: chat=' + chatId);
                const messageIds = [];
                for (let i = 0; i < cleaned.length; i += 1) {
                    if (i > 0)
                        await wait(autoGap ? bubbleGapMs(cleaned[i], deps.config) : intervalMs);
                    messageIds.push((await deps.outbound.sendSegments(chatId, [{ type: 'text', data: { text: cleaned[i] } }])) ?? null);
                }
                return { sent: true, count: messageIds.length, messageIds };
            },
        }));
    register(defineTool({
        name: 'qq_napcat_api',
        description: napcatToolDescription(napcat),
        parameters: {
            action: { type: 'string', required: true, description: napcatActionDescription(napcat) },
            params: { type: 'object', additionalProperties: true, description: 'action 参数（JSON 对象）' },
        },
        output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }] },
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const a = args;
            const memberTier = !deps.registry.toolAccessForSession(sessionIdOf(exec)).allTools;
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
            if (memberTier && !MEMBER_ALLOWED_NAPCAT_ACTIONS.has(action)) {
                throw new Error('当前发言人为成员档位，qq_napcat_api 只放行 ' + [...MEMBER_ALLOWED_NAPCAT_ACTIONS].join(', ') + '（撤回、合并转发自查）');
            }
            const params = typeof a.params === 'object' && a.params !== null ? a.params : {};
            const badPath = await checkNapcatParamPaths(params, rules);
            if (badPath !== undefined)
                throw new Error(badPath);
            if (memberTier && action === 'delete_msg') {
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
    const pokeOn = () => deps.config.pokeEnabled !== false;
    register(defineTool({
        name: 'qq_poke',
        description: '戳一戳某人（拍一拍）。群里要带 group_id，私聊不带。被戳了想还回去，或者对方半天不回、想催一下的时候用。当前：' + (pokeOn() ? '开' : '关') + '。',
        parameters: {
            user_id: { type: 'string', required: true, description: '被戳的人的 QQ 号' },
            group_id: { type: 'string', description: '群号；群聊里必填，私聊省略' },
        },
        output: {
            schema: { type: 'json' },
            render: (_args, value) => {
                const v = value;
                return [{ type: 'text', text: v?.ok === false ? '没戳成：' + v.reason : '戳了' }];
            },
        },
        isConcurrencySafe: () => true,
        execute: (async (args, exec) => {
            if (!pokeOn())
                return { ok: false, reason: '戳一戳已关闭（pokeEnabled=false），先在设置里打开' };
            const raw = (args ?? {});
            const userId = String(raw.user_id ?? '').trim();
            let groupId = String(raw.group_id ?? '').trim();
            if (!/^\d+$/.test(userId))
                return { ok: false, reason: 'user_id 得是 QQ 号' };
            if (groupId !== '' && !/^\d+$/.test(groupId))
                return { ok: false, reason: 'group_id 得是群号' };
            if (!deps.registry.toolAccessForSession(sessionIdOf(exec)).allTools) {
                const own = sessionIdOf(exec) === undefined ? undefined : deps.registry.chatForSession(sessionIdOf(exec));
                const target = own === undefined ? undefined : parseTarget(own);
                if (target?.kind === 'group') {
                    if (groupId !== '' && groupId !== target.id)
                        return { ok: false, reason: '成员档只能戳当前群里的成员' };
                    groupId = target.id;
                }
                else if (target?.kind === 'private') {
                    if (groupId !== '')
                        return { ok: false, reason: '私聊里不能带群号戳人' };
                    if (userId !== target.id)
                        return { ok: false, reason: '成员档在私聊里只能戳当前对话的人' };
                }
            }
            const params = groupId !== '' ? { user_id: userId, group_id: groupId } : { user_id: userId };
            try {
                await deps.connection.callApi('send_poke', params);
                return groupId !== '' ? { ok: true, userId, groupId } : { ok: true, userId };
            }
            catch (error) {
                return { ok: false, reason: describeError(error) };
            }
        }),
    }));
    register(defineTool({
        name: 'qq_group_history',
        description: '拉取群聊最近消息历史（供总结群内上下文、查看用户之前的发言）。仅群聊可用。',
        parameters: {
            chat_id: { type: 'string', description: '目标群会话 group:<群号>；省略时默认当前会话（须为群聊）' },
            count: { type: 'number', description: '拉取条数（≤50，默认 20）' },
            message_seq: { type: 'number', description: '翻页锚点：从这条消息 id 往前取（可选；作为 message_id 参数发给协议端）' },
        },
        output: {
            schema: { type: 'array', items: { type: 'object', additionalProperties: true } },
            render: (_args, value) => {
                const list = Array.isArray(value) ? value : [];
                if (list.length === 0)
                    return [{ type: 'text', text: '没有历史消息' }];
                const lines = list.map((item) => {
                    const row = item;
                    const sec = Number(row.time);
                    const d = Number.isFinite(sec) && sec > 0 ? new Date(sec * 1000) : null;
                    const hh = d !== null ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '--:--';
                    return hh + ' ' + displayNameOf(row) + '(' + String(row.user_id ?? '') + ')：' + String(row.text ?? '').replace(/\r/g, '');
                });
                return [{ type: 'text', text: lines.join('\n') }];
            },
        },
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const a = args;
            const chatId = resolveChat(deps, exec, a.chat_id);
            const target = parseTarget(chatId);
            if (target?.kind !== 'group')
                throw new Error('qq_group_history: 仅支持群聊');
            const count = Math.min(Math.max(typeof a.count === 'number' ? Math.floor(a.count) : 20, 1), 50);
            const params = { group_id: Number(target.id), count };
            if (typeof a.message_seq === 'number')
                params.message_id = a.message_seq;
            const data = await deps.connection.callApi('get_group_msg_history', params);
            const messages = Array.isArray(data?.messages) ? data.messages : [];
            return messages.map((item) => {
                const snapshot = normalizeMessageSnapshot(item);
                return {
                    message_id: snapshot !== undefined && snapshot.messageId !== '' ? snapshot.messageId : null,
                    time: snapshot !== undefined && snapshot.time > 0 ? String(snapshot.time) : null,
                    user_id: snapshot !== undefined && snapshot.userId !== '' ? snapshot.userId : null,
                    nickname: snapshot !== undefined && snapshot.nickname !== '' ? snapshot.nickname : String(snapshot?.userId ?? ''),
                    text: parseInbound(snapshot?.segments).text,
                };
            });
        },
    }));
    register(defineTool({
        name: 'qq_silent',
        description: '临时免打扰（不想说话）：当前会话在 N 分钟内不处理普通消息；期间发来的消息会攒成留言，到期自动按原时间补投给你；斜杠命令不受影响。分钟数必须填，传 0 = 提前解除。',
        parameters: {
            minutes: { type: 'number', description: '静音分钟数（1–1440）；0 = 解除；必填' },
        },
        output: {
            schema: { type: 'object', additionalProperties: true },
            render: (_args, value) => {
                const v = value;
                if (v?.ok !== true)
                    return [{ type: 'text', text: '没设成：' + String(v?.reason ?? '未知错误') }];
                if (v.lifted === true)
                    return [{ type: 'text', text: v.wasOn === true ? '已解除静音' : '本来就没在静音' }];
                return [{ type: 'text', text: '已静音 ' + String(v.minutes ?? '') + ' 分钟（至 ' + String(v.until ?? '') + '）' }];
            },
        },
        execute: async (args, exec) => {
            const a = args;
            try {
                const chatId = resolveChat(deps, exec, undefined);
                const settings = deps.registry.getSettings(chatId);
                const now = Date.now();
                if (a.minutes === 0 || a.minutes === '0') {
                    const wasOn = (settings.silentUntil ?? 0) > now;
                    delete settings.silentUntil;
                    deps.registry.saveMappingDebounced();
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
                deps.log('info', 'qq_silent ' + minutes + 'm for ' + chatId);
                return { ok: true, minutes, until: new Date(until).toLocaleString('zh-CN', { hour12: false }) };
            }
            catch (error) {
                return { ok: false, reason: describeError(error) };
            }
        },
    }));
    return () => {
        for (const dispose of disposers.splice(0)) {
            try {
                dispose();
            }
            catch {
                // 已释放/重复释放不影响摘除
            }
        }
    };
}
