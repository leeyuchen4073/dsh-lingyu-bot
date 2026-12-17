/**
 * 入站主流程（InboundBlock）：归一化事件 → 排队/合并 → 去重/限流/策略/唤醒 @ 门 → 媒体·引用·转发·STT → 信封 →
 * 命令识别（只产出结构化结果，执行交给注入的 onCommand）/问答审批调用点 → 交 TurnRunner.dispatch 即结束。
 * 不判忙、不等回合空闲；不 import actions，不执行命令、不做卡片解析；成员工具权限不在这里写死。
 */
import type { Config } from '../../config.js';
import type { MediaStore } from '../../media/index.js';
import type { InboundEvent } from '../../onebot/types.js';
import { type ReplyMidLedger } from '../reply-mid.js';
import { SeenChatStore } from '../session/startup-replay.js';
import type { ChatPolicy } from '../session/chat.js';
import type { ChatHistory } from '../session/chat-history.js';
import type { ChatId, ChatSettings, InboundBlock, SessionLog, TurnBlock, UserRole } from '../types.js';
import type { InboundTraceEvent, InboundTranscriber } from './message.js';
import type { InboundTimers } from './queue.js';
export type InboundConfig = Pick<Partial<Config>, 'stateDir' | 'promptStyle' | 'botQQ' | 'ignoreSelf' | 'requireMention' | 'replyCountsAsMention' | 'atAllCountsAsMention' | 'unknownCommand' | 'gifFramesEnabled' | 'pokeEnabled' | 'inboxQueueEnabled' | 'inboundMergeEnabled' | 'inboxQueueDelayMs' | 'inboxQueueMaxWaitMs' | 'rateLimitPerMinute' | 'dedupWindowSeconds' | 'bystanderEnabled' | 'bystanderCapacity' | 'bystanderTopics' | 'bystanderCooldownMinutes' | 'bystanderDailyLimit' | 'inboundFileMaxBytes' | 'notices'>;
/** 命令识别结果（只产出结构与权限归属；执行由 onCommand 接 actions/bridge；allowed=false 表示成员发管理员命令）。 */
export interface InboundCommand {
    name: string;
    rawName: string;
    arg: string;
    known: boolean;
    adminOnly: boolean;
    allowed: boolean;
    role: UserRole;
    chatId: ChatId;
    userId: string;
    nickname: string;
}
export interface CommandCatalogLike {
    resolve(name: string): {
        name: string;
        adminOnly: boolean;
    } | undefined;
}
/** 默认命令表（与 prompt 默认斜杠命令清单一致；actions 用 commandCatalog 覆盖）。 */
export declare const DEFAULT_INBOUND_COMMANDS: readonly ["new", "stop", "steer", "model", "workspace", "preset", "session", "status", "doctor", "retry", "id", "ver", "ocr", "silent", "mode", "plan", "permission", "goal", "help"];
export declare const DEFAULT_COMMAND_CATALOG: CommandCatalogLike;
export interface InboundRegistryLike {
    getSettings(chatId: ChatId): ChatSettings;
    sweepIdleChats?(): Promise<void>;
}
export interface InboundDeps {
    config: InboundConfig;
    policy: ChatPolicy;
    turn: Pick<TurnBlock, 'dispatch'>;
    media: MediaStore;
    transcriber: InboundTranscriber;
    call(action: string, params: Record<string, unknown>): Promise<unknown>;
    selfId(): string;
    registry?: InboundRegistryLike;
    /** 启动回补水位（缺省按 stateDir 自建并负责 load/stop；注入时调用方负责 stop）。 */
    seen?: SeenChatStore;
    ledger?: Pick<ReplyMidLedger, 'record'>;
    /** 本地聊天记录（按会话落 JSONL，供关键词搜索；缺省不记）。 */
    history?: ChatHistory;
    sendText?(chatId: ChatId, text: string, options?: {
        bubbles?: boolean;
        queuable?: boolean;
    }): Promise<string[]>;
    /** 命令执行注入点：返回 true=已消费，false=当普通消息继续（仅已知命令/未知拦截可拒绝）。 */
    onCommand?(command: InboundCommand): Promise<boolean> | boolean;
    commandCatalog?: CommandCatalogLike;
    /** 问答/审批答复调用点（actions 解析并 resolve turn.interactions）；plain 消息才调。 */
    interceptQuestionAnswer?(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
    interceptApprovalAnswer?(chatId: ChatId, text: string, sender: {
        userId: string;
        role: UserRole;
    }): Promise<boolean>;
    knownNickname?(chatId: ChatId, userId: string): string;
    rememberNickname?(chatId: ChatId, userId: string, nickname: string): void;
    resolveNickname?(chatId: ChatId, kind: 'private' | 'group', groupId: string, userId: string): Promise<string>;
    log: SessionLog;
    trace?(chatId: ChatId, event: InboundTraceEvent): void;
    now?(): number;
    timers?: InboundTimers;
}
export declare const DEFAULT_DEDUP_WINDOW_SECONDS = 300;
export declare const DEDUP_MAX_ENTRIES = 4096;
export declare const RATE_LIMIT_NOTICE_TEXT = "\u23F3 \u6D88\u606F\u592A\u9891\u7E41\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002";
export declare class InboundPipeline implements InboundBlock {
    private cfg;
    private readonly deps;
    private readonly now;
    private readonly queue;
    private readonly silentBacklog;
    private readonly ambient;
    private readonly bystander;
    private readonly pokes;
    private readonly seen;
    private readonly seenOwned;
    private seenLoad;
    private readonly nicknames;
    private readonly dedup;
    private readonly rate;
    private replaying;
    constructor(deps: InboundDeps);
    /** 设置热应用：换新入站配置快照（队列/去重窗口一并更新；stateDir 改动不在此处理）。 */
    applyConfig(raw: Config): void;
    handleEvent(event: InboundEvent, opts?: {
        injected?: boolean;
        trusted?: boolean;
    }): Promise<void>;
    /** 启动/重连回补：按 SeenChatStore 水位（event.time）拉最近历史，投进同一入站管线；回补到的每条也推进水位。 */
    replayMissed(): Promise<number>;
    stop(): Promise<void>;
    private enqueue;
    private noteSeenEvent;
    private ensureSeen;
    private selfIdOf;
    private handleNotice;
    private processMessage;
    /** 静音中的普通消息（含未 @ 的群消息）：攒进留言队列，到期补投；注入消息照常走。 */
    private holdSilentMessage;
    private scheduleSilentTimer;
    private cancelSilentTimer;
    private scheduleSilentBacklog;
    private flushSilentBacklog;
    private commandParts;
    /** 返回 true = 已消费（不再进模型）；false = 当普通消息继续。 */
    private consumeCommand;
    private invokeCommand;
    /** 去重键 = chat + message_id；再核对 userId 与 event.time（不同人/不同时间同 id 视为新消息）。窗口内全部命中才跳过。 */
    private duplicated;
    private rateLimited;
    private resolveSenderNickname;
    private lookupNickname;
    private rememberNickname;
    private feedBystander;
    /** 交回合：先按 ambient 桶注入「你不在的时候」（认不出信封就留着下次带），立即返回，不等回合空闲。 */
    private dispatchTurn;
    private expandContext;
    private trace;
    private log;
}
