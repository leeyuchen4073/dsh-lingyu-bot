import type { Config } from '../../config.js';
import type { T2iOptions, T2iResult } from '../../t2i/index.js';
import type { ReplyMidLedger } from '../reply-mid.js';
import type { ChatHistory } from '../session/chat-history.js';
import type { ChatId, ForwardNodeInput, OutboundBlock, OutboundSegment, SendSegmentsOptions, SendTextOptions, SendTextsOptions, SentMessageRef, SessionLog, WriteGateStats } from '../types.js';
export declare const DEFAULT_ACTION_RATE_PER_MINUTE = 20;
export declare const DEFAULT_ACTION_RATE_PER_DAY = 500;
export declare const ACTION_AUDIT_FILE = "qq-actions.log";
export declare const PENDING_SEND_MAX = 20;
export declare const PENDING_SEND_TTL_MS: number;
export declare const PENDING_RETRY_MS = 5000;
type OutboundConfigKeys = 'promptStyle' | 'outboundDefenseEnabled' | 'asideOnlySilentEnabled' | 'bubblesEnabled' | 'bubbleGapBaseMs' | 'bubbleGapJitter' | 'bubbleGapMinMs' | 'bubbleGapMaxMs' | 'segments' | 'textImageEnabled' | 'textImageThreshold' | 'outboundImageMaxBytes' | 'cardFooter' | 'fontFiles' | 'fontFamilies' | 'monoFamilies' | 'sensitivePatterns' | 'actionRatePerMinute' | 'actionRatePerDay' | 'actionAuditEnabled' | 'stateDir';
/** 出站读取的配置子集（完整 Config 可直接传入），阈值/开关都从这里来。 */
export type OutboundConfig = Pick<Partial<Config>, OutboundConfigKeys>;
/** 传输适配（bridge 用 OneBotConnection.sendMessage / sendForward；测试记录调用）。 */
export interface OutboundTransport {
    /** 发一条消息（segments 已含 reply 段）；回包无 message_id 时 undefined。 */
    sendMessage(chatId: ChatId, segments: OutboundSegment[]): Promise<string | undefined>;
    sendForward(chatId: ChatId, nodes: readonly ForwardNodeInput[]): Promise<string | undefined>;
}
export interface OutboundTraceEvent {
    stage: 'outbound' | 'queue';
    ok: boolean;
    reason: string;
    data?: Record<string, unknown>;
}
export interface OutboundDeps {
    config: OutboundConfig;
    connected(): boolean;
    transport: OutboundTransport;
    log: SessionLog;
    nicknameFor?(chatId: ChatId): string;
    isStopping?(): boolean;
    trace?(chatId: ChatId, event: OutboundTraceEvent): void;
    render?(text: string, options: T2iOptions): T2iResult;
    replyMids?: Pick<ReplyMidLedger, 'resolve'>;
    /** 本地聊天记录（发送成功后按实际发出的内容追记；缺省不记）。 */
    history?: ChatHistory;
    /** 机器人当前 QQ 昵称（取不到就用历史模块的通用回落名）。 */
    selfName?: () => string;
    /** 注入干跑等没有真正发到 QQ 的 message_id：不记历史、不记可撤回。 */
    skipSentRecord?: (messageId: string | undefined) => boolean;
    wait?(ms: number): Promise<void>;
    now?(): number;
    pendingRetryMs?: number;
}
export declare class OutboundPipeline implements OutboundBlock {
    private readonly deps;
    private readonly now;
    private readonly wait;
    private readonly render;
    private readonly replyMids;
    private readonly retryDelayMs;
    private readonly chains;
    private readonly sentMessages;
    private readonly pending;
    private retryTimer;
    private draining;
    private stopping;
    private writeActionTimes;
    private writeDayKey;
    private writeDayCount;
    private auditChain;
    private auditDirWarned;
    constructor(deps: OutboundDeps);
    private get config();
    /** 文本发送：清洗→约定→分条/气泡→t2i→发。queuable=true 断线进队列，否则抛 OneBotNotConnectedError；返回 message_id 列表（转发含 'forward'）。 */
    sendText(chatId: ChatId, text: string, options?: SendTextOptions): Promise<string[]>;
    /** 工具 raw 段（图片/语音/文件/任意段）：单条消息；主动写 writeGate + 审计 + 串行；replyTo 支持 `#N`。 */
    sendSegments(chatId: ChatId, segments: OutboundSegment[], options?: SendSegmentsOptions): Promise<string | undefined>;
    /** 工具合并转发（qq_send_forward）：主动写 writeGate + 审计（引用已有消息 id 记进 reason）。 */
    sendForward(chatId: ChatId, nodes: ForwardNodeInput[]): Promise<void>;
    /** qq_send_segments：逐条文本气泡（stripMarkdown、丢空段，每段各算一次主动写）；间隔见 SendTextsOptions。 */
    sendTexts(chatId: ChatId, texts: string[], options?: SendTextsOptions): Promise<Array<string | undefined>>;
    /** 等该 chat 已入队的发送结束（interim/turn 对齐顺序）。 */
    chainTail(chatId: ChatId): Promise<void>;
    /** 补发离线队列：过期丢弃；失败/再次断线保留原 sentAt 并安排短重试（受 TTL 约束）。返回本次投递条数。 */
    drainPendingSends(): Promise<number>;
    pendingCount(): number;
    /** 停出站：清定时器、等在途与审计落盘；仍有离线排队未送达则 warn（不悄悄丢）。 */
    stop(): Promise<void>;
    private deliverText;
    /** t2i 成图：失败按 reason 记 warn+trace 并回退文本；超图片上限同样回退文本。 */
    private sendCard;
    /** 底层发一条：sanitize ACP、过滤空白文本段、按需加引用段；空消息不发。 */
    private sendRaw;
    private trackSent;
    private noteSent;
    recentSentMessages(chatId: ChatId, limit?: number): SentMessageRef[];
    forgetSentMessage(chatId: ChatId, messageId: string): void;
    private resolveReply;
    writeGateStats(): WriteGateStats;
    /** 主动写闸门：允许则占名额返回 null；拒发则 warn + 审计 ok:false + trace 并返原因（不占名额）。 */
    private writeGateReject;
    private dayKey;
    /** 敏感词软审计：只 warn + trace，不拦截（配置留空用内置模式）。 */
    private auditSensitive;
    /** 主动写审计（jsonl 落 stateDir/qq-actions.log）；追加串行化，写失败只 warn。 */
    private auditWrite;
    /** 等审计落盘（测试/停止用）。 */
    flushAudit(): Promise<void>;
    private enqueue;
    private trace;
    private queuePending;
    private dropOldest;
    private requeue;
    /** 补发一批：按 chat 串行；失败/断线把当前及之后条目按原 sentAt 放回队首；过期项 warn 丢弃。 */
    private drainOnce;
    private scheduleRetry;
    private clearRetryTimer;
}
export {};
