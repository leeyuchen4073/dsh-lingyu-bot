export function buildTarget(kind, id) {
    return kind === 'group' ? `group:${id}` : `private:${id}`;
}
export function parseTarget(target) {
    const idx = target.indexOf(':');
    if (idx <= 0)
        return undefined;
    const kind = target.slice(0, idx);
    const id = target.slice(idx + 1);
    if ((kind !== 'private' && kind !== 'group') || id === '')
        return undefined;
    return { kind, id };
}
