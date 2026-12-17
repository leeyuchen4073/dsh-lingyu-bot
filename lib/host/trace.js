/**
 * 链路追踪：每条入站消息一个 traceId，决策事件逐行写 qq-trace.jsonl（1MiB 轮转，保留 .1–.4，共 5 个文件；同因 5 分钟限频）。
 * chat / onebot 不 import 本模块：bridge 把各块的 trace 回调路由到这里（注入钩子）。
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { appendFile, mkdir, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';
export const TRACE_FILE = 'qq-trace.jsonl';
export function traceRotatedFile(generation) {
    return 'qq-trace.' + generation + '.jsonl';
}
export const TRACE_MAX_BYTES = 1 * 1024 * 1024;
export const TRACE_KEEP_ROTATED = 4;
export const TRACE_MAX_QUEUE = 1000;
export const TRACE_SAME_CAUSE_WINDOW_MS = 5 * 60_000;
export const TRACE_MAX_CAUSE_KEYS = 512;
export const REASON_MAX_LENGTH = 300;
export const TRACE_WRITE_WARN_WINDOW_MS = 5 * 60_000;
export const TRACE_STAGES = {
    inbound: '收到消息',
    normalize: '消息归一化',
    self: '自身消息过滤',
    whitelist: '白名单',
    mention: '群聊 @ 门',
    dedup: '重复投递',
    command: '命令',
    media: '媒体处理',
    quote: '引用解析',
    forward: '合并转发',
    transcribe: '语音转文字',
    ratelimit: '入站限流',
    dispatch: '交给模型',
    turn: '回合调度',
    agent: '模型回合',
    outbound: '出站发送',
    queue: '离线队列',
    interim: '中间消息',
    notice: '通知',
    inject: '事件注入',
    replay: '离线回放',
    connection: '连接故障参考号',
    ambient: '环境事件',
    bystander: '群聊旁观',
    interaction: '问答与审批',
    startup: '启动',
};
export const TRACE_REASONS = {
    inboundReceived: '收到消息',
    inboundStopping: '插件停止中，消息丢弃',
    inboundNotChat: '非聊天消息事件，不处理',
    inboundSelf: '机器人自己的消息已忽略',
    inboundDmBlocked: '私聊用户不在允许名单，已忽略',
    inboundGroupBlocked: '群聊不在允许名单，已忽略',
    inboundUnmentioned: '群聊未 @ 机器人，已忽略',
    inboundEmptyContent: '消息展开后无有效文本内容，已丢弃',
    sttEmpty: '语音转写结果为空',
    outboundQueued: '连接断开，回复已排队等待重连补发',
    outboundNotConnected: '连接断开，发送失败',
    queueFull: '离线回复队列已满，丢弃最旧一条',
    queueTtlExpired: '排队回复超过 5 分钟未送达，已丢弃',
    outboundSensitive: '出站内容命中敏感词审计',
    outboundCardTooLarge: '文字图卡片超过大小上限，已降级为文本',
    noticeErrorSendFailed: '错误通知发送失败',
    deferredRegistered: '等待模型回复超时，已登记超时补发跟踪',
    injectHistorySkipped: '注入通道启动：已跳过历史行',
    injectConsumed: '注入事件已进入真实管线',
    injectIntercepted: '注入 dry-run：出站调用已拦截（未发送）',
    replayIntercepted: '回放 dry-run：出站调用已拦截（未发送）',
    modelTurnError: '模型回合出错',
};
/** chat / onebot 层用英文键或带 `: 细节` 的 reason；落盘前统一翻成中文，未知键原样保留。 */
const REASON_TEXT = {
    'inbound-self': '机器人自己的消息已忽略',
    'dm-blocked': '私聊用户不在允许名单，已忽略',
    'group-blocked': '群聊不在允许名单，已忽略',
    'invalid-target': '会话地址无效，已忽略',
    'inbound-wake-name': '群聊唤醒词命中，视为 @机器人',
    'inbound-unmentioned': '群聊未 @ 机器人，已忽略',
    'inbound-reply-lookup-failed': '引用消息查询失败或响应为空，未唤醒机器人',
    'inbound-reply-author-unknown': '引用消息作者缺失，未唤醒机器人',
    'inbound-reply-other-author': '引用消息作者不是机器人，已忽略',
    'inbound-silenced': '静音窗口内，普通消息已忽略',
    'inbound-empty-content': '消息展开后无有效文本内容，已丢弃',
    'inbound-dedup': '消息在去重窗口内重复投递，已跳过',
    'inbound-rate-limited': '消息频率超限，已丢弃',
    'rate-notice-failed': '限流提示发送失败',
    'quote-invalid-id': '引用消息 ID 无效，已跳过查询',
    'quote-empty-response': '引用消息响应为空，已跳过',
    'quote-expand-failed': '引用消息展开失败',
    'forward-not-expanded': '合并转发未展开',
    'forward-expansion-failed': '合并转发展开失败',
    'media-resolve-failed': '媒体解析失败，占位符保留原文',
    'stt-empty': '语音转写结果为空',
    'stt-failed': '语音转写失败',
    'nas-file-too-large': 'QQ 文件超过大小上限，已跳过获取',
    'nas-file-failed': 'QQ 文件获取失败：无可用来源',
    'unknown-command-intercept': '未知命令已拦截',
    'unknown-command-passthrough': '未知命令按普通消息继续',
    'command-blocked-member': '成员发管理员命令，已忽略',
    'command-handled': '命令已处理',
    'command-declined': '命令未处理，按普通消息继续',
    'bystander-dispatch-rejected': '旁观回顾未投出',
    wakeName: '旁观触发：唤醒词',
    question: '旁观触发：疑似提问',
    topic: '旁观触发：话题词',
    opportunistic: '旁观触发：群内活跃',
    poke: '戳一戳',
    recall: '撤回消息',
    member_join: '成员进群',
    member_leave: '成员退群',
    group_admin: '群管理变动',
    group_ban: '群禁言变动',
    group_card: '群名片变更',
    friend_add: '好友添加',
    group_upload: '群文件上传',
    'turn-start': '模型回合开始',
    'turn-end': '模型回合结束',
    dispatched: '消息已投递给模型',
    queued: '任务运行中，新消息已入队等待当前回合结束',
    steered: '任务运行中，新消息已作为补充指令插话',
    stopped: '已停止当前回合',
    rejected: '投递被拒',
    'ensure-failed': '会话获取失败',
    'followup-failed': '消息投递失败',
    'notice-failed': '通知发送失败',
    'outbound-not-connected': '连接断开，发送失败',
    'outbound-send-failed': '出站发送失败',
    'outbound-sent': '回复已发送',
    'outbound-empty-text': '正文为空，未发送',
    'outbound-sensitive': '出站内容命中敏感词审计',
    'outbound-queued': '连接断开，回复已排队等待重连补发',
    'queue-full': '离线回复队列已满，丢弃最旧一条',
    'queue-ttl-expired': '排队回复超过 5 分钟未送达，已丢弃',
    'queued-resend-failed': '排队回复重发失败',
    't2i-unavailable': '文字图渲染不可用，已回退文本',
    't2i-no-font': '文字图缺字体，已回退文本',
    't2i-render-failed': '文字图渲染失败，已回退文本',
    't2i-card-too-large': '文字图卡片超过大小上限，已降级为文本',
    'deferred-registered': '等待模型回复超时，已登记超时补发跟踪',
    'deferred-delivered': '超时补发：回合完成，最终结果已补发',
    'deferred-retryable': '超时补发：发送明确失败，稍后重试',
    'deferred-uncertain': '超时补发：发送结果不确定，保留记录并停止自动重试（防重复）',
    'deferred-exhausted': '超时补发：连续 3 次发送失败，停止自动重试',
    'deferred-cancelled': '超时补发：跟踪已终止',
    'deferred-notice-failed': '超时提醒发送失败',
};
export function traceReasonOf(reason) {
    const direct = REASON_TEXT[reason];
    if (direct !== undefined)
        return direct;
    const colon = reason.indexOf(':');
    if (colon > 0) {
        const head = REASON_TEXT[reason.slice(0, colon).trim()];
        if (head !== undefined)
            return head + '：' + reason.slice(colon + 1).trim();
    }
    return reason;
}
let traceCounter = 0;
export function newTraceId(now = Date.now()) {
    traceCounter = (traceCounter + 1) % 0xffffff;
    return 't-' + Math.floor(now / 1000).toString(36) + '-' + traceCounter.toString(36);
}
const traceStorage = new AsyncLocalStorage();
export function runWithTrace(scope, fn) {
    return scope === undefined ? fn() : traceStorage.run(scope, fn);
}
export function currentTrace() {
    return traceStorage.getStore();
}
export class TraceSink {
    enabled;
    level;
    dir;
    maxBytes;
    maxQueue;
    keepRotated;
    nowFn;
    log;
    queue = [];
    causes = new Map();
    writeChain = Promise.resolve();
    dirEnsured = false;
    lastWriteWarnAt = 0;
    stats = { written: 0, dropped: 0, suppressed: 0, writeFailures: 0, rotated: 0 };
    constructor(options = {}) {
        this.enabled = options.enabled !== false;
        this.level = options.level === 'warn' ? 'warn' : 'debug';
        this.dir = options.dir ?? '';
        this.maxBytes = options.maxBytes ?? TRACE_MAX_BYTES;
        this.maxQueue = options.maxQueue ?? TRACE_MAX_QUEUE;
        this.keepRotated = Math.max(1, options.keepRotated ?? TRACE_KEEP_ROTATED);
        this.nowFn = options.now ?? Date.now;
        this.log = options.log ?? (() => undefined);
    }
    now() {
        return this.nowFn();
    }
    scope(traceId, chatId, messageId) {
        return { traceId, chatId, messageId };
    }
    emit(input) {
        if (!this.enabled)
            return null;
        const ok = input.ok !== false;
        if (this.level === 'warn' && ok)
            return null;
        const event = { v: 1, ts: this.nowFn(), traceId: input.traceId, stage: input.stage, ok };
        if (input.reason !== undefined && input.reason !== '')
            event.reason = traceReasonOf(input.reason).slice(0, REASON_MAX_LENGTH);
        if (input.chatId !== undefined && input.chatId !== '')
            event.chatId = input.chatId;
        if (input.messageId !== undefined && input.messageId !== '')
            event.messageId = input.messageId;
        if (input.ms !== undefined && Number.isFinite(input.ms))
            event.ms = Math.max(0, Math.round(input.ms));
        if (input.data !== undefined)
            event.data = serializableData(input.data);
        const ref = event.data?.['ref'];
        const hasRef = typeof ref === 'string' && ref !== '';
        // inbound 是每条消息的锚点（replay 按它分链、链路起点），不参与同因限频。
        if (event.reason !== undefined && event.ok !== false && !hasRef && event.stage !== 'inbound') {
            const key = event.stage + '\u0000' + event.reason;
            const seen = this.causes.get(key);
            if (seen !== undefined && event.ts - seen.lastAt < TRACE_SAME_CAUSE_WINDOW_MS) {
                seen.count += 1;
                this.stats.suppressed += 1;
                return null;
            }
            if (seen === undefined) {
                while (this.causes.size >= TRACE_MAX_CAUSE_KEYS) {
                    const oldest = this.causes.keys().next().value;
                    if (oldest === undefined)
                        break;
                    this.causes.delete(oldest);
                }
            }
            this.causes.set(key, { lastAt: event.ts, count: 1 });
        }
        this.queue.push(event);
        if (this.queue.length > this.maxQueue) {
            this.queue.shift();
            this.stats.dropped += 1;
        }
        void this.flush();
        return event;
    }
    flush() {
        const run = this.writeChain.then(() => this.drain());
        this.writeChain = run.catch(() => undefined);
        return run;
    }
    async drain() {
        while (this.queue.length > 0) {
            const events = this.queue.splice(0, this.queue.length);
            const text = events.map(event => jsonlSafe(event) + '\n').join('');
            try {
                if (this.dir === '') {
                    this.stats.written += events.length;
                    continue;
                }
                if (!this.dirEnsured) {
                    await mkdir(this.dir, { recursive: true });
                    this.dirEnsured = true;
                }
                const file = join(this.dir, TRACE_FILE);
                if (await this.fileAtCap(file))
                    await this.rotate();
                await appendFile(file, text, 'utf8');
                this.stats.written += events.length;
                if (await this.fileAtCap(file))
                    await this.rotate();
            }
            catch (error) {
                this.stats.writeFailures += events.length;
                const now = this.nowFn();
                if (now - this.lastWriteWarnAt >= TRACE_WRITE_WARN_WINDOW_MS) {
                    this.lastWriteWarnAt = now;
                    this.log('warn', '追踪事件写盘失败（5 分钟内不再重复告警）: ' + describe(error));
                }
            }
        }
    }
    async fileAtCap(file) {
        try {
            return (await stat(file)).size >= this.maxBytes;
        }
        catch {
            return false;
        }
    }
    async rotate() {
        const file = join(this.dir, TRACE_FILE);
        for (let i = this.keepRotated - 1; i >= 1; i--) {
            try {
                await rename(join(this.dir, traceRotatedFile(i)), join(this.dir, traceRotatedFile(i + 1)));
            }
            catch {
            }
        }
        try {
            await rename(file, join(this.dir, traceRotatedFile(1)));
            this.stats.rotated += 1;
        }
        catch (error) {
            this.log('warn', '追踪文件轮转失败: ' + describe(error));
        }
    }
    getStats() {
        return { ...this.stats };
    }
}
function jsonlSafe(event) {
    try {
        return JSON.stringify(event);
    }
    catch {
        return JSON.stringify({ v: 1, ts: event.ts, traceId: event.traceId, stage: event.stage, ok: false, reason: '追踪事件不可序列化' });
    }
}
function serializableData(data) {
    try {
        JSON.stringify(data);
        return data;
    }
    catch {
        let keys = [];
        try {
            keys = Object.keys(data ?? {}).slice(0, 10);
        }
        catch {
            keys = [];
        }
        return { unserializable: true, type: typeof data, keys };
    }
}
function describe(error) {
    return error instanceof Error ? error.message : String(error);
}
