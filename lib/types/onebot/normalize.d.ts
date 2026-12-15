import type { InboundEvent, MessageSnapshot } from './types.js';
/** 单条消息载荷 → MessageSnapshot。兼容 get_msg/历史条目与合并转发节点（type=node + data）两种形状。 */
export declare function normalizeMessageSnapshot(raw: unknown): MessageSnapshot | undefined;
/**
 * get_forward_msg 回包（`{messages:[...]}` 或节点数组）→ 扁平节点快照列表；空节点保留空段，由上层跳过。
 * 内联 node 段（内容数组里再嵌 `{type:'node',data:{...}}`）展开成独立节点并排在宿主之前，
 * 保持逐行展开顺序；嵌套 `forward` 段（id/resId）原样留在 segments 里，由上层递归展开与防环。
 */
export declare function normalizeForwardNodes(raw: unknown): MessageSnapshot[];
/** 原始事件 → 归一化事件；不是可处理事件返回 undefined。`fallbackSelfId` 用于事件没带 self_id 时。 */
export declare function normalizeEvent(raw: unknown, fallbackSelfId?: string): InboundEvent | undefined;
