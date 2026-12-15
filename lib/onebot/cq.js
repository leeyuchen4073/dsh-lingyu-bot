/** 反转义 CQ 实体；顺序固定：先解数字实体，最后解 &amp;，只解一层。 */
export function cqUnescape(value) {
    return value
        .replaceAll('&#91;', '[')
        .replaceAll('&#93;', ']')
        .replaceAll('&#44;', ',')
        .replaceAll('&amp;', '&');
}
// 段类型按 OneBot 惯例是小写；缺参数的 `[CQ:face]` 也接受。
const CQ_CODE_RE = /\[CQ:([a-z][a-z0-9_.-]*)(?:,([^\]]*))?\]/g;
/** 拆 CQ 码串。文本段反转义（空文本不产出段）；畸形或大写 `[CQ:...]` 原样留在文本里。 */
export function parseCqString(raw) {
    const segments = [];
    let last = 0;
    for (const match of raw.matchAll(CQ_CODE_RE)) {
        const start = match.index ?? 0;
        if (start > last) {
            segments.push({ type: 'text', data: { text: cqUnescape(raw.slice(last, start)) } });
        }
        const data = {};
        for (const pair of (match[2] ?? '').split(',')) {
            const eq = pair.indexOf('=');
            if (eq > 0)
                data[pair.slice(0, eq)] = cqUnescape(pair.slice(eq + 1));
        }
        segments.push({ type: match[1], data });
        last = start + match[0].length;
    }
    if (last < raw.length) {
        segments.push({ type: 'text', data: { text: cqUnescape(raw.slice(last)) } });
    }
    return segments;
}
