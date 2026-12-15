/** 回合层通知文案（config.notices + 默认文案；false/空串 = 不发，true/缺省 = 默认，非空 string = 自定义）。 */
export type NoticeSetting = boolean | string;
export interface NoticeTexts {
    steerAccepted?: NoticeSetting;
    queue?: NoticeSetting;
    answerAccepted?: NoticeSetting;
    approvalAccepted?: NoticeSetting;
    deferredTimeout?: NoticeSetting;
    newSession?: NoticeSetting;
    rateLimited?: NoticeSetting;
}
export declare function resolveNoticeText(value: NoticeSetting | undefined, defaultText: string): string | null;
export declare const STEER_ACCEPTED_NOTICE = "\u2705 \u5DF2\u4F5C\u4E3A\u8865\u5145\u6307\u4EE4\u63D0\u4EA4\uFF0C\u6A21\u578B\u4E0B\u4E00\u6B65\u8BFB\u53D6\u3002";
export declare const QUEUE_NOTICE_TEXT = "\u23F3 \u5F53\u524D\u4EFB\u52A1\u8FD0\u884C\u4E2D\uFF0C\u65B0\u6D88\u606F\u5DF2\u6392\u961F\uFF0C\u7ED3\u675F\u540E\u4F9D\u6B21\u5904\u7406\u3002";
export declare const ERROR_NOTICE_PREFIX = "\u26A0\uFE0F \u8FD0\u884C\u51FA\u9519\uFF1A";
export declare const BLOCKED_NOTICE_TEXT = "\u26A0\uFE0F \u8BE5\u6D88\u606F\u672A\u751F\u6210\u56DE\u590D\uFF1A\u56DE\u5408\u5728\u5F00\u59CB\u5904\u7406\u524D\u88AB\u7CFB\u7EDF\u62E6\u622A\uFF0C\u8BF7\u7A0D\u540E\u91CD\u53D1\u3002";
export declare function defaultDeferredTimeoutNotice(seconds: number): string;
