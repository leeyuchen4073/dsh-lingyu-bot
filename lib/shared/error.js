export function describeError(error, depth = 0) {
    if (!(error instanceof Error))
        return String(error);
    const message = error.message !== '' ? error.message : error.name;
    const cause = error.cause;
    return message + (cause !== undefined && depth < 5 ? ' (cause: ' + describeError(cause, depth + 1) + ')' : '');
}
