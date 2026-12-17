import type { InboundEvent, MessageSnapshot } from './types.js';
/** 单条消息载荷 → MessageSnapshot。兼容 get_msg/历史条目与合并转发节点（type=node + data）两种形状。 */
export declare function normalizeMessageSnapshot(raw: unknown): MessageSnapshot | undefined;
/** 合并转发回包 → 扁平节点快照；内联 node 展开排在宿主之前。 */
export declare function normalizeForwardNodes(raw: unknown): MessageSnapshot[];
/** 原始事件 → 归一化事件；不是可处理事件返回 undefined。`fallbackSelfId` 用于事件没带 self_id 时。 */
export declare function normalizeEvent(raw: unknown, fallbackSelfId?: string): InboundEvent | undefined;
