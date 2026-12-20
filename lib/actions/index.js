import { describeError } from '../chat/index.js';
import { ASK_USER_TIMEOUT_SECONDS, createQuestionRelay, installQuestionScopeHook, registerAskUserTool, resolveUserQuestions } from './ask.js';
import { createApprovalRelay, installApprovalScopeHook } from './approval.js';
import { relayHostCards } from './cards.js';
import { createCommandRouter } from './commands.js';
import { TOOL_SWITCHES, toolEnabledOf } from '../config.js';
import { napcatConfigWarnings } from './napcat-guard.js';
import { registerTools } from './tools.js';
export { COMMANDS, COMMAND_NAMES, helpText, createCommandRouter, sessionPreviewFromEvents, shortSessionId, truncatePreview, isRealUserMessageSource, SILENT_DEFAULT_MINUTES, SILENT_MAX_MINUTES, SESSION_PREVIEW_MAX_CHARS } from './commands.js';
export { registerTools } from './tools.js';
export { ASK_USER_TIMEOUT_SECONDS, ASK_USER_TIMEOUT_MS, ANSWER_ACCEPTED_NOTICE, LATE_ANSWER_WINDOW_MS, createQuestionRelay, installQuestionScopeHook, registerAskUserTool, resolveUserQuestions } from './ask.js';
export { APPROVAL_ALLOWED_ONCE, APPROVAL_CANCELLED, APPROVAL_REJECTED, APPROVAL_WAIT_MS, approvalReceipt, createApprovalRelay, installApprovalScopeHook, parseApprovalAnswer, renderApprovalCard } from './approval.js';
export { normalizeTimeoutSeconds, parseQuestionAnswer, parseQuestionCall, QUESTION_TIMEOUT_MAX_SECONDS, QUESTION_TIMEOUT_SECONDS, relayHostCards, renderPlanCard, renderQuestionCard } from './cards.js';
export { DEFAULT_NAPCAT_API_ALLOW, NAPCAT_API_DENY, NAPCAT_API_LIST_ACTION, checkNapcatAction, checkNapcatParamPaths, collectLocalPathCandidates, isDeniedAction, looksLikeLocalPath, napcatActionDescription, napcatApiListing, napcatConfigWarnings, napcatToolDescription, normalizeActionName, resolveNapcatRules } from './napcat-guard.js';
const questionConfigOf = (config) => ({ answerAccepted: config.notices?.answerAccepted, enabled: config.askCardRelayEnabled !== false });
const approvalConfigOf = (config) => ({ approvalAccepted: config.notices?.approvalAccepted, enabled: config.approvalRelayEnabled !== false });
/** 影响通道 scope 里工具/hook 注册结果的配置摘要；bridge 只认这个变化，不再自己比对字段。 */
function scopeKeyOf(config) {
    return JSON.stringify([
        TOOL_SWITCHES.map(item => toolEnabledOf(config, item.tool)),
        config.askCardRelayEnabled !== false, config.napcatApiAllow ?? [], config.napcatApiFileRoots ?? [],
    ]);
}
export function createActions(deps) {
    const log = deps.log;
    const now = deps.now ?? (() => Date.now());
    const napcatWarnings = napcatConfigWarnings({ allow: deps.config.napcatApiAllow, fileRoots: deps.config.napcatApiFileRoots });
    for (const warning of napcatWarnings)
        log('warn', warning);
    /** 宿主 agent → QQ chat：仅已绑定 QQ 的会话才有卡/审批中继（Web/其它渠道 agent 直接落空）。 */
    const locateChat = (agent) => {
        if (agent === undefined || agent === null)
            return undefined;
        for (const session of deps.registry.chats.values())
            if (session.agent === agent)
                return session.chatId;
        const sessionId = agent.session?.id;
        return typeof sessionId === 'string' ? deps.registry.chatForSession(sessionId) : undefined;
    };
    /** 卡片（审批/提问）只给管理员自己的私聊发；群聊和其他私聊一律回落宿主 Web。 */
    const canRelayCard = (chatId) => {
        const prefix = 'private:';
        return typeof chatId === 'string' && chatId.startsWith(prefix) && deps.registry.policy.isAdmin(chatId.slice(prefix.length));
    };
    const questionDeps = {
        interactions: deps.turn.interactions, outbound: deps.outbound, locateChat, userQuestions: deps.userQuestions,
        dispatchLateAnswer: (chatId, text) => deps.turn.dispatch(chatId, { text, role: 'admin', userMessage: true }),
        ...questionConfigOf(deps.config), canRelay: canRelayCard, log, now,
    };
    const questions = createQuestionRelay(questionDeps);
    const approvalDeps = {
        interactions: deps.turn.interactions, outbound: deps.outbound, locateChat, connected: () => deps.connection.connected,
        ...approvalConfigOf(deps.config), canRelay: canRelayCard, log,
    };
    const approvals = createApprovalRelay(approvalDeps);
    const commands = createCommandRouter({
        config: deps.config, registry: deps.registry, turn: deps.turn, outbound: deps.outbound, connection: deps.connection,
        media: deps.media, tails: deps.tails, host: deps.host ?? {}, log, refForError: deps.refForError, now,
    });
    const toolDeps = {
        config: deps.config, registry: deps.registry, outbound: deps.outbound, connection: deps.connection, media: deps.media, log, wait: deps.wait, now, injectAgent: deps.injectAgent, sessionInject: deps.sessionInject, history: deps.history, replyMids: deps.replyMids,
    };
    let scopeKey = scopeKeyOf(deps.config);
    return {
        commandCatalog: commands.catalog,
        onCommand: command => commands.onCommand(command),
        interceptQuestionAnswer: (chatId, text, sender) => questions.interceptQuestionAnswer(chatId, text, sender),
        interceptApprovalAnswer: (chatId, text, sender) => approvals.interceptApprovalAnswer(chatId, text, sender),
        relayCards(chatId, content) {
            relayHostCards({
                sendText: (target, text) => deps.outbound.sendText(target, text, { bubbles: false }),
                log, questionRelayEnabled: questions.enabled, onQuestionCall: (target, call) => questions.onQuestionCall(target, call),
            }, chatId, content);
        },
        installAgentScope(agentCtx, chatId, minimal = false) {
            const service = deps.userQuestions ?? resolveUserQuestions(agentCtx);
            const cleanups = minimal
                ? [registerTools(agentCtx, toolDeps, chatId, ['qq_inject'])]
                : [
                    registerTools(agentCtx, toolDeps, chatId),
                    registerAskUserTool(agentCtx, { chatId, relay: questions, userQuestions: service, timeoutSeconds: ASK_USER_TIMEOUT_SECONDS, log }),
                    installQuestionScopeHook(agentCtx, questions, service),
                    installApprovalScopeHook(agentCtx, approvals),
                ];
            let cleaned = false;
            return () => {
                if (cleaned)
                    return;
                cleaned = true;
                for (const cleanup of cleanups.splice(0)) {
                    try {
                        cleanup?.();
                    }
                    catch (error) {
                        log('warn', 'channel scope cleanup failed: ' + describeError(error));
                    }
                }
            };
        },
        forgetChat: chatId => { questions.forgetChat(chatId); },
        applyConfig(next) {
            Object.assign(questionDeps, questionConfigOf(next));
            Object.assign(approvalDeps, approvalConfigOf(next));
            napcatWarnings.splice(0, napcatWarnings.length, ...napcatConfigWarnings({ allow: next.napcatApiAllow, fileRoots: next.napcatApiFileRoots }));
            const nextScopeKey = scopeKeyOf(next);
            const scopeChanged = nextScopeKey !== scopeKey;
            scopeKey = nextScopeKey;
            return { scopeChanged };
        },
        napcatWarnings,
    };
}
