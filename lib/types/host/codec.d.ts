import type { InboundEvent } from '../onebot/types.js';
export declare function isInboundEvent(value: unknown): value is InboundEvent;
/** 一行诊断 JSON → 归一化事件：裸 raw 帧 / 裸归一化事件 / `{frame}` / `{event}` 包装都认。 */
export declare function toInboundEvent(input: unknown): InboundEvent | undefined;
/** trace / replay 用的消息类型：private / group / notice。 */
export declare function messageTypeOf(event: InboundEvent): 'private' | 'group' | 'notice';
