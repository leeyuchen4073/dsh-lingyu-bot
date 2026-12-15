import type { MessageSegment } from './types.js';
/** 反转义 CQ 实体；顺序固定：先解数字实体，最后解 &amp;，只解一层。 */
export declare function cqUnescape(value: string): string;
/** 拆 CQ 码串。文本段反转义（空文本不产出段）；畸形或大写 `[CQ:...]` 原样留在文本里。 */
export declare function parseCqString(raw: string): MessageSegment[];
