import { DEFAULT_NOTICE_TEXTS } from '../../shared/notice-texts.js';
export function resolveNoticeText(value, defaultText) {
    if (value === false || value === '')
        return null;
    return value === undefined || value === true ? defaultText : value;
}
export const STEER_ACCEPTED_NOTICE = DEFAULT_NOTICE_TEXTS.steerAccepted;
export const QUEUE_NOTICE_TEXT = DEFAULT_NOTICE_TEXTS.queue;
export const ERROR_NOTICE_PREFIX = '⚠️ 运行出错：';
export const BLOCKED_NOTICE_TEXT = '⚠️ 该消息未生成回复：回合在开始处理前被系统拦截，请稍后重发。';
export function defaultDeferredTimeoutNotice(seconds) {
    return DEFAULT_NOTICE_TEXTS.deferredTimeout.replace('X', String(seconds));
}
