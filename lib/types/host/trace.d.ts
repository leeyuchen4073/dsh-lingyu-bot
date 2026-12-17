export declare const TRACE_FILE = "qq-trace.jsonl";
export declare function traceRotatedFile(generation: number): string;
export declare const TRACE_MAX_BYTES: number;
export declare const TRACE_KEEP_ROTATED = 4;
export declare const TRACE_MAX_QUEUE = 1000;
export declare const TRACE_SAME_CAUSE_WINDOW_MS: number;
export declare const TRACE_MAX_CAUSE_KEYS = 512;
export declare const REASON_MAX_LENGTH = 300;
export declare const TRACE_WRITE_WARN_WINDOW_MS: number;
export declare const TRACE_STAGES: {
    readonly inbound: "收到消息";
    readonly normalize: "消息归一化";
    readonly self: "自身消息过滤";
    readonly whitelist: "白名单";
    readonly mention: "群聊 @ 门";
    readonly dedup: "重复投递";
    readonly command: "命令";
    readonly media: "媒体处理";
    readonly quote: "引用解析";
    readonly forward: "合并转发";
    readonly transcribe: "语音转文字";
    readonly ratelimit: "入站限流";
    readonly dispatch: "交给模型";
    readonly turn: "回合调度";
    readonly agent: "模型回合";
    readonly outbound: "出站发送";
    readonly queue: "离线队列";
    readonly interim: "中间消息";
    readonly notice: "通知";
    readonly inject: "事件注入";
    readonly replay: "离线回放";
    readonly connection: "连接故障参考号";
    readonly ambient: "环境事件";
    readonly bystander: "群聊旁观";
    readonly interaction: "问答与审批";
    readonly startup: "启动";
};
export type TraceStage = keyof typeof TRACE_STAGES;
export declare const TRACE_REASONS: {
    readonly inboundReceived: "收到消息";
    readonly inboundStopping: "插件停止中，消息丢弃";
    readonly inboundNotChat: "非聊天消息事件，不处理";
    readonly inboundSelf: "机器人自己的消息已忽略";
    readonly inboundDmBlocked: "私聊用户不在允许名单，已忽略";
    readonly inboundGroupBlocked: "群聊不在允许名单，已忽略";
    readonly inboundUnmentioned: "群聊未 @ 机器人，已忽略";
    readonly inboundEmptyContent: "消息展开后无有效文本内容，已丢弃";
    readonly sttEmpty: "语音转写结果为空";
    readonly outboundQueued: "连接断开，回复已排队等待重连补发";
    readonly outboundNotConnected: "连接断开，发送失败";
    readonly queueFull: "离线回复队列已满，丢弃最旧一条";
    readonly queueTtlExpired: "排队回复超过 5 分钟未送达，已丢弃";
    readonly outboundSensitive: "出站内容命中敏感词审计";
    readonly outboundCardTooLarge: "文字图卡片超过大小上限，已降级为文本";
    readonly noticeErrorSendFailed: "错误通知发送失败";
    readonly deferredRegistered: "等待模型回复超时，已登记超时补发跟踪";
    readonly injectHistorySkipped: "注入通道启动：已跳过历史行";
    readonly injectConsumed: "注入事件已进入真实管线";
    readonly injectIntercepted: "注入 dry-run：出站调用已拦截（未发送）";
    readonly replayIntercepted: "回放 dry-run：出站调用已拦截（未发送）";
    readonly modelTurnError: "模型回合出错";
};
export declare function traceReasonOf(reason: string): string;
export declare function newTraceId(now?: number): string;
export interface TraceEvent {
    v: 1;
    ts: number;
    traceId: string;
    stage: string;
    ok: boolean;
    reason?: string;
    chatId?: string;
    messageId?: string;
    ms?: number;
    data?: Record<string, unknown>;
}
/** 一条入站消息的追踪身份；跨 await 由 runWithTrace 携带，经 msg 段落盘前可读 currentTrace()。 */
export interface TraceScope {
    readonly traceId: string;
    readonly chatId: string;
    readonly messageId: string | undefined;
}
export declare function runWithTrace<T>(scope: TraceScope | undefined, fn: () => T): T;
export declare function currentTrace(): TraceScope | undefined;
export interface TraceEmitInput {
    traceId: string;
    stage: string;
    ok?: boolean;
    reason?: string;
    chatId?: string;
    messageId?: string;
    ms?: number;
    data?: Record<string, unknown>;
}
export interface TraceSinkOptions {
    dir?: string;
    enabled?: boolean;
    level?: 'debug' | 'warn';
    maxBytes?: number;
    maxQueue?: number;
    keepRotated?: number;
    now?: () => number;
    log?: (level: 'warn', message: string) => void;
}
export declare class TraceSink {
    readonly enabled: boolean;
    private readonly level;
    private readonly dir;
    private readonly maxBytes;
    private readonly maxQueue;
    private readonly keepRotated;
    private readonly nowFn;
    private readonly log;
    private readonly queue;
    private readonly causes;
    private writeChain;
    private dirEnsured;
    private lastWriteWarnAt;
    private readonly stats;
    constructor(options?: TraceSinkOptions);
    now(): number;
    scope(traceId: string, chatId: string, messageId?: string): TraceScope;
    emit(input: TraceEmitInput): TraceEvent | null;
    flush(): Promise<void>;
    private drain;
    private fileAtCap;
    private rotate;
    getStats(): {
        written: number;
        dropped: number;
        suppressed: number;
        writeFailures: number;
        rotated: number;
    };
}
