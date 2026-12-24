/** ask_user_question 工具注册与 scope hook。 */
import type { Context } from '@deepseek-ai/cordis';
import type { ChatId, SessionLog } from '../chat/index.js';
import type { QuestionRelay, UserQuestionsPort } from './ask-relay.js';
export interface AskToolDeps {
    chatId: ChatId;
    relay: QuestionRelay;
    userQuestions?: UserQuestionsPort;
    timeoutSeconds?: number;
    log?: SessionLog;
}
export declare function registerAskUserTool(agentCtx: Context, deps: AskToolDeps): (() => void) | undefined;
export declare function installQuestionScopeHook(agentCtx: Context, relay: QuestionRelay, service?: UserQuestionsPort, log?: SessionLog): () => void;
