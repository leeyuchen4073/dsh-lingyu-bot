/** 诊断文件事件编解码。 */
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
/** 一行诊断 JSON → 归一化事件：裸事件或 `{event}` 包装。 */
export function toInboundEvent(input) {
    if (!isRecord(input))
        return undefined;
    const payload = isRecord(input['event']) ? input['event'] : input;
    return isInboundEvent(payload) ? payload : undefined;
}
/** trace / replay 用的消息类型：private / group / notice。 */
export function messageTypeOf(event) {
    if (event.type === 'notice')
        return 'notice';
    return parseTarget(event.target)?.kind ?? 'private';
}
