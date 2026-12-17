/**
 * ask_user_question（QQ scope）：工具等待、问题卡登记/推送、回答解析、宿主 waterfall（user-questions/request）与迟到答复。
 * 等待状态只放 TurnRunner.interactions（kind=question：create→wait→resolve/cancel）；卡片渲染/解析在 cards.ts。
 * 卡片转发关闭时工具回落到宿主 askTimed（Web 面板）；无 QQ 会话绑定的 agent 不会收到 QQ 卡。
 */
import type { Context } from '@deepseek-ai/cordis';
import type { ChatId, InteractionStoreLike, NoticeSetting, OutboundBlock, SessionLog, UserRole } from '../chat/index.js';
import type { AskAnswer, RelayQuestionCall } from './cards.js';
export declare const ASK_USER_TIMEOUT_SECONDS = 300;
export declare const ASK_USER_TIMEOUT_MS: number;
export declare const ANSWER_ACCEPTED_NOTICE = "\u2714 \u5DF2\u63D0\u4EA4\u56DE\u7B54";
export declare const LATE_ANSWER_WINDOW_MS: number;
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
export interface AskQuestionRequest {
    id: string;
    question: string;
    header?: string;
    options?: AskQuestionOptionInput[];
    multiSelect?: boolean;
}
export type AskUserAnswer = AskAnswer;
/** 宿主 user-questions 服务最小面（可选服务：缺失时 QQ 卡仍可独立工作）。 */
export interface UserQuestionsPort {
    askTimed(request: {
        questions: AskQuestionRequest[];
        agent?: unknown;
        signal?: AbortSignal;
    }, callId: string, timeoutMs: number): Promise<{
        pending: true;
        callId: string;
    } | {
        answers: AskUserAnswer[];
    }>;
    answer(agent: unknown, callId: string, payload: {
        answers: AskUserAnswer[];
    }): Promise<boolean>;
}
export interface AttachWaitPort {
    attachWait(agent: unknown, callId: string, signal: AbortSignal): AsyncIterableIterator<{
        remainingMs?: number;
    }>;
}
export declare function resolveUserQuestions(ctx: unknown): UserQuestionsPort | undefined;
export interface QuestionRelayDeps {
    interactions: InteractionStoreLike;
    outbound: Pick<OutboundBlock, 'sendText'>;
    locateChat(agent: unknown): ChatId | undefined;
    userQuestions?: UserQuestionsPort;
    dispatchLateAnswer?(chatId: ChatId, text: string): Promise<unknown> | unknown;
    answerAccepted?: NoticeSetting;
    enabled?: boolean;
    /** 仅这些 chat 才在 QQ 发卡/等答复（缺省全部允许）；其它 chat 回落宿主 Web/待定。 */
    canRelay?(chatId: ChatId): boolean;
    log?: SessionLog;
    now?(): number;
}
export interface QuestionRelay {
    readonly enabled: boolean;
    /** 助手消息里的 ask_user_question tool-call：登记互动并推卡（同 callId 已登记则只等不重发）。 */
    onQuestionCall(chatId: ChatId, call: RelayQuestionCall): void;
    /** 工具侧等待：找不到已登记记录时自己登记并推卡；卡片发送失败返回 undefined（调用方降级到宿主 askTimed）。 */
    waitForCall(chatId: ChatId, call: RelayQuestionCall, signal?: AbortSignal): Promise<{
        answers: AskUserAnswer[];
    } | {
        pending: true;
    } | undefined>;
    /** 宿主 user-questions/request waterfall：前台等 QQ 答复；给不出来就让给 next（宿主转 pending），迟到答复走 answer()。 */
    onUserQuestionsRequest(request: unknown, next: () => Promise<unknown>, service?: UserQuestionsPort): Promise<unknown>;
    /** 入站 plain 消息：匹配问题就 resolve/cancel 或回传宿主；不像回答返回 false 让它走普通消息。 */
    interceptQuestionAnswer(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
    forgetChat(chatId: ChatId): void;
}
export declare function createQuestionRelay(deps: QuestionRelayDeps): QuestionRelay;
export interface AskToolDeps {
    chatId: ChatId;
    relay: QuestionRelay;
    userQuestions?: UserQuestionsPort;
    timeoutSeconds?: number;
    log?: SessionLog;
}
export declare function registerAskUserTool(agentCtx: Context, deps: AskToolDeps): (() => void) | undefined;
export declare function installQuestionScopeHook(agentCtx: Context, relay: QuestionRelay, service?: UserQuestionsPort): () => void;
