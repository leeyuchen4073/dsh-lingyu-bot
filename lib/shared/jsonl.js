export function parseJsonLines(text) {
    const out = [];
    for (const line of text.split('\n')) {
        const trimmed = line.trim();
        if (trimmed === '')
            continue;
        try {
            out.push(JSON.parse(trimmed));
        }
        catch { /* 坏行跳过 */ }
    }
    return out;
}
