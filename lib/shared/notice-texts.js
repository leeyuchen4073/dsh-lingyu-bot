/** 设置页与运行时共用的默认回执文案（单一来源）。 */
export const CARD_PENDING_NOTICE = '🕒 卡片等待处理，消息排队中';
export const APPROVAL_RECEIPT_TEXTS = {
    allowed: '💘 已放行，这次执行照常进行。',
    rejected: '⛔ 已拒绝，这次不执行。',
    cancelled: '已取消（请求被撤销或超时）。',
};
export const DEFAULT_NOTICE_TEXTS = {
    steerAccepted: '💘 已作为补充指令提交。',
    queue: '⏳ 当前任务运行中，新消息已排队，结束后依次处理。',
    newSession: '💘 已开启新会话。',
    answerAccepted: '💯 已提交回答',
    approvalAccepted: APPROVAL_RECEIPT_TEXTS.allowed,
    deferredTimeout: '⏳ 等待模型回复超时（约 X 秒），任务仍在后台运行；完成后自动补发，发 /stop 可停止。',
    rateLimited: '⏳ 消息太频繁，请稍后再试。',
};
