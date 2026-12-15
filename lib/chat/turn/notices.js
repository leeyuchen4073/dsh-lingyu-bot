export function resolveNoticeText(value, defaultText) {
    if (value === undefined || value === true)
        return defaultText;
    if (value === false)
        return null;
    return value === '' ? null : value;
}
export const STEER_ACCEPTED_NOTICE = '✅ 已作为补充指令提交，模型下一步读取。';
export const QUEUE_NOTICE_TEXT = '⏳ 当前任务运行中，新消息已排队，结束后依次处理。';
export const ERROR_NOTICE_PREFIX = '⚠️ 运行出错：';
export const BLOCKED_NOTICE_TEXT = '⚠️ 该消息未生成回复：回合在开始处理前被系统拦截，请稍后重发。';
export function defaultDeferredTimeoutNotice(seconds) {
    return '⏳ 等待模型回复超时（约 ' + seconds + ' 秒），任务仍在后台运行；完成后自动补发，发 /stop 可停止。';
}
