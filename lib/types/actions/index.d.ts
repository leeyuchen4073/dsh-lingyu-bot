/**
 * actions 装配出口（bridge 只调 createActions）：
 * commandCatalog/onCommand、interceptQuestionAnswer/interceptApprovalAnswer 接 InboundPipeline；relayCards 接 TurnRunner；
 * installAgentScope(agentCtx, chatId) 放进 bridge.installChannelScope（14 个 qq_* + ask_user_question + 问答/审批 waterfall）；
 * forgetChat 接 registry.onChatRemoved；napcatWarnings 是启动期 NapCat 配置告警。actions 不 import host。
 */
import type { Context } from '@deepseek-ai/cordis';
import type { MessageEvent } from '../onebot/types.js';
import type { ChannelScopeCleanup, ChatId, ChatRegistry, ChatTails, CommandCatalogLike, InboundCommand, OutboundBlock, SessionLog, TurnBlock, UserRole } from '../chat/index.js';
import type { UserQuestionsPort } from './ask.js';
import type { HostPorts } from './commands.js';
import type { ActionMedia, ActionsConfig, OneBotApi } from './ports.js';
import type { ChatHistory } from '../chat/index.js';
export type { ActionConfigKeys, ActionMedia, ActionsConfig, OneBotApi } from './ports.js';
export { COMMANDS, COMMAND_NAMES, helpText, createCommandRouter, sessionPreviewFromEvents, shortSessionId, truncatePreview, isRealUserMessageSource, SILENT_DEFAULT_MINUTES, SILENT_MAX_MINUTES, SESSION_PREVIEW_MAX_CHARS } from './commands.js';
export type { CommandContext, CommandDefinition, CommandDeps, CommandRouter, CommandSender, HostPorts, PluginInfo, SessionPreviewEvent, SessionPreviewHandle, WorkspaceView } from './commands.js';
export { registerTools, MEMBER_ALLOWED_TOOLS, MEMBER_ALLOWED_NAPCAT_ACTIONS } from './tools.js';
export type { ToolDeps } from './tools.js';
export { ASK_USER_TIMEOUT_SECONDS, ASK_USER_TIMEOUT_MS, ANSWER_ACCEPTED_NOTICE, LATE_ANSWER_WINDOW_MS, createQuestionRelay, installQuestionScopeHook, registerAskUserTool, resolveUserQuestions } from './ask.js';
export type { AskQuestionInput, AskQuestionOptionInput, AskQuestionRequest, AskUserAnswer, AttachWaitPort, QuestionRelay, QuestionRelayDeps, UserQuestionsPort } from './ask.js';
export { APPROVAL_ALLOWED_ONCE, APPROVAL_CANCELLED, APPROVAL_REJECTED, APPROVAL_WAIT_MS, approvalReceipt, createApprovalRelay, installApprovalScopeHook, parseApprovalAnswer, renderApprovalCard } from './approval.js';
export type { ApprovalOutcome, ApprovalRelay, ApprovalRelayDeps, ApprovalRequestLike } from './approval.js';
export { normalizeTimeoutSeconds, parseQuestionAnswer, parseQuestionCall, QUESTION_TIMEOUT_MAX_SECONDS, QUESTION_TIMEOUT_SECONDS, relayHostCards, renderPlanCard, renderQuestionCard } from './cards.js';
export type { AskAnswer, CardRelayContext, RelayQuestion, RelayQuestionCall } from './cards.js';
export { DEFAULT_NAPCAT_API_ALLOW, NAPCAT_API_DENY, NAPCAT_API_LIST_ACTION, checkNapcatAction, checkNapcatParamPaths, collectLocalPathCandidates, isDeniedAction, looksLikeLocalPath, napcatActionDescription, napcatApiListing, napcatConfigWarnings, napcatToolDescription, normalizeActionName, resolveNapcatRules } from './napcat-guard.js';
export type { LocalPathCandidate, NapcatApiConfig, NapcatRules } from './napcat-guard.js';
export interface ActionsDeps {
    config: ActionsConfig;
    registry: ChatRegistry;
    turn: TurnBlock;
    outbound: OutboundBlock;
    connection: OneBotApi;
    media: ActionMedia;
    host?: HostPorts;
    tails?: ChatTails;
    history?: ChatHistory;
    userQuestions?: UserQuestionsPort;
    injectAgent?: (event: MessageEvent) => Promise<void>;
    log: SessionLog;
    refForError?: (chatId: ChatId, detail: string) => string | undefined;
    now?(): number;
    wait?(ms: number): Promise<void>;
}
export interface Actions {
    readonly commandCatalog: CommandCatalogLike;
    onCommand(command: InboundCommand): Promise<boolean>;
    interceptQuestionAnswer(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
    interceptApprovalAnswer(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
    relayCards(chatId: ChatId, content: readonly unknown[]): void;
    installAgentScope(agentCtx: Context, chatId: ChatId): ChannelScopeCleanup;
    forgetChat(chatId: ChatId): void;
    readonly napcatWarnings: string[];
    /** 设置热应用：通知中继的开关/回执文案与 NapCat 配置告警按新配置重读；scopeChanged 表示影响 scope 注册的配置变了，需要重装 scope。 */
    applyConfig?(config: ActionsConfig): {
        scopeChanged: boolean;
    };
}
export declare function createActions(deps: ActionsDeps): Actions;
