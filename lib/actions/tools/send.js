import { bubbleGapMs, clampSegmentsInterval, cleanOutboundText, describeError, numericReplyId, stripMarkdown, } from '../../chat/index.js';
import { extForUrl, isUrl } from '../../media/index.js';
import { CHAT_ID, CHAT_ID_FORMAT, fencedMediaFile, imageFileBase64, IMAGE_MAX, resolveChat, textOutput } from './shared.js';
const VOICE_MAX = 15 * 1024 * 1024;
const FILE_MAX = 20 * 1024 * 1024;
/** 管理员/成员 alike：媒体目录 + 该会话工作区 + 自定义素材目录（成员档不再有单独箱子）。 */
function mediaRoots(deps, chatId) {
    const roots = [deps.media.dir, deps.registry.effectiveCwd(chatId)];
    const asset = String(deps.config.assetDir ?? '').trim();
    if (asset !== '' && !roots.includes(asset))
        roots.push(asset);
    return roots;
}
const sendOutput = () => textOutput({ type: 'json' }, (value) => {
    const messageId = value?.messageId;
    return messageId != null ? '已发送（message_id=' + messageId + '）' : '已发送';
});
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
export function registerSendTools(register, deps, define) {
    const wait = deps.wait ?? ((ms) => (ms > 0 ? new Promise(resolve => { setTimeout(resolve, ms); }) : Promise.resolve()));
    register(define({
        name: 'qq_send_image',
        description: '向 QQ 会话发送 1–9 张图片（本地路径或 http(s) URL）',
        parameters: {
            sources: { type: 'array', items: { type: 'string' }, required: true, description: '图片来源，最多 9 个' },
            chat_id: CHAT_ID_FORMAT,
            caption: { type: 'string', description: '说明文字（可选）' },
        },
        output: sendOutput(),
        isConcurrencySafe: () => false,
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
            const caption = typeof a.caption === 'string' ? stripMarkdown(a.caption).trim() : '';
            if (caption !== '')
                segments.push({ type: 'text', data: { text: caption } });
            for (const source of sources) {
                if (isUrl(source)) {
                    let downloaded;
                    try {
                        downloaded = await deps.media.downloadUrl(source, extForUrl(source, 'image'), imageMax);
                    }
                    catch (error) {
                        throw new Error('qq_send_image: 图片来源下载失败或不被允许（' + source + '）：' + describeError(error));
                    }
                    segments.push({ type: 'image', data: { file: await imageFileBase64(downloaded, imageMax, [deps.media.dir]) } });
                }
                else {
                    segments.push({ type: 'image', data: { file: await imageFileBase64(source, imageMax, mediaRoots(deps, chatId)) } });
                }
            }
            const messageId = await deps.outbound.sendSegments(chatId, segments);
            return { sent: true, messageId: messageId ?? null };
        },
    }));
    for (const spec of [
        { name: 'qq_send_voice', description: '向 QQ 会话发送一条语音（本地音频路径）', pathDesc: '本地音频文件路径', segment: 'record', maxBytes: deps.config.maxVoiceBytes ?? VOICE_MAX, withName: false },
        { name: 'qq_send_video', description: '向 QQ 会话发送一条视频（本地路径）', pathDesc: '本地视频文件路径', segment: 'video', maxBytes: deps.config.maxFileBytes ?? FILE_MAX, withName: false },
        { name: 'qq_send_file', description: '向 QQ 会话发送一个文件（本地路径）', pathDesc: '本地文件路径', segment: 'file', maxBytes: deps.config.maxFileBytes ?? FILE_MAX, withName: true },
    ]) {
        register(define({
            name: spec.name,
            description: spec.description,
            parameters: {
                path: { type: 'string', required: true, description: spec.pathDesc },
                ...(spec.withName ? { name: { type: 'string', description: '文件名，默认取路径文件名' } } : {}),
                chat_id: CHAT_ID,
            },
            output: sendOutput(),
            isConcurrencySafe: () => false,
            execute: (args, exec) => sendPath(deps, exec, args, spec.name, spec.segment, spec.maxBytes, spec.withName),
        }));
    }
    register(define({
        name: 'qq_send_forward',
        description: '合并转发多条消息；节点二选一：{ name, content } 或 { id }',
        parameters: {
            messages: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: {
                        id: { type: 'string', description: '要转发的消息 id；填了就不用 name/content' },
                        name: { type: 'string', description: '显示名（≤24 字）' },
                        content: { type: 'string', description: '内容（≤500 字）' },
                    },
                    additionalProperties: true,
                },
                required: true,
                description: '节点列表',
            },
            chat_id: CHAT_ID,
        },
        output: sendOutput(),
        isConcurrencySafe: () => false,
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
    register(define({
        name: 'qq_send_text',
        description: '向 QQ 会话发一条独立文字，可带 reply_to 引用',
        parameters: {
            text: { type: 'string', required: true, description: '要发送的文字' },
            chat_id: CHAT_ID_FORMAT,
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
        register(define({
            name: 'qq_send_segments',
            description: '按顺序发多条独立纯文本气泡（不会自动分段）',
            parameters: {
                segments: { type: 'array', items: { type: 'string' }, required: true, description: '文本段列表：最多 9 段，每段 ≤500 字' },
                intervalMs: { type: 'number', description: '相邻段间隔毫秒（0–3000），省略用配置' },
                chat_id: CHAT_ID_FORMAT,
            },
            output: textOutput({ type: 'json' }, (value) => '已发送 ' + (value.count ?? 0) + ' 条分段消息'),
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
}
