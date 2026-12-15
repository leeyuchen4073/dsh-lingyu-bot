/**
 * QQ 纯文本卡片：问题卡 / 计划书渲染、tool-call 解析、回答解析（编号/字母/跳过/答:）。
 * 纯函数；发出与登记由 ask/approval 的 relay 负责。
 */
import type { ChatId, SessionLog } from '../chat/index.js';
export declare const QUESTION_TIMEOUT_SECONDS = 300;
export declare const QUESTION_TIMEOUT_MAX_SECONDS = 2147483;
export interface RelayQuestion {
    id: string;
    question: string;
    header: string;
    options: string[];
    multiSelect: boolean;
}
export interface RelayQuestionCall {
    callId: string;
    questions: RelayQuestion[];
    /** 工具调用参数里的 timeout（秒）换算；缺省按 300s。 */
    timeoutMs?: number;
}
export declare function normalizeTimeoutSeconds(raw: unknown): number | undefined;
/** 解析 ask_user_question 的 tool-call 参数；id 缺失按 q1/q2… 兜底，缺 callId 时调用方不得登记状态。 */
export declare function parseQuestionCall(rawArguments: string | undefined, callId: string | undefined): RelayQuestionCall | undefined;
/** 多题只支持 答:/跳过；单题无选项也只支持 答:/跳过（纯编号在两种情况下都有歧义）。 */
export declare function renderQuestionCard(call: RelayQuestionCall): string;
export interface AskAnswer {
    id: string;
    selected: string[];
    custom?: string;
}
/** QQ 回复 → 整批答案；不像回答返回 undefined（交给普通消息/模型）。 */
export declare function parseQuestionAnswer(text: string, questions: readonly RelayQuestion[]): AskAnswer[] | undefined;
export declare function renderPlanCard(rawArguments: string | undefined): string | undefined;
export interface CardRelayContext {
    sendText(chatId: ChatId, text: string): Promise<unknown>;
    log: SessionLog;
    questionRelayEnabled?: boolean;
    /** 登记并推送问题卡（由 ask relay 负责 create/wait/发送）；callId 缺失时 relay 只发卡不登记。 */
    onQuestionCall?(chatId: ChatId, call: RelayQuestionCall): void;
}
/** 助手消息里的宿主工具卡：计划书直接转 QQ；ask_user_question 交给 relay 登记、推卡。 */
export declare function relayHostCards(ctx: CardRelayContext, chatId: ChatId, content: readonly unknown[]): void;
