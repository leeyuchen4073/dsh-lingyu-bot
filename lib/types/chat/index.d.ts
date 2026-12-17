/**
 * chat 会话块公共出口（类型与接线顺序见 types.ts / 各 session 文件头）。
 * 已实现：ChatPolicy（身份/权限/策略）、ChatRegistry（映射与生命周期 + 写锁，agents.get 优先）、ChatTails（续接尾巴）、
 * ChatTitles（firstMessageAsUser claim + 标题同步）、SeenChatStore + noteSeen + replayMissedMessages（启动回补）、
 * 平台提示词 + 提示词/记忆文件（PromptLoader / buildPromptSection）、出站块 OutboundPipeline + reply-mid（短号账本）。
 * 回合块 TurnRunner（并行事件/中间消息/超时补发/问答审批等待）。扩展点：InboundBlock、installChannelScope、AgentEventSource。
 * 使用方：bridge 装配并接四块与宿主事件；inbound 用策略准入 + 回补 + reply-mid.record + TurnRunner.dispatch；
 * actions 用 policy.isAdmin + registry.toolAccessForSession + outbound.sendSegments/sendForward/sendTexts；commands 按
 * SessionSwitchOutcome.reason 区分 busy/occupied/target-running/missing，预览失败调 registry.dropSwitchable 清 stale；
 * host 只读查询并用 outbound.sendText 发通知。chat 不 import actions，session 不 import 三块，出站不回头找入站。
 */
