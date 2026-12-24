import { describeError } from '../chat/index.js';
import { ASK_USER_TIMEOUT_SECONDS, createQuestionRelay, resolveUserQuestions } from './ask-relay.js';
import { installQuestionScopeHook, registerAskUserTool } from './ask-tool.js';
import { createApprovalRelay, installApprovalScopeHook } from './approval.js';
import { relayHostCards } from './cards.js';
import { createCommandRouter } from './commands.js';
import { TOOL_SWITCHES, toolEnabledOf } from '../config.js';
import { napcatConfigWarnings } from './napcat-guard.js';
import { registerTools } from './tools.js';
export { COMMANDS, COMMAND_NAMES, helpText, createCommandRouter, SILENT_DEFAULT_MINUTES, SILENT_MAX_MINUTES } from './commands.js';
export { registerTools } from './tools.js';
export { ASK_USER_TIMEOUT_SECONDS, ASK_USER_TIMEOUT_MS, ANSWER_ACCEPTED_NOTICE, LATE_ANSWER_WINDOW_MS, createQuestionRelay, resolveUserQuestions } from './ask-relay.js';
export { installQuestionScopeHook, registerAskUserTool } from './ask-tool.js';
export { APPROVAL_ALLOWED_ONCE, APPROVAL_CANCELLED, APPROVAL_REJECTED, APPROVAL_WAIT_MS, approvalReceipt, createApprovalRelay, installApprovalScopeHook, parseApprovalAnswer, renderApprovalCard } from './approval.js';
export { normalizeTimeoutSeconds, parseQuestionAnswer, parseQuestionCall, QUESTION_TIMEOUT_MAX_SECONDS, QUESTION_TIMEOUT_SECONDS, relayHostCards, renderQuestionCard } from './cards.js';
export { DEFAULT_NAPCAT_API_ALLOW, NAPCAT_API_DENY, NAPCAT_API_LIST_ACTION, checkNapcatAction, checkNapcatParamPaths, collectLocalPathCandidates, isDeniedAction, looksLikeLocalPath, napcatActionDescription, napcatApiListing, napcatConfigWarnings, napcatToolDescription, normalizeActionName, resolveNapcatRules } from './napcat-guard.js';
const questionConfigOf = (config) => ({ answerAccepted: config.notices?.answerAccepted, enabled: config.askCardRelayEnabled !== false });
const approvalConfigOf = (config) => ({ approvalAccepted: config.notices?.approvalAccepted, enabled: config.approvalRelayEnabled !== false });
const napcatWarningsOf = (config) => napcatConfigWarnings({ allow: config.napcatApiAllow, fileRoots: config.napcatApiFileRoots });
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
    const napcatWarnings = napcatWarningsOf(deps.config);
    for (const warning of napcatWarnings)
        log('warn', warning);
    /** 宿主 agent → QQ chat：仅已绑定 QQ 的会话才有卡/审批中继（Web/其它渠道 agent 直接落空）。 */
    const locateChat = (agent) => {
        if (agent === undefined || agent === null)
            return undefined;
        for (const session of deps.registry.chats.values())
            if (session.agent === agent)
                return session.chatId;
        const target = agent;
        const sessionId = typeof target.id === 'string' ? target.id : typeof target.session?.id === 'string' ? target.session.id : undefined;
        return sessionId === undefined ? undefined : deps.registry.chatForSession(sessionId);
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
        media: deps.media, tails: deps.tails, host: deps.host ?? {}, log, refForError: deps.refForError, onSilentChanged: deps.onSilentChanged, now,
    });
    const toolDeps = {
        config: deps.config, registry: deps.registry, outbound: deps.outbound, connection: deps.connection, media: deps.media, log, wait: deps.wait, now, injectAgent: deps.injectAgent, sessionInject: deps.sessionInject, history: deps.history, replyMids: deps.replyMids, onSilentChanged: deps.onSilentChanged, host: deps.host ?? {},
    };
    let scopeKey = scopeKeyOf(deps.config);
    return {
        commandCatalog: commands.catalog,
        onCommand: commands.onCommand,
        interceptQuestionAnswer: questions.interceptQuestionAnswer,
        interceptApprovalAnswer: approvals.interceptApprovalAnswer,
        relayCards(chatId, content) {
            relayHostCards({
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
                    installQuestionScopeHook(agentCtx, questions, service, log),
                    installApprovalScopeHook(agentCtx, approvals, log),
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
        forgetChat: questions.forgetChat,
        applyConfig(next) {
            Object.assign(questionDeps, questionConfigOf(next));
            Object.assign(approvalDeps, approvalConfigOf(next));
            napcatWarnings.splice(0, napcatWarnings.length, ...napcatWarningsOf(next));
            const nextScopeKey = scopeKeyOf(next);
            const scopeChanged = nextScopeKey !== scopeKey;
            scopeKey = nextScopeKey;
            return { scopeChanged };
        },
        napcatWarnings,
    };
}
