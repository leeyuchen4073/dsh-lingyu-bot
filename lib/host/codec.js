/**
 * 诊断文件事件编解码：qq-inject.jsonl / qq-inbox.jsonl 同时接受归一化事件与旧 OneBot 原始帧
 * （旧文件经 onebot 的公开 normalizeEvent 转成归一化事件；raw 不进入业务层）。
 */
import { normalizeEvent } from '../onebot/normalize.js';
import { parseTarget } from '../onebot/types.js';
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
export function isInboundEvent(value) {
    if (!isRecord(value) || typeof value.target !== 'string')
        return false;
    if (value.type === 'message')
        return Array.isArray(value.segments);
    if (value.type === 'notice')
        return typeof value.kind === 'string';
    return false;
}
/** 一行诊断 JSON → 归一化事件：裸 raw 帧 / 裸归一化事件 / `{frame}` / `{event}` 包装都认。 */
export function toInboundEvent(input) {
    if (!isRecord(input))
        return undefined;
    const payload = isRecord(input['event']) ? input['event'] : isRecord(input['frame']) ? input['frame'] : input;
    if (isInboundEvent(payload))
        return payload;
    if (typeof payload['post_type'] !== 'string')
        return undefined;
    return normalizeEvent(payload, typeof payload['self_id'] === 'string' || typeof payload['self_id'] === 'number' ? String(payload['self_id']) : '');
}
/** trace / replay 用的消息类型：private / group / notice。 */
export function messageTypeOf(event) {
    if (event.type === 'notice')
        return 'notice';
    return parseTarget(event.target)?.kind ?? 'private';
}
