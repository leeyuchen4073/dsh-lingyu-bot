export const PLAIN_INDENT = '\u3000\u3000';
const CLOCK_SRC = '\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}';
const SHORT_ID_SRC = '#[^\\s\\]]{1,40}';
const PLAIN_PRIVATE_RE = new RegExp('^(?:\\[(?:' + SHORT_ID_SRC + ')\\] )?' + CLOCK_SRC + ' [^\\n：]{1,40}(?::\\d{1,20})?(?:（语音）)? 私聊你：$');
const PLAIN_GROUP_RE = new RegExp('^(?:\\[(?:' + SHORT_ID_SRC + ')\\] )?' + CLOCK_SRC + ' \\((?:管理员|成员|受限用户)\\) [^\\n]{1,40}:\\d{1,20} (?:群聊@你|群聊)：$');
export function isPlainHeader(line) { return PLAIN_PRIVATE_RE.test(line) || PLAIN_GROUP_RE.test(line); }
export function parsePlainEnvelope(text) {
    const lines = String(text ?? '').split('\n');
    const header = lines[0];
    if (lines.length < 2 || header === undefined || !isPlainHeader(header))
        return null;
    const rest = lines.slice(1);
    if (!rest.every(line => line === '' || line.startsWith(PLAIN_INDENT)))
        return null;
    return { header, body: rest.map(line => (line.startsWith(PLAIN_INDENT) ? line.slice(PLAIN_INDENT.length) : line)).join('\n') };
}
