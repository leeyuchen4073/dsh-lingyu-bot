import { parseTarget } from '../../chat/index.js';
import { bubbleGapMs, clampSegmentsInterval, cleanOutboundText, describeError, numericReplyId, stripMarkdown, } from '../../chat/index.js';
import { extForUrl, fileToBase64, isUrl, resolveContainedPath, webpToPngBase64 } from '../../media/index.js';
import { QQ_FACES } from '../../onebot/qq-faces.js';
import { CHAT_ID, CHAT_ID_FORMAT, fencedMediaFile, IMAGE_MAX, resolveChat, sessionIdOf, textOutput } from './shared.js';
const VOICE_MAX = 15 * 1024 * 1024;
const FILE_MAX = 20 * 1024 * 1024;
const RECALL_WINDOW_MS = 2 * 60_000;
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
                    const converted = /\.webp$/i.test(downloaded) ? await webpToPngBase64(downloaded, imageMax) : undefined;
                    segments.push({ type: 'image', data: { file: converted ?? await fileToBase64(downloaded, { maxBytes: imageMax, allowedRoots: [deps.media.dir] }) } });
                }
                else {
                    const roots = mediaRoots(deps, chatId);
                    const real = await resolveContainedPath(roots, source);
                    const converted = real != null && /\.webp$/i.test(real) ? await webpToPngBase64(real, imageMax) : undefined;
                    segments.push({ type: 'image', data: { file: converted ?? await fencedMediaFile(source, imageMax, roots) } });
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
            isConcurrencySafe: () => true,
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
    register(define({
        name: 'qq_recall',
        description: '撤回我刚发的消息（最多 5 条，限 2 分钟内）',
        parameters: {
            count: { type: 'number', description: '连续撤回几条（1–5，默认 1）' },
            match: { type: 'string', description: '按内容找某条撤回' },
            chat_id: CHAT_ID_FORMAT,
        },
        output: textOutput({ type: 'object', additionalProperties: true }, (value) => {
            const v = value;
            if (v?.ok !== true) {
                const done = Array.isArray(v?.recalled) ? v.recalled.length : 0;
                return done > 0 ? '撤回了 ' + done + ' 条，但有一条失败：' + String(v?.error ?? '') : '没撤成：' + String(v?.error ?? '未知错误');
            }
            return '已撤回 ' + String(v?.recalled?.length ?? 0) + ' 条消息';
        }),
        isConcurrencySafe: () => false,
        execute: async (args, exec) => {
            const a = args;
            const chatId = resolveChat(deps, exec, a.chat_id);
            const countProvided = a.count !== undefined && a.count !== null && a.count !== '';
            const matchProvided = a.match !== undefined && a.match !== null && a.match !== '';
            const rawCount = countProvided ? Number(a.count) : 1;
            if (!Number.isInteger(rawCount) || rawCount < 1 || rawCount > 5)
                throw new Error('qq_recall: count 需为整数 1–5');
            if (matchProvided && countProvided)
                throw new Error('qq_recall: match 不能和 count 同时用');
            if (a.match !== undefined && a.match !== null && typeof a.match !== 'string')
                throw new Error('qq_recall: match 需为字符串');
            const needle = matchProvided ? String(a.match).trim() : '';
            if (matchProvided && needle === '')
                throw new Error('qq_recall: match 不能为空');
            if (deps.outbound.recentSentMessages === undefined)
                throw new Error('qq_recall: 当前出站不支持撤回记录');
            const now = deps.now?.() ?? Date.now();
            const recent = deps.outbound.recentSentMessages(chatId, 10);
            const eligible = recent.filter(item => now - item.at <= RECALL_WINDOW_MS);
            if (eligible.length === 0)
                throw new Error(recent.length === 0 ? 'qq_recall: 没有可撤回的消息记录' : 'qq_recall: 最近的消息已超过 2 分钟撤回时限');
            let targets;
            if (matchProvided) {
                const lower = needle.toLowerCase();
                const matches = eligible.filter(item => item.text.toLowerCase().includes(lower));
                if (matches.length === 0)
                    throw new Error('qq_recall: 没有内容包含「' + needle + '」的可撤回消息');
                if (matches.length > 1) {
                    const list = matches.slice().reverse().map(item => {
                        const fromNewest = eligible.length - eligible.indexOf(item);
                        const preview = item.text.replace(/\s+/g, ' ').slice(0, 40);
                        return '倒数第' + fromNewest + '条「' + preview + '」';
                    });
                    throw new Error('qq_recall: 有 ' + matches.length + ' 条都包含「' + needle + '」，没撤：' + list.join('；') + '；请给更具体的 match');
                }
                targets = matches;
            }
            else {
                targets = eligible.slice(-rawCount).reverse();
            }
            const recalled = [];
            for (const item of targets) {
                try {
                    await deps.connection.callApi('delete_msg', { message_id: item.id });
                    deps.outbound.forgetSentMessage?.(chatId, item.id);
                    recalled.push(item.id);
                }
                catch (error) {
                    if (recalled.length === 0)
                        throw new Error('qq_recall: 撤回失败：' + describeError(error));
                    return { ok: false, recalled, failed: item.id, error: describeError(error) };
                }
            }
            return { ok: true, recalled };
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
    register(define({
        name: 'qq_poke',
        description: '戳一戳某人',
        parameters: {
            user_id: { type: 'string', required: true, description: '对方 QQ 号' },
            group_id: { type: 'string', description: '群号；群聊必填' },
        },
        output: textOutput({ type: 'json' }, (value) => {
            const v = value;
            return v?.ok === false ? '没戳成：' + v.reason : '戳了';
        }),
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const raw = (args ?? {});
            const userId = String(raw.user_id ?? '').trim();
            let groupId = String(raw.group_id ?? '').trim();
            if (!/^\d+$/.test(userId))
                return { ok: false, reason: 'user_id 得是 QQ 号' };
            if (groupId !== '' && !/^\d+$/.test(groupId))
                return { ok: false, reason: 'group_id 得是群号' };
            const sessionId = sessionIdOf(exec);
            if (deps.registry.toolAccessForSession(sessionId).memberTier) {
                const own = sessionId === undefined ? undefined : deps.registry.chatForSession(sessionId);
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
        },
    }));
    register(define({
        name: 'qq_react',
        description: '给消息贴表情回应，或查表情编号表',
        parameters: {
            message_id: { type: 'string', description: '消息 #编号' },
            emoji_id: { type: 'string', description: '表情编号，留空随机' },
            query: { type: 'string', description: '查表：编号、名字或 emoji' },
        },
        output: textOutput({ type: 'json' }, (value) => {
            const v = value;
            if (v?.ok === false)
                return '没贴上：' + v.reason;
            if (v?.faces !== undefined)
                return v.faces.length === 0 ? '没找到匹配的表情' : v.faces.map(face => face.id + ' ' + face.label).join('\n');
            return '贴上了' + (v?.emojiId !== undefined ? '：' + v.emojiId + ' ' + (v.label ?? '') : '');
        }),
        isConcurrencySafe: () => true,
        execute: async (args, exec) => {
            const raw = (args ?? {});
            const token = String(raw.message_id ?? '').trim();
            const rawEmoji = String(raw.emoji_id ?? '').trim();
            if (token === '' && rawEmoji === '') {
                const q = String(raw.query ?? '').trim().toLowerCase();
                const faces = Object.entries(QQ_FACES).map(([id, label]) => ({ id, label: label.replace(/^\[(.*)\]$/, '$1') }))
                    .filter(face => q === '' || face.id === q || face.label.toLowerCase().includes(q));
                return { ok: true, faces };
            }
            if (token === '')
                return { ok: false, reason: 'message_id 得是消息编号' };
            const faceIds = Object.keys(QQ_FACES);
            const emojiId = rawEmoji === '' ? faceIds[Math.floor(Math.random() * faceIds.length)] ?? '' : rawEmoji;
            if (!/^\d+$/.test(emojiId))
                return { ok: false, reason: 'emoji_id 得是表情编号' };
            const sessionId = sessionIdOf(exec);
            const own = sessionId === undefined ? undefined : deps.registry.chatForSession(sessionId);
            const target = own === undefined ? undefined : parseTarget(own);
            if (target === undefined || own === undefined)
                return { ok: false, reason: '当前会话没有绑定 QQ' };
            let messageId = token;
            if (deps.replyMids !== undefined) {
                const resolved = deps.replyMids.resolve(own, token.startsWith('#') ? token : '#' + token);
                if (resolved !== undefined)
                    messageId = resolved;
                else if (token.startsWith('#'))
                    return { ok: false, reason: '找不到这个编号对应的消息' };
            }
            if (!/^-?\d+$/.test(messageId))
                return { ok: false, reason: 'message_id 得是消息编号' };
            try {
                if (target.kind === 'group') {
                    const data = await deps.connection.callApi('get_msg', { message_id: Number(messageId) });
                    const nested = data != null && typeof data.data === 'object' && data.data !== null ? data.data : undefined;
                    const groupId = String(data?.group_id ?? nested?.group_id ?? '');
                    if (groupId !== target.id)
                        return { ok: false, reason: '只能给当前群里的消息贴表情' };
                }
                await deps.connection.callApi('set_msg_emoji_like', { message_id: Number(messageId), emoji_id: emojiId });
                return { ok: true, messageId, emojiId, label: QQ_FACES[emojiId] };
            }
            catch (error) {
                return { ok: false, reason: describeError(error) };
            }
        },
    }));
}
