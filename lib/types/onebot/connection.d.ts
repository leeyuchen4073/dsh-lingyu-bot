import type { ChatTarget, ForwardNode, InboundEvent, MessageSegment, OneBotMode, StatusEvent } from './types.js';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type ConnectionLog = (level: LogLevel, message: string) => void;
export type ConnectionFailureStage = 'reverse-bind-failed' | 'reverse-server-error' | 'forward-reconnect-give-up';
export interface ConnectionConfig {
    mode: OneBotMode;
    host: string;
    port: number;
    url: string;
    /** reverse 校验 / forward 发 Authorization: Bearer；reverse 模式必须非空。 */
    accessToken: string;
    /** 单次动作调用超时（毫秒）；默认 30000。 */
    callTimeoutMs?: number;
    /** forward 连续失败上限；默认 100，0 = 无限重试（退避间隔仍封顶 60s）。 */
    reconnectMaxAttempts?: number;
    /** 初始 bot QQ（config.botQQ）；之后事件 self_id 会覆盖。 */
    selfId?: string;
    /** 日志出口；缺省用 console，带 `[bot]` 前缀。 */
    log?: ConnectionLog;
}
/** 健康检查/诊断用快照。 */
export interface ConnectionStats {
    connected: boolean;
    selfId: string;
    mode: OneBotMode;
    reverseRetryAttempts: number;
    reconnectAttempts: number;
    selfHealing: boolean;
}
export declare class OneBotActionError extends Error {
    constructor(message: string);
}
export declare class OneBotNotConnectedError extends Error {
    constructor(message?: string);
}
export declare class OneBotConnection {
    config: ConnectionConfig;
    /** 归一化事件出口；处理异常在传输层吞掉并记日志，不打断帧循环。 */
    onEvent: (event: InboundEvent) => void;
    /** 连接状态出口；只在 connected 翻转时回调。 */
    onStatus: (status: StatusEvent) => void;
    /** 故障参考号钩子；返回值拼进日志。 */
    onFailure: ((stage: ConnectionFailureStage, detail: string) => string | undefined) | undefined;
    /** 机器人自身 QQ：初始取 config.selfId，事件 self_id 会覆盖。 */
    selfId: string;
    private server;
    private socket;
    private lastPongAt;
    private heartbeatTimer;
    private pending;
    private stopping;
    private connectedFlag;
    private reconnectTimer;
    private reconnectAttempts;
    private selfHealTimer;
    private selfHealing;
    private selfHealTimes;
    private reverseReplaces;
    private reverseRetryTimer;
    private reverseRetryAttempts;
    constructor(config: ConnectionConfig);
    /** 设置热应用：换连接参数（mode/url/host/port/accessToken/reconnect/selfId）；调用方负责 stop→start。 */
    applyConfig(config: ConnectionConfig): void;
    get connected(): boolean;
    address(): {
        host: string;
        port: number;
    } | undefined;
    /** 公开诊断快照。 */
    stats(): ConnectionStats;
    private get callTimeoutMs();
    private log;
    /** 不阻塞；已在运行 / 等待重连 / 等待端口释放时重复调用无效果。 */
    start(): void;
    /** 停止传输；在途动作以 OneBotNotConnectedError 失败。 */
    stop(): Promise<void>;
    /** 原始动作调用（不做权限判断）；成功返回回包 data，失败抛 OneBotActionError / OneBotNotConnectedError。 */
    callApi<T = unknown>(action: string, params?: Record<string, unknown>): Promise<T>;
    /** target 非法或未连接时 reject；回包没带 message_id 时返回 undefined。 */
    sendMessage(target: ChatTarget, segments: MessageSegment[]): Promise<string | undefined>;
    /** `{id}` 转发已有消息；`{name,content}` 自写文本（name≤24、content≤500，uin 取连接已知 selfId）；回包带 message_id 时返回。 */
    sendForward(target: ChatTarget, nodes: readonly ForwardNode[]): Promise<string | undefined>;
    /** 校验并解析 target：只接受 private:<数字> / group:<数字>（安全整数且 > 0），线上按数字发送。 */
    private requireTarget;
    private reverseTokenOk;
    private startReverseServer;
    /** EADDRINUSE 的 server 不会发 close：清掉死实例后每 15s 重绑；首错及每 10 分钟一条 error；stop() 是唯一出口。 */
    private scheduleReverseRetry;
    private connectForwardOnce;
    private bindSocketHandlers;
    private onSocketClose;
    private scheduleReconnect;
    /** 失败路径分派：自愈拨号期间失败回到自愈调度，否则走重连阶梯。 */
    private scheduleForwardRetry;
    /** 放弃后的慢速自愈：每 15s 一次，滚动小时预算 120 次，用完后拉长到 60s；连接成功恢复普通阶梯。 */
    private scheduleSelfHeal;
    private attachSocket;
    /** 心跳用应用层 get_status 探针（NapCat 对 WS ping 帧回 1006 直接断链）；两周期无任何回帧则 terminate。 */
    private startHeartbeat;
    private stopHeartbeat;
    private setConnected;
    private failAllPending;
    /** 一帧 JSON：echo 动作回执，或入站事件（meta 只用于学 self_id/记日志）。 */
    private onFrame;
}
