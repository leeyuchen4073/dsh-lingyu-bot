import { randomUUID, timingSafeEqual } from 'node:crypto';
import WebSocket, { WebSocketServer } from 'ws';
import { normalizeEvent } from './normalize.js';
import { parseTarget } from './types.js';
const RECONNECT_BACKOFF_MS = [2_000, 5_000, 10_000, 30_000, 60_000];
const DEFAULT_RECONNECT_MAX_ATTEMPTS = 100;
const DEFAULT_CALL_TIMEOUT_MS = 30_000;
const HEARTBEAT_MS = 30_000;
/** 心跳探针 echo 标记；对端会原样回显，便于排查。 */
const HEARTBEAT_ECHO = 'dsh-onebot-heartbeat';
/** 单帧上限：ws 默认 100MiB 太大；64MiB 对 20MiB 文件 base64 回包（约 27MiB）仍有余量。 */
const MAX_FRAME_BYTES = 64 * 1024 * 1024;
const CHURN_WINDOW_MS = 60_000;
const CHURN_MAX_REPLACES = 5;
const REVERSE_RETRY_MS = 15_000;
const REVERSE_LOG_EVERY = Math.max(1, Math.round(600_000 / REVERSE_RETRY_MS));
const SELF_HEAL_INTERVAL_MS = 15_000;
const SELF_HEAL_SLOW_INTERVAL_MS = 60_000;
const SELF_HEAL_HOURLY_CAP = 120;
const HOUR_MS = 3_600_000;
const FORWARD_NAME_MAX = 24;
const FORWARD_CONTENT_MAX = 500;
export class OneBotActionError extends Error {
    constructor(message) {
        super(message);
        this.name = 'OneBotActionError';
    }
}
export class OneBotNotConnectedError extends Error {
    constructor(message = 'OneBot WebSocket not connected') {
        super(message);
        this.name = 'OneBotNotConnectedError';
    }
}
const describeError = (error) => {
    if (!(error instanceof Error))
        return String(error);
    const cause = error.cause;
    return cause === undefined ? error.message : error.message + ' (cause: ' + describeError(cause) + ')';
};
const errorStack = (error) => (error instanceof Error && typeof error.stack === 'string' ? '\n' + error.stack : '');
const sameSecret = (provided, expected) => {
    const left = Buffer.from(provided, 'utf8');
    const right = Buffer.from(expected, 'utf8');
    return left.length === right.length && timingSafeEqual(left, right);
};
export class OneBotConnection {
    config;
    /** 归一化事件出口；处理异常在传输层吞掉并记日志，不打断帧循环。 */
    onEvent = () => undefined;
    /** 连接状态出口；只在 connected 翻转时回调。 */
    onStatus = () => undefined;
    /** 故障参考号钩子；返回值拼进日志。 */
    onFailure;
    /** 机器人自身 QQ：初始取 config.selfId，事件 self_id 会覆盖。 */
    selfId;
    server;
    socket;
    lastPongAt = 0;
    heartbeatTimer;
    pending = new Map();
    stopping = false;
    connectedFlag = false;
    reconnectTimer;
    reconnectAttempts = 0;
    selfHealTimer;
    selfHealing = false;
    selfHealTimes = [];
    reverseReplaces = [];
    reverseRetryTimer;
    reverseRetryAttempts = 0;
    constructor(config) {
        this.config = config;
        this.selfId = config.selfId ?? '';
    }
    /** 设置热应用：换连接参数（mode/url/host/port/accessToken/reconnect/selfId）；调用方负责 stop→start。 */
    applyConfig(config) {
        this.config = config;
        if (config.selfId !== undefined && config.selfId !== '')
            this.selfId = config.selfId;
    }
    get connected() {
        return this.connectedFlag;
    }
    address() {
        const address = this.server?.address();
        if (typeof address === 'object' && address !== null)
            return { host: address.address, port: address.port };
        return undefined;
    }
    /** 公开诊断快照。 */
    stats() {
        return {
            connected: this.connectedFlag,
            selfId: this.selfId,
            mode: this.config.mode,
            reverseRetryAttempts: this.reverseRetryAttempts,
            reconnectAttempts: this.reconnectAttempts,
            selfHealing: this.selfHealing,
        };
    }
    get callTimeoutMs() {
        return this.config.callTimeoutMs ?? DEFAULT_CALL_TIMEOUT_MS;
    }
    log(level, message) {
        if (this.config.log !== undefined) {
            this.config.log(level, message);
            return;
        }
        const line = '[bot] ' + message;
        if (level === 'error')
            console.error(line);
        else if (level === 'warn')
            console.warn(line);
        else
            console.log(line);
    }
    /** 不阻塞；已在运行 / 等待重连 / 等待端口释放时重复调用无效果。 */
    start() {
        if (this.socket !== undefined ||
            this.server !== undefined ||
            this.reconnectTimer !== undefined ||
            this.reverseRetryTimer !== undefined ||
            this.selfHealTimer !== undefined) {
            return;
        }
        this.stopping = false;
        if (this.config.mode === 'reverse')
            this.startReverseServer();
        else
            void this.connectForwardOnce();
    }
    /** 停止传输；在途动作以 OneBotNotConnectedError 失败。 */
    async stop() {
        this.stopping = true;
        this.setConnected(false);
        for (const timer of [this.reconnectTimer, this.reverseRetryTimer, this.selfHealTimer]) {
            if (timer !== undefined)
                clearTimeout(timer);
        }
        this.reconnectTimer = undefined;
        this.reverseRetryTimer = undefined;
        this.reverseRetryAttempts = 0;
        this.selfHealTimer = undefined;
        this.selfHealing = false;
        this.selfHealTimes = [];
        this.stopHeartbeat();
        const socket = this.socket;
        this.socket = undefined;
        if (socket !== undefined) {
            socket.removeAllListeners();
            // 正向 CONNECTING 阶段 close() 会走 abortHandshake 并在下一 tick 发 'error'；
            // 监听器已摘掉，留一个空监听兜住，避免 uncaughtException 带走宿主进程。
            socket.on('error', () => { });
            try {
                socket.close();
            }
            catch {
            }
        }
        await new Promise(resolve => {
            if (this.server === undefined) {
                resolve();
                return;
            }
            const server = this.server;
            this.server = undefined;
            // 有活跃客户端时 close 可能不回调：兜底 2s；正常回调时清掉兜底定时器，不留幽灵 timer。
            const fallback = setTimeout(resolve, 2_000).unref();
            server.close(() => {
                clearTimeout(fallback);
                resolve();
            });
            for (const client of server.clients) {
                try {
                    client.terminate();
                }
                catch {
                }
            }
        });
        this.failAllPending(new OneBotNotConnectedError('OneBot transport stopped'));
    }
    /** 原始动作调用（不做权限判断）；成功返回回包 data，失败抛 OneBotActionError / OneBotNotConnectedError。 */
    callApi(action, params = {}) {
        if (typeof action !== 'string' || action.trim() === '') {
            return Promise.reject(new OneBotActionError('OneBot action name is required'));
        }
        const socket = this.socket;
        if (socket === undefined || socket.readyState !== WebSocket.OPEN || this.stopping) {
            return Promise.reject(new OneBotNotConnectedError());
        }
        const echo = randomUUID();
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.pending.delete(echo);
                reject(new OneBotActionError('OneBot action ' + action + ' timed out after ' + this.callTimeoutMs + 'ms'));
            }, this.callTimeoutMs);
            timer.unref();
            this.pending.set(echo, {
                resolve: data => resolve(data),
                reject,
                timer,
            });
            try {
                socket.send(JSON.stringify({ action, params, echo }));
            }
            catch (error) {
                this.pending.delete(echo);
                clearTimeout(timer);
                reject(error instanceof Error ? error : new OneBotActionError(String(error)));
            }
        });
    }
    /** target 非法或未连接时 reject；回包没带 message_id 时返回 undefined。 */
    async sendMessage(target, segments) {
        const ref = this.requireTarget(target);
        const params = ref.kind === 'group'
            ? { group_id: ref.id, message: segments }
            : { user_id: ref.id, message: segments };
        const data = await this.callApi('send_msg', params);
        const messageId = data?.message_id;
        return messageId === undefined || messageId === null ? undefined : String(messageId);
    }
    /** `{id}` 转发已有消息；`{name,content}` 自写文本（name≤24、content≤500，uin 取连接已知 selfId）；回包带 message_id 时返回。 */
    async sendForward(target, nodes) {
        const ref = this.requireTarget(target);
        const messages = nodes.map(node => ('id' in node
            ? { type: 'node', data: { id: node.id } }
            : {
                type: 'node',
                data: {
                    uin: this.selfId,
                    name: node.name.slice(0, FORWARD_NAME_MAX),
                    content: [{ type: 'text', data: { text: node.content.slice(0, FORWARD_CONTENT_MAX) } }],
                },
            }));
        const action = ref.kind === 'group' ? 'send_forward_msg' : 'send_private_forward_msg';
        const params = ref.kind === 'group'
            ? { group_id: ref.id, messages }
            : { user_id: ref.id, messages };
        const data = await this.callApi(action, params);
        const messageId = data?.message_id;
        return messageId === undefined || messageId === null ? undefined : String(messageId);
    }
    /** 校验并解析 target：只接受 private:<数字> / group:<数字>（安全整数且 > 0），线上按数字发送。 */
    requireTarget(target) {
        const ref = parseTarget(target);
        const id = ref === undefined ? Number.NaN : Number(ref.id);
        if (ref === undefined || !/^\d+$/.test(ref.id) || !Number.isSafeInteger(id) || id <= 0) {
            throw new OneBotActionError('invalid chat target: ' + target);
        }
        return { kind: ref.kind, id };
    }
    reverseTokenOk(request) {
        const expected = this.config.accessToken;
        const header = request.headers.authorization;
        // OneBot v11 标准 Bearer 头与 SnowLuma 倾向的 ?access_token= 两种形式都认。
        if (typeof header === 'string' && header !== '' && sameSecret(header, 'Bearer ' + expected))
            return true;
        try {
            const queryToken = new URL(request.url ?? '/', 'http://localhost').searchParams.get('access_token');
            if (queryToken !== null && queryToken !== '' && sameSecret(queryToken, expected))
                return true;
        }
        catch {
        }
        return false;
    }
    startReverseServer() {
        if (this.config.accessToken === '') {
            // 留空 token 等于谁都能拨入，fail-closed。
            throw new Error('reverse mode requires a non-empty accessToken');
        }
        const server = new WebSocketServer({ host: this.config.host, port: this.config.port, maxPayload: MAX_FRAME_BYTES });
        this.server = server;
        server.on('error', error => {
            if (error.code === 'EADDRINUSE') {
                this.scheduleReverseRetry(server, error);
                return;
            }
            const ref = this.onFailure?.('reverse-server-error', '反向 WS 服务器错误: ' + describeError(error));
            this.log('error', 'reverse WS server error: ' + describeError(error) + (ref !== undefined ? '（参考号 ' + ref + '）' : '') + errorStack(error));
        });
        server.on('connection', (socket, request) => {
            if (!this.reverseTokenOk(request)) {
                this.log('warn', 'rejecting reverse WS client: bad access token');
                socket.close(4401, 'unauthorized');
                return;
            }
            // last-wins：NapCat 期望单连接；但 60s 内换连 >5 次时拒绝，防止合法连接被反复挤掉。
            const previous = this.socket;
            if (previous !== undefined && previous.readyState < WebSocket.CLOSING) {
                const now = Date.now();
                this.reverseReplaces = this.reverseReplaces.filter(at => now - at < CHURN_WINDOW_MS);
                if (this.reverseReplaces.length >= CHURN_MAX_REPLACES) {
                    this.log('warn', 'rejecting reverse WS client: too many connection replacements within ' + CHURN_WINDOW_MS / 1000 + 's');
                    socket.close(4000, 'too many connections');
                    return;
                }
                this.reverseReplaces.push(now);
                try {
                    previous.close(4000, 'replaced');
                }
                catch {
                }
            }
            this.attachSocket(socket);
            this.startHeartbeat();
        });
        server.on('listening', () => {
            const address = server.address();
            const shown = typeof address === 'object' && address !== null ? address.address + ':' + address.port : String(address);
            if (this.reverseRetryAttempts > 0) {
                this.log('info', 'reverse WS server took over ' + this.config.host + ':' + this.config.port + ' after ' + this.reverseRetryAttempts + ' retry attempt(s): the port was released');
            }
            this.reverseRetryAttempts = 0;
            this.log('info', 'reverse WS server listening on ws://' + shown + ' (path /ws or /)');
        });
        server.on('close', () => {
            this.server = undefined;
            this.reverseRetryAttempts = 0;
        });
    }
    /** EADDRINUSE 的 server 不会发 close：清掉死实例后每 15s 重绑；首错及每 10 分钟一条 error；stop() 是唯一出口。 */
    scheduleReverseRetry(server, error) {
        if (this.stopping || this.server !== server)
            return;
        this.server = undefined;
        try {
            server.removeAllListeners();
            server._server?.unref?.();
        }
        catch {
        }
        try {
            server.close();
        }
        catch {
        }
        this.reverseRetryAttempts += 1;
        if (this.reverseRetryAttempts === 1 || this.reverseRetryAttempts % REVERSE_LOG_EVERY === 0) {
            const ref = this.onFailure?.('reverse-bind-failed', '反向 WS 服务器无法监听 ' + this.config.host + ':' + this.config.port + '：端口被占用（EADDRINUSE）');
            this.log('error', 'reverse WS server cannot listen on ' + this.config.host + ':' + this.config.port
                + ': port already in use (EADDRINUSE); stop the process occupying this port, or change config.port; retrying every '
                + REVERSE_RETRY_MS / 1000 + 's until the port is released (attempt ' + this.reverseRetryAttempts + ')'
                + (ref !== undefined ? '（参考号 ' + ref + '）' : '') + errorStack(error));
        }
        else {
            this.log('debug', 'reverse WS server bind retry ' + this.reverseRetryAttempts + ': port ' + this.config.port + ' still in use');
        }
        this.reverseRetryTimer = setTimeout(() => {
            this.reverseRetryTimer = undefined;
            if (this.stopping)
                return;
            this.startReverseServer();
        }, REVERSE_RETRY_MS).unref();
    }
    connectForwardOnce() {
        if (this.stopping)
            return;
        const headers = {};
        if (this.config.accessToken !== '')
            headers.Authorization = 'Bearer ' + this.config.accessToken;
        let socket;
        try {
            socket = new WebSocket(this.config.url, { headers, handshakeTimeout: 10_000, maxPayload: MAX_FRAME_BYTES });
        }
        catch (error) {
            this.log('error', 'forward WS connect failed: ' + describeError(error) + errorStack(error));
            this.scheduleForwardRetry();
            return;
        }
        this.socket = socket;
        socket.on('open', () => {
            this.reconnectAttempts = 0;
            this.selfHealing = false;
            this.selfHealTimes = [];
            if (this.selfHealTimer !== undefined) {
                clearTimeout(this.selfHealTimer);
                this.selfHealTimer = undefined;
            }
            this.lastPongAt = Date.now();
            this.setConnected(true);
            this.startHeartbeat();
        });
        socket.on('message', data => {
            // 旧 socket 的迟到帧/关闭事件不能影响新连接。
            if (this.socket !== socket)
                return;
            // 任意回帧都算活信号：心跳探针是 get_status 动作包，响应不是 pong。
            this.lastPongAt = Date.now();
            this.onFrame(data);
        });
        socket.on('pong', () => {
            if (this.socket !== socket)
                return;
            this.lastPongAt = Date.now();
        });
        socket.on('error', error => {
            this.log('warn', 'forward WS error: ' + describeError(error));
        });
        socket.on('close', code => {
            if (this.socket !== socket)
                return;
            this.socket = undefined;
            this.stopHeartbeat();
            this.setConnected(false);
            this.failAllPending(new OneBotNotConnectedError('OneBot WS closed (code ' + code + ')'));
            this.scheduleForwardRetry();
        });
    }
    scheduleReconnect() {
        if (this.stopping || this.reconnectTimer !== undefined)
            return;
        this.reconnectAttempts += 1;
        const max = this.config.reconnectMaxAttempts ?? DEFAULT_RECONNECT_MAX_ATTEMPTS;
        if (max > 0 && this.reconnectAttempts > max) {
            const ref = this.onFailure?.('forward-reconnect-give-up', 'forward 重连 ' + max + ' 次后放弃（reconnectMaxAttempts=' + max + '），转入慢速自愈');
            this.log('error', 'giving up forward WS reconnect after ' + max + ' retries (reconnectMaxAttempts=' + max
                + '); check the NapCat ws address and network, then restart the plugin or reload the dsh-lingyu-bot channel to reconnect; slow self-heal retries continue every '
                + SELF_HEAL_INTERVAL_MS / 1000 + 's (capped at ' + SELF_HEAL_HOURLY_CAP + '/hour) until the peer comes back'
                + (ref !== undefined ? '（参考号 ' + ref + '）' : ''));
            this.scheduleSelfHeal();
            return;
        }
        const delay = RECONNECT_BACKOFF_MS[Math.min(this.reconnectAttempts - 1, RECONNECT_BACKOFF_MS.length - 1)];
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = undefined;
            if (this.stopping)
                return;
            void this.connectForwardOnce();
        }, delay).unref();
    }
    /** 失败路径分派：自愈拨号期间失败回到自愈调度，否则走重连阶梯。 */
    scheduleForwardRetry() {
        if (this.selfHealing)
            this.scheduleSelfHeal();
        else
            this.scheduleReconnect();
    }
    /** 放弃后的慢速自愈：每 15s 一次，滚动小时预算 120 次，用完后拉长到 60s；连接成功恢复普通阶梯。 */
    scheduleSelfHeal() {
        if (this.stopping || this.selfHealTimer !== undefined)
            return;
        const now = Date.now();
        this.selfHealTimes = this.selfHealTimes.filter(at => now - at < HOUR_MS);
        const capped = this.selfHealTimes.length >= SELF_HEAL_HOURLY_CAP;
        const delay = capped ? SELF_HEAL_SLOW_INTERVAL_MS : SELF_HEAL_INTERVAL_MS;
        this.selfHealTimer = setTimeout(() => {
            this.selfHealTimer = undefined;
            if (this.stopping)
                return;
            this.selfHealTimes.push(Date.now());
            this.selfHealing = true;
            void this.connectForwardOnce();
        }, delay).unref();
    }
    attachSocket(socket) {
        const previous = this.socket;
        this.socket = socket;
        this.lastPongAt = Date.now();
        socket.on('message', data => {
            if (this.socket !== socket)
                return;
            this.lastPongAt = Date.now();
            this.onFrame(data);
        });
        socket.on('pong', () => {
            if (this.socket !== socket)
                return;
            this.lastPongAt = Date.now();
        });
        socket.on('close', (code, reason) => {
            if (this.socket !== socket)
                return;
            this.socket = undefined;
            this.stopHeartbeat();
            this.setConnected(false);
            this.failAllPending(new OneBotNotConnectedError('OneBot WS closed (code ' + code + ')'));
            if (!this.stopping)
                this.log('warn', 'reverse WS client disconnected: ' + code + ' ' + reason.toString());
        });
        socket.on('error', error => {
            this.log('warn', 'reverse WS client error: ' + describeError(error));
        });
        this.setConnected(true);
        if (previous !== undefined && previous !== socket && previous.readyState < WebSocket.CLOSING) {
            try {
                previous.close(4000, 'replaced');
            }
            catch {
            }
        }
    }
    /** 心跳用应用层 get_status 探针（NapCat 对 WS ping 帧回 1006 直接断链）；两周期无任何回帧则 terminate。 */
    startHeartbeat() {
        this.stopHeartbeat();
        this.heartbeatTimer = setInterval(() => {
            const socket = this.socket;
            if (socket === undefined || socket.readyState !== WebSocket.OPEN)
                return;
            const now = Date.now();
            if (now - this.lastPongAt >= 2 * HEARTBEAT_MS) {
                this.log('warn', 'heartbeat timeout: no pong for ' + (now - this.lastPongAt) + 'ms (mode=' + this.config.mode + '); terminating socket');
                socket.terminate();
                return;
            }
            try {
                socket.send(JSON.stringify({ action: 'get_status', echo: HEARTBEAT_ECHO }));
            }
            catch {
            }
        }, HEARTBEAT_MS).unref();
    }
    stopHeartbeat() {
        if (this.heartbeatTimer !== undefined) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = undefined;
        }
    }
    setConnected(connected) {
        if (this.connectedFlag === connected)
            return;
        this.connectedFlag = connected;
        try {
            this.onStatus({ type: 'status', connected, selfId: this.selfId, mode: this.config.mode });
        }
        catch (error) {
            this.log('error', 'onStatus handler failed: ' + describeError(error) + errorStack(error));
        }
    }
    failAllPending(error) {
        for (const pending of this.pending.values()) {
            clearTimeout(pending.timer);
            pending.reject(error);
        }
        this.pending.clear();
    }
    /** 一帧 JSON：echo 动作回执，或入站事件（meta 只用于学 self_id/记日志）。 */
    onFrame(data) {
        let payload;
        try {
            payload = JSON.parse(data.toString());
        }
        catch {
            this.log('warn', 'dropping non-JSON WS frame');
            return;
        }
        if (typeof payload !== 'object' || payload === null || Array.isArray(payload))
            return;
        const frame = payload;
        if (typeof frame.echo === 'string' && this.pending.has(frame.echo)) {
            const pending = this.pending.get(frame.echo);
            this.pending.delete(frame.echo);
            if (pending === undefined)
                return;
            clearTimeout(pending.timer);
            if (frame.status === 'ok') {
                pending.resolve(frame.data ?? {});
            }
            else {
                const wording = typeof frame.wording === 'string' ? frame.wording : '';
                const retcode = frame.retcode ?? 'unknown';
                pending.reject(new OneBotActionError('OneBot action failed (retcode ' + String(retcode) + ')' + (wording !== '' ? ': ' + wording : '')));
            }
            return;
        }
        const postType = typeof frame.post_type === 'string' ? frame.post_type : '';
        if (postType === '')
            return;
        if (typeof frame.self_id === 'string' || typeof frame.self_id === 'number')
            this.selfId = String(frame.self_id);
        if (postType === 'meta_event') {
            const metaType = typeof frame.meta_event_type === 'string' ? frame.meta_event_type : '';
            if (metaType !== '' && metaType !== 'heartbeat') {
                this.log('info', 'meta event; bot QQ: ' + (this.selfId !== '' ? this.selfId : '未学习') + '; ' + metaType);
            }
            return;
        }
        if (postType !== 'message' && postType !== 'notice')
            return; // request / message_sent 等忽略
        const event = normalizeEvent(frame, this.selfId);
        if (event === undefined) {
            if (postType === 'message') {
                this.log('debug', 'dropping non-chat message event');
            }
            else {
                this.log('debug', 'dropping notice event (notice_type=' + String(frame.notice_type ?? '') + ', sub_type=' + String(frame.sub_type ?? '') + ')');
            }
            return;
        }
        try {
            this.onEvent(event);
        }
        catch (error) {
            this.log('error', 'onEvent handler failed: ' + describeError(error) + errorStack(error));
        }
    }
}
