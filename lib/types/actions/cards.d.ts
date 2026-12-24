import type { AskUserQuestionAnswerItem } from '@deepseek-ai/dsh-user-questions';
import type { ChatId, SessionLog } from '../chat/index.js';
export declare const QUESTION_TIMEOUT_SECONDS = 120;
export declare const QUESTION_TIMEOUT_MAX_SECONDS = 2147483;
export declare const CARD_TIMEOUT_NOTICE = "\u23F3 \u5DF2\u8D85\u65F6\uFF0C\u8BF7\u5728 Web \u7AEF\u5904\u7406";
export interface RelayQuestion {
    id: string;
    question: string;
    header: string;
    options: string[];
    multiSelect: boolean;
    /** 宿主给的补充内容（如计划书全文）。 */
    detail?: string;
    /** 计划审阅里表示同意的选项标签。 */
    approve?: string;
}
export interface RelayQuestionCall {
    callId: string;
    questions: RelayQuestion[];
    timeoutMs?: number;
}
export interface AskQuestionOptionInput {
    label: string;
    description?: string;
}
export interface AskQuestionInput {
    id: string;
    question: string;
    header?: string;
    options?: AskQuestionOptionInput[];
    multi_select?: boolean;
}
/** 工具参数和 tool-call 预登记共用同一套题目校验；非法时抛说明。 */
export declare function parseAskQuestions(raw: unknown): AskQuestionInput[];
export declare function normalizeTimeoutSeconds(raw: unknown): number | undefined;
export declare function parseQuestionCall(rawArguments: string | undefined, callId: string | undefined): RelayQuestionCall | undefined;
export declare function renderQuestionCard(call: RelayQuestionCall): string;
export type AskAnswer = AskUserQuestionAnswerItem;
export declare function parseQuestionAnswer(text: string, questions: readonly RelayQuestion[]): AskAnswer[] | undefined;
export interface CardRelayContext {
    log: SessionLog;
    questionRelayEnabled?: boolean;
    onQuestionCall?(chatId: ChatId, call: RelayQuestionCall): void;
}
export declare function relayHostCards(ctx: CardRelayContext, chatId: ChatId, content: readonly unknown[]): void;
