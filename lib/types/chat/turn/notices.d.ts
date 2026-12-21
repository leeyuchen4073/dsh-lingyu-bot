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
export declare const STEER_ACCEPTED_NOTICE: "✅ 已作为补充指令提交，模型下一步读取。";
export declare const QUEUE_NOTICE_TEXT: "⏳ 当前任务运行中，新消息已排队，结束后依次处理。";
export declare const ERROR_NOTICE_PREFIX = "\u26A0\uFE0F \u8FD0\u884C\u51FA\u9519\uFF1A";
export declare const BLOCKED_NOTICE_TEXT = "\u26A0\uFE0F \u8BE5\u6D88\u606F\u672A\u751F\u6210\u56DE\u590D\uFF1A\u56DE\u5408\u5728\u5F00\u59CB\u5904\u7406\u524D\u88AB\u7CFB\u7EDF\u62E6\u622A\uFF0C\u8BF7\u7A0D\u540E\u91CD\u53D1\u3002";
export declare function defaultDeferredTimeoutNotice(seconds: number): string;
