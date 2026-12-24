/** 设置页与运行时共用的默认回执文案（单一来源）。 */
export declare const CARD_PENDING_NOTICE = "\uD83D\uDD52 \u5361\u7247\u7B49\u5F85\u5904\u7406\uFF0C\u6D88\u606F\u6392\u961F\u4E2D";
export declare const APPROVAL_RECEIPT_TEXTS: {
    readonly allowed: "💘 已放行，这次执行照常进行。";
    readonly rejected: "⛔ 已拒绝，这次不执行。";
    readonly cancelled: "已取消（请求被撤销或超时）。";
};
export declare const DEFAULT_NOTICE_TEXTS: {
    readonly steerAccepted: "💘 已作为补充指令提交。";
    readonly queue: "⏳ 当前任务运行中，新消息已排队，结束后依次处理。";
    readonly newSession: "💘 已开启新会话。";
    readonly answerAccepted: "💯 已提交回答";
    readonly approvalAccepted: "💘 已放行，这次执行照常进行。";
    readonly deferredTimeout: "⏳ 等待模型回复超时（约 X 秒），任务仍在后台运行；完成后自动补发，发 /stop 可停止。";
    readonly rateLimited: "⏳ 消息太频繁，请稍后再试。";
};
