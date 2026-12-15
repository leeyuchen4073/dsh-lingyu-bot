import { parseCqString } from './cq.js';
import { buildTarget } from './types.js';
const isDict = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value) => (typeof value === 'string' ? value : '');
const optionalText = (value) => {
    const text = str(value);
    return text === '' ? undefined : text;
};
const firstText = (...values) => {
    for (const value of values) {
        const text = str(value);
        if (text !== '')
            return text;
    }
    return '';
};
const idOf = (value) => {
    if (typeof value === 'string')
        return value;
    if (typeof value === 'number' && Number.isFinite(value))
        return String(value);
    return '';
};
const firstId = (...values) => {
    for (const value of values) {
        const id = idOf(value);
        if (id !== '')
            return id;
    }
    return '';
};
// operator_id 在部分实现里给 0 表示无操作者，按缺失处理。
const operatorOf = (value) => {
    const id = idOf(value);
    return id === '' || id === '0' ? undefined : id;
};
/** OneBot 时间是 Unix 秒；缺失 / 非法 / 非正数归 0。 */
const unixTime = (value) => {
    const seconds = Number(value);
    return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
};
function normalizeSegmentData(raw) {
    if (!isDict(raw))
        return {};
    const data = {};
    for (const [key, value] of Object.entries(raw)) {
        if (value === undefined || value === null)
            continue;
        if (typeof value === 'string') {
            data[key] = value;
        }
        else if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
            data[key] = String(value);
        }
        else {
            // 段里偶尔带对象/数组（合并转发内联节点）：序列化保留，不静默丢。
            try {
                const encoded = JSON.stringify(value);
                data[key] = encoded === undefined ? String(value) : encoded;
            }
            catch {
                data[key] = String(value);
            }
        }
    }
    return data;
}
function normalizeSegments(raw) {
    if (!Array.isArray(raw))
        return [];
    const segments = [];
    for (const item of raw) {
        if (!isDict(item))
            continue;
        const type = str(item.type).trim().toLowerCase();
        if (type === '')
            continue;
        segments.push({ type, data: normalizeSegmentData(item.data) });
    }
    return segments;
}
/**
 * 消息内容 → 段数组：数组优先，缺省回退 CQ 串；字符串回退 raw_message 优先于 message，
 * content 用于转发节点。
 */
function contentSegments(message, rawMessage, content) {
    for (const candidate of [message, content]) {
        if (!Array.isArray(candidate))
            continue;
        const segments = normalizeSegments(candidate);
        if (segments.length > 0)
            return segments;
    }
    for (const candidate of [rawMessage, message, content]) {
        if (typeof candidate === 'string' && candidate !== '')
            return parseCqString(candidate);
    }
    return [];
}
/** 单条消息载荷 → MessageSnapshot。兼容 get_msg/历史条目与合并转发节点（type=node + data）两种形状。 */
export function normalizeMessageSnapshot(raw) {
    if (!isDict(raw))
        return undefined;
    const data = isDict(raw.data) ? raw.data : undefined;
    const sender = isDict(raw.sender) ? raw.sender : data !== undefined && isDict(data.sender) ? data.sender : undefined;
    const message = data !== undefined && data.message !== undefined ? data.message : raw.message;
    const content = data !== undefined && data.content !== undefined ? data.content : raw.content;
    return {
        messageId: firstId(raw.message_id, data?.message_id),
        time: unixTime(raw.time ?? data?.time),
        userId: firstId(raw.user_id, data?.user_id, sender?.user_id, raw.sender_id, data?.sender_id),
        nickname: firstText(sender?.card, data?.nickname, sender?.nickname, raw.nickname),
        segments: contentSegments(message, raw.raw_message, content),
    };
}
/**
 * get_forward_msg 回包（`{messages:[...]}` 或节点数组）→ 扁平节点快照列表；空节点保留空段，由上层跳过。
 * 内联 node 段（内容数组里再嵌 `{type:'node',data:{...}}`）展开成独立节点并排在宿主之前，
 * 保持逐行展开顺序；嵌套 `forward` 段（id/resId）原样留在 segments 里，由上层递归展开与防环。
 */
