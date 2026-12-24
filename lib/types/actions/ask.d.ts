/** ask_user_question 与问答中转。 */
import type { Context } from '@deepseek-ai/cordis';
import type { AskUserQuestionAnswer, AskUserQuestionItem } from '@deepseek-ai/dsh-user-questions';
import type { ChatId, InteractionStoreLike, NoticeSetting, OutboundBlock, SessionLog, UserRole } from '../chat/index.js';
import type { AskAnswer, RelayQuestionCall } from './cards.js';
export type { AskQuestionInput, AskQuestionOptionInput } from './cards.js';
export declare const ASK_USER_TIMEOUT_SECONDS = 120;
export declare const ASK_USER_TIMEOUT_MS: number;
export declare const ANSWER_ACCEPTED_NOTICE: "💯 已提交回答";
export declare const LATE_ANSWER_WINDOW_MS: number;
export type AskQuestionRequest = AskUserQuestionItem;
export type AskUserAnswer = AskAnswer;
export interface UserQuestionsPort {
    ask?(request: {
        questions: AskQuestionRequest[];
        agent?: unknown;
        signal?: AbortSignal;
    }): Promise<AskUserQuestionAnswer>;
    askTimed(request: {
        questions: AskQuestionRequest[];
        agent?: unknown;
        signal?: AbortSignal;
    }, callId: string, timeoutMs: number): Promise<{
        pending: true;
        callId: string;
    } | AskUserQuestionAnswer>;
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
    canRelay?(chatId: ChatId): boolean;
    log?: SessionLog;
    now?(): number;
}
export interface QuestionRelay {
    readonly enabled: boolean;
    onQuestionCall(chatId: ChatId, call: RelayQuestionCall): void;
    waitForCall(chatId: ChatId, call: RelayQuestionCall, signal?: AbortSignal): Promise<{
        answers: AskUserAnswer[];
    } | {
        pending: true;
        timeout: boolean;
    } | undefined>;
    onUserQuestionsRequest(request: unknown, next: () => Promise<unknown>, service?: UserQuestionsPort): Promise<unknown>;
    interceptQuestionAnswer(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
    notifyTimeout(chatId: ChatId): Promise<void>;
    handOff(chatId: ChatId, callId: string): void;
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
export declare function installQuestionScopeHook(agentCtx: Context, relay: QuestionRelay, service?: UserQuestionsPort, log?: SessionLog): () => void;
