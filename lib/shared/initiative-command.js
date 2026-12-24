const COMMAND_RE = /\[\[(下次叫醒|免叫醒)[:：]\s*(\d+(?:\.\d+)?)\s*(分钟|小时)\]\]/g;
export function takeInitiativeCommands(text) {
    let command;
    const cleaned = text.replace(COMMAND_RE, (_whole, name, value, unit) => {
        const n = Number(value);
        const ms = unit === '小时' ? n * 3_600_000 : n * 60_000;
        if (Number.isFinite(ms) && ms > 0)
            command = { kind: name === '免叫醒' ? 'pause' : 'next', delayMs: ms };
        return '';
    }).trim();
    return command === undefined ? { text: cleaned } : { text: cleaned, command };
}
