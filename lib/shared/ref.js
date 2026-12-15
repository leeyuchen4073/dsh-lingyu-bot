export const REF_PREFIXES = { conn: 'QQ-CONN-', msg: 'MF-' };
export const REF_RANDOM_CHARS = 4;
export const FAILURE_REF_MAX = 10;
export const FAILURE_REF_DETAIL_MAX = 160;
export function newFailureRef(kind, options) {
    const now = Math.floor(options?.now ?? Date.now());
    const random = options?.random ?? Math.random;
    let tail = '';
    for (let i = 0; i < REF_RANDOM_CHARS; i++)
        tail += Math.floor(random() * 36).toString(36);
    return REF_PREFIXES[kind] + now.toString(36) + tail;
}
export function isFailureRef(value) {
    return /^(QQ-CONN-|MF-)[A-Za-z0-9]+$/.test(value);
}
export function failureRefSuffix(ref) {
    return ref === undefined || ref === ''
        ? ''
        : '\n（参考号 ' + ref + '，可凭此号在 qq-trace.jsonl 中检索本次故障全过程）';
}
export class FailureRefRegistry {
    capacity;
    items = [];
    constructor(capacity = FAILURE_REF_MAX) {
        this.capacity = capacity;
    }
    mint(kind, options) {
        return newFailureRef(kind, options);
    }
    record(record) {
        this.items.push({ ...record, detail: record.detail.slice(0, FAILURE_REF_DETAIL_MAX) });
        while (this.items.length > this.capacity)
            this.items.shift();
    }
    recent(count = this.capacity) {
        return this.items.slice(-Math.max(0, count));
    }
    snapshot() {
        return [...this.items];
    }
}
