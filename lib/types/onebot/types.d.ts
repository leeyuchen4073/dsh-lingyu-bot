export type OneBotMode = 'reverse' | 'forward';
export type ChatKind = 'private' | 'group';
/** 会话地址：私聊 `private:<qq>`，群聊 `group:<群号>`。 */
export type ChatTarget = `private:${string}` | `group:${string}`;
export declare function buildTarget(kind: ChatKind, id: string): ChatTarget;
export declare function parseTarget(target: string): {
    kind: ChatKind;
    id: string;
} | undefined;
/** 一等支持的段类型；实现方新增的类型按原样透传。 */
export type SegmentType = 'text' | 'face' | 'image' | 'record' | 'video' | 'file' | 'at' | 'reply' | 'forward' | 'json' | 'xml' | 'mface' | 'poke' | 'contact' | 'location' | 'share' | 'music' | 'node' | (string & {});
/** data 值统一为字符串：标量转字符串，对象/数组转 JSON（仅合并转发内联节点会遇到）。 */
export interface MessageSegment {
    type: SegmentType;
    data: Record<string, string>;
}
/** 归一化消息事件；缺 user_id / message_type 或缺 group_id 的群消息已在协议层丢弃。 */
export interface MessageEvent {
    type: 'message';
    target: ChatTarget;
    userId: string;
    /** 事件未带 self_id 时回退连接已知值。 */
    selfId: string;
    /** 事件未带时为空串。 */
    messageId: string;
    /** Unix 秒；缺失或非法为 0。 */
    time: number;
    /** 群名片优先、其次昵称；可能为空串，未清洗。 */
    nickname: string;
    /** 段数组优先，缺省回退 raw_message / message 的 CQ 解析；无内容为 []。 */
    segments: MessageSegment[];
}
/** 语义化通知种类；未列出的 OneBot 通知/请求在协议层忽略。 */
export type NoticeKind = 'poke' | 'recall' | 'member_join' | 'member_leave' | 'group_admin' | 'group_ban' | 'group_card' | 'friend_add' | 'group_upload';
/** 归一化通知事件；可选字段只在事件带了对应信息时出现。 */
export interface NoticeEvent {
    type: 'notice';
    kind: NoticeKind;
    /** 群事件为 group:<群号>；戳一戳/撤回/好友相关为 private:<对方 QQ>。 */
    target: ChatTarget;
    /** 含义随 kind：poke=发起者；recall=被撤回消息作者；进出群/禁言/名片=被操作成员；friend_add=对方。 */
    userId: string;
    selfId: string;
    time: number;
    nickname?: string;
    /** 戳一戳目标 QQ；未带时视为戳机器人（部分实现会省略）。 */
    targetId?: string;
    targetNickname?: string;
    /** 操作者：0/缺失归一为缺省。 */
    operatorId?: string;
    messageId?: string;
    /** OneBot sub_type：approve/invite/leave/kick/kick_me/set/unset/ban/lift_ban。 */
    subType?: string;
    /** 禁言时长（秒）。 */
    duration?: number;
    cardNew?: string;
    cardOld?: string;
    fileName?: string;
}
/** 只走 onStatus，不进 onEvent。 */
export interface StatusEvent {
    type: 'status';
    connected: boolean;
    selfId: string;
    mode: OneBotMode;
}
export type InboundEvent = MessageEvent | NoticeEvent;
export type NormalizedEvent = InboundEvent | StatusEvent;
/** get_msg 回包、历史消息条目、合并转发节点共用；缺失的 messageId/nickname 为空串、time 为 0。 */
export interface MessageSnapshot {
    messageId: string;
    time: number;
    userId: string;
    nickname: string;
    segments: MessageSegment[];
}
/**
 * 合并转发节点入参：`{ id }` 转发已有消息；`{ name, content }` 自写文本节点
 * （协议层按 QQ 限制截断：name ≤24、content ≤500）。
 */
export type ForwardNode = {
    id: string;
} | {
    name: string;
    content: string;
};
export type ForwardWireNode = {
    type: 'node';
    data: {
        id: string;
    };
} | {
    type: 'node';
    data: {
        uin: string;
        name: string;
        content: MessageSegment[];
    };
};
export interface SendMessageParams {
    group_id?: number;
    user_id?: number;
    message: MessageSegment[];
}
export interface SendForwardParams {
    group_id?: number;
    user_id?: number;
    messages: ForwardWireNode[];
}
/** 常用动作名；扩展动作按字符串透传（callApi 不限制）。 */
export type ActionName = 'send_msg' | 'send_private_msg' | 'send_group_msg' | 'send_forward_msg' | 'send_private_forward_msg' | 'get_msg' | 'delete_msg' | 'get_image' | 'get_record' | 'get_file' | 'get_forward_msg' | 'get_group_msg_history' | 'get_friend_msg_history' | 'get_group_member_list' | 'get_group_member_info' | 'get_stranger_info' | 'get_group_file_url' | 'get_private_file_url' | 'get_status' | 'get_login_info' | 'send_poke' | 'set_msg_emoji_like' | 'set_input_status' | 'ocr_image' | (string & {});