export function normalizeForwardNodes(raw) {
    const list = Array.isArray(raw) ? raw : isDict(raw) && Array.isArray(raw.messages) ? raw.messages : [];
    const nodes = [];
    for (const item of list)
        collectForwardNode(item, nodes);
    return nodes;
}
function collectForwardNode(rawItem, out) {
    if (!isDict(rawItem))
        return;
    const data = isDict(rawItem.data) ? rawItem.data : undefined;
    const message = data !== undefined && data.message !== undefined ? data.message : rawItem.message;
    const content = data !== undefined && data.content !== undefined ? data.content : rawItem.content;
    const rawSegments = [
        ...(Array.isArray(message) ? message : []),
        ...(Array.isArray(content) ? content : []),
    ];
    let hasInlineNode = false;
    for (const segment of rawSegments) {
        if (isDict(segment) && str(segment.type).trim().toLowerCase() === 'node') {
            hasInlineNode = true;
            collectForwardNode(segment, out);
        }
    }
    const snapshot = normalizeMessageSnapshot(rawItem);
    if (snapshot === undefined)
        return;
    if (hasInlineNode)
        snapshot.segments = snapshot.segments.filter(segment => segment.type !== 'node');
    out.push(snapshot);
}
/** 原始事件 → 归一化事件；不是可处理事件返回 undefined。`fallbackSelfId` 用于事件没带 self_id 时。 */
export function normalizeEvent(raw, fallbackSelfId = '') {
    if (!isDict(raw))
        return undefined;
    const postType = str(raw.post_type);
    if (postType !== 'message' && postType !== 'notice')
        return undefined;
    const selfId = firstId(raw.self_id, fallbackSelfId);
    return postType === 'message' ? normalizeMessageEvent(raw, selfId) : normalizeNoticeEvent(raw, selfId);
}
function normalizeMessageEvent(raw, selfId) {
    const messageType = str(raw.message_type);
    if (messageType !== 'private' && messageType !== 'group')
        return undefined;
    const userId = idOf(raw.user_id);
    if (userId === '')
        return undefined;
    let target;
    if (messageType === 'group') {
        const groupId = idOf(raw.group_id);
        if (groupId === '')
            return undefined;
        target = buildTarget('group', groupId);
    }
    else {
        target = buildTarget('private', userId);
    }
    const sender = isDict(raw.sender) ? raw.sender : undefined;
    return {
        type: 'message',
        target,
        userId,
        selfId,
        messageId: idOf(raw.message_id),
        time: unixTime(raw.time),
        nickname: firstText(sender?.card, sender?.nickname),
        segments: contentSegments(raw.message, raw.raw_message),
    };
}
function normalizeNoticeEvent(raw, selfId) {
    const noticeType = str(raw.notice_type);
    const subType = str(raw.sub_type);
    const userId = idOf(raw.user_id);
    const groupId = idOf(raw.group_id);
    const time = unixTime(raw.time);
    const sender = isDict(raw.sender) ? raw.sender : undefined;
    const groupTarget = () => (groupId === '' ? undefined : buildTarget('group', groupId));
    const base = {
        type: 'notice',
        userId,
        selfId,
        time,
        nickname: optionalText(firstText(raw.user_nickname, sender?.card, sender?.nickname)),
    };
    // 戳一戳有两种线上形状：notice_type=poke 与 notify/sub_type=poke。
    if (noticeType === 'poke' || (noticeType === 'notify' && subType === 'poke')) {
        if (userId === '')
            return undefined;
        return {
            ...base,
            kind: 'poke',
            target: groupId !== '' ? buildTarget('group', groupId) : buildTarget('private', userId),
            targetId: optionalText(idOf(raw.target_id)),
            targetNickname: optionalText(str(raw.target_nickname)),
        };
    }
    if (noticeType === 'group_recall' || noticeType === 'friend_recall') {
        if (noticeType === 'friend_recall') {
            if (userId === '')
                return undefined;
            return {
                ...base,
                kind: 'recall',
                target: buildTarget('private', userId),
                messageId: optionalText(idOf(raw.message_id)),
            };
        }
        const target = groupTarget();
        if (target === undefined)
            return undefined;
        return {
            ...base,
            kind: 'recall',
            target,
            operatorId: operatorOf(raw.operator_id),
            messageId: optionalText(idOf(raw.message_id)),
        };
    }
    if (noticeType === 'group_increase' || noticeType === 'group_decrease') {
        const target = groupTarget();
        if (target === undefined)
            return undefined;
        return {
            ...base,
            kind: noticeType === 'group_increase' ? 'member_join' : 'member_leave',
            target,
            operatorId: operatorOf(raw.operator_id),
            subType: optionalText(subType),
        };
    }
    if (noticeType === 'group_admin') {
        const target = groupTarget();
        if (target === undefined)
            return undefined;
        return {
            ...base,
            kind: 'group_admin',
            target,
            operatorId: operatorOf(raw.operator_id),
            subType: optionalText(subType),
        };
    }
    if (noticeType === 'group_ban') {
        const target = groupTarget();
        if (target === undefined)
            return undefined;
        const seconds = Number(raw.duration);
        return {
            ...base,
            kind: 'group_ban',
            target,
            operatorId: operatorOf(raw.operator_id),
            subType: optionalText(subType),
            duration: Number.isFinite(seconds) && seconds > 0 ? seconds : undefined,
        };
    }
    if (noticeType === 'group_card') {
        const target = groupTarget();
        if (target === undefined)
            return undefined;
        return {
            ...base,
            kind: 'group_card',
            target,
            cardNew: optionalText(str(raw.card_new)),
            cardOld: optionalText(str(raw.card_old)),
        };
    }
    if (noticeType === 'group_upload') {
        const target = groupTarget();
        if (target === undefined)
            return undefined;
        const file = isDict(raw.file) ? raw.file : undefined;
        return {
            ...base,
            kind: 'group_upload',
            target,
            fileName: optionalText(firstText(file?.name, file?.file)),
        };
    }
    if (noticeType === 'friend_add') {
        if (userId === '')
            return undefined;
        return {
            ...base,
            kind: 'friend_add',
            target: buildTarget('private', userId),
        };
    }
    return undefined;
}