export type * from './types.js';
export { ChatPolicy, createChatPolicy, classifyUserRole, dmAllowed, groupAllowed, describeError, sessionIdForChat, chatTargetOfSessionId } from './session/chat.js';
export { ChatRegistry, ChatSessionError, isWriteLockError, isSessionMissingError, SESSION_OCCUPIED_NOTICE, resolveRecordedPreset, MAPPING_FILE, RETIRED_FILE, SWITCHABLE_FILE, SWITCHABLE_CAP, DEFAULT_ACQUIRE_TIMEOUT_MS, DEFAULT_ACQUIRE_INTERVAL_MS, OCCUPIED_NOTICE_INTERVAL_MS, DEFAULT_MAPPING_SAVE_DEBOUNCE_MS, } from './session/registry.js';
export type { AgentHost, ChatSessionErrorCode, RegistryDeps, RegistryTiming } from './session/registry.js';
export { ChatTails, buildGreetingPrompt, normalizeTailText, TAILS_FILE, TAIL_MAX_MESSAGES, TAIL_MAX_MESSAGES_LIMIT, TAIL_TEXT_MAX, TAIL_SAVE_DEBOUNCE_MS, NEW_SESSION_GREETING_PROMPT, NEW_SESSION_GREETING_BARE, } from './session/chat-tails.js';
export type { ChatTailsOptions, TailEntry, TailRole } from './session/chat-tails.js';
export { ChatHistory, historyFilePath } from './session/chat-history.js';
export type { ChatHistoryOptions, HistoryEntry, HistoryInput, HistoryRole, HistorySearchQuery, HistorySearchResult, } from './session/chat-history.js';
export { SeenChatStore, noteSeen, replayMissedMessages, CHAT_SEEN_FILE, REPLAY_LOOKBACK_MS, REPLAY_MIN_AGE_MS, REPLAY_MAX_MESSAGES, SEEN_MAX_CHATS, SEEN_SAVE_DEBOUNCE_MS, } from './session/startup-replay.js';
export type { ReplayOptions, SeenChatStoreOptions } from './session/startup-replay.js';
export { ChatTitles, resolveSessionTitle, CHAT_CLAIMS_FILE, CLAIM_MAX_ENTRIES } from './session/title.js';
export type { ChatTitlesOptions } from './session/title.js';
export { PROMPT_SECTION_NAME, PROMPT_SECTION_ORDER, MEMORY_FILE_MAX_BYTES, DEFAULT_SLASH_COMMANDS, PromptLoader, buildPlatformPrompt, buildPromptSection, expandHome, readMemoryFiles, stripPromptIndent, } from './session/prompt.js';
export type { PlatformPromptConfig, PlatformPromptOptions, PromptBuildResult, PromptConfig, PromptFilesConfig, PromptSection, } from './session/prompt.js';
export { TurnRunner } from './turn/runner.js';
export type { TurnConfig, TurnDeps } from './turn/runner.js';
export { InterimTracker, DEFAULT_INTERIM_RECALL_MS, INTERIM_PENDING_FLUSH_MS, INTERIM_RECALL_SPACING_MS } from './turn/interim.js';
export type { InterimConfig, InterimDeps, InterimMessage } from './turn/interim.js';
export { DeferredDelivery, DEFAULT_DEFERRED_TIMEOUT_MS, DEFERRED_MAX_ENTRIES, DEFERRED_MAX_SEND_ATTEMPTS, DEFERRED_PENDING_MAX_AGE_MS, DEFERRED_PREFIX, DEFERRED_REGISTRY_FILE, DEFERRED_RETRY_BACKOFF_MS, buildDeferredText, classifySendError, } from './turn/deferred.js';
export type { DeferredAssistantMessage, DeferredContext, DeferredEntry, DeferredEntryState, DeferredOptions, DeferredTurnReason, } from './turn/deferred.js';
export { InteractionStore, DEFAULT_INTERACTION_TIMEOUT_MS, INTERACTION_MAX_ENTRIES } from './turn/interaction.js';
export type { InteractionStoreOptions } from './turn/interaction.js';
export { BLOCKED_NOTICE_TEXT, ERROR_NOTICE_PREFIX, QUEUE_NOTICE_TEXT, STEER_ACCEPTED_NOTICE, defaultDeferredTimeoutNotice, resolveNoticeText, } from './turn/notices.js';
export type { NoticeSetting, NoticeTexts } from './turn/notices.js';
export type { TurnSessionEvents, TurnTraceEvent } from './turn/events.js';
export { InboundPipeline, DEFAULT_COMMAND_CATALOG, DEFAULT_INBOUND_COMMANDS, DEFAULT_DEDUP_WINDOW_SECONDS, DEDUP_MAX_ENTRIES, RATE_LIMIT_NOTICE_TEXT, } from './inbound/pipeline.js';
export type { CommandCatalogLike, InboundCommand, InboundConfig, InboundDeps, InboundRegistryLike } from './inbound/pipeline.js';
export { DedupStore, DEDUP_FILE, DEDUP_SAVE_DEBOUNCE_MS } from './inbound/dedup.js';
export type { DedupEntry, DedupStoreOptions } from './inbound/dedup.js';
export { InboundQueue, INBOUND_MAX_PENDING, INBOUND_MERGE_WINDOW_MS, INBOUND_MERGE_MAX_WAIT_MS, isCommandText, mergeInboundMessages, } from './inbound/queue.js';
export type { InboundQueueOptions, InboundTimers, MergedMessage } from './inbound/queue.js';
export { AmbientStore, AMBIENT_MAX, ambientLineForNotice, formatAmbientBlock, injectAmbientBlock } from './inbound/ambient.js';
export { BystanderTracker, BYSTANDER_DEFAULTS, OPPORTUNISTIC_ACTIVE_WINDOW_SECONDS, OPPORTUNISTIC_MIN_ENTRIES, looksLikeQuestion, } from './inbound/bystander.js';
export type { BystanderEntry, BystanderSettings, BystanderTrigger } from './inbound/bystander.js';
export { PokeHandler, POKE_THROTTLE_KEEP_MS, POKE_THROTTLE_MAX, POKE_THROTTLE_MS } from './inbound/poke.js';
export type { PokeHandlerOptions, PokeResult } from './inbound/poke.js';
export { RESTRICTED_PREFIX, VOICE_TURN_PREFIX, buildBody, buildDirectMessagePrefix, buildGroupMessagePrefix, buildPlainDirectHeader, buildPlainGroupHeader, buildPlainGroupPokeHeader, buildPlainPokeHeader, composeEnvelope, detectExplicitMention, detectMention, detectWakeName, displayNameOf, expandForward, expandQuote, faceDisplay, formatClock, formatShortClock, indentPlainBody, neutralizeEnvelopeTags, numericReplyId, parseInbound, parsePlainEnvelope, sanitizeNickname, stripLeadingBotMention, wrapPlainMessage, wrapUserMessage, } from './inbound/message.js';
export type { EnvelopeInput, ExpandContext, ForwardExpansion, InboundMediaRef, InboundTraceEvent, InboundTranscriber, ParsedInbound, } from './inbound/message.js';
export { ACTION_AUDIT_FILE, DEFAULT_ACTION_RATE_PER_DAY, DEFAULT_ACTION_RATE_PER_MINUTE, OutboundPipeline, PENDING_RETRY_MS, PENDING_SEND_MAX, PENDING_SEND_TTL_MS, } from './outbound/delivery.js';
export type { OutboundConfig, OutboundDeps, OutboundTraceEvent, OutboundTransport } from './outbound/delivery.js';
export { FORWARD_BLOCK_RE, SEGMENTS_INTERVAL_MAX_MS, SILENCE_TOKEN, bubbleGapMs, clampSegmentsInterval, cleanOutboundText, collapseRepeats, cutLeakedEnvelope, cutPlainEcho, extractForwardBlocks, filterBlankTextSegments, isAsideOnly, isPlainHeader, isSilenceText, sanitizeAcpSegments, scanSensitive, scrubLeftoverMarkers, splitAtSegments, splitBubbles, stripAcpNoise, stripBoundaryLeakage, stripMarkdown, } from './outbound/text.js';
export type { BubbleGapConfig, ForwardBlockNode, OutboundCleanOptions } from './outbound/text.js';
export { REPLY_MIDS_FILE, REPLY_MID_MAX_CHATS, REPLY_MID_MAX_PER_CHAT, REPLY_MID_SAVE_DEBOUNCE_MS, ReplyMidLedger, formatShortMid, replyMidLedger, } from './reply-mid.js';
export type { ReplyMidIo } from './reply-mid.js';
export type { ChatKind, ChatTarget, InboundEvent, MessageEvent, MessageSegment, NoticeEvent } from '../onebot/types.js';
export { buildTarget, parseTarget } from '../onebot/types.js';
