import { appendFileSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { settingsStore } from './settings-store.js';
let configModule;
try {
    configModule = await import('./config.js');
}
catch (error) {
    console.error('[bot] 挂载失败：peer 依赖解析失败或关键模块缺失 —— 部署需要完整的 @deepseek-ai/* 宿主包与依赖；原始错误：' + (error instanceof Error ? error.message : String(error)));
    throw error;
}
export const name = 'dsh-lingyu-bot';
export const inject = [
    'tools',
    'systemPrompt',
    'agents',
    'sessions',
    'agentDefaultModel',
    'agentPresets',
    'sessionPersistence',
    'workspaceRegistry',
    'commands',
    'llm',
];
export const Config = configModule.Config;
const { DEFAULT_REVERSE_URL, dshHome, resolveMediaDir, resolveStateDir, reverseListenAddress, reverseListenUrlError, unknownConfigKeys, } = configModule;
let runtime;
try {
    const [connection, bridge, media, asr, platform, migrate, actions, chat, trace, record, inject, health, replay, initiativeModule] = await Promise.all([
        import('./onebot/connection.js'), import('./bridge.js'), import('./media/index.js'), import('./asr/index.js'),
        import('./platform/index.js'), import('./migrate.js'), import('./actions/index.js'), import('./chat/index.js'),
        import('./host/trace.js'), import('./host/record.js'), import('./host/inject.js'), import('./host/health.js'),
        import('./host/replay.js'), import('./initiative.js'),
    ]);
    runtime = { connection, bridge, media, asr, platform, migrate, actions, chat, trace, record, inject, health, replay, initiative: initiativeModule };
}
catch (error) {
    console.error('[bot] 挂载失败：peer 依赖解析失败或关键模块缺失 —— 部署需要完整的 @deepseek-ai/* 宿主包与依赖；原始错误：' + (error instanceof Error ? error.message : String(error)));
    throw error;
}
const LOG_LEVEL_RANK = { debug: 0, info: 1, warn: 2, error: 3 };
const ENV = (key) => process.env[key] ?? '';
const errorText = (error) => (error instanceof Error ? error.message : String(error));
function policyConfigFor(config) {
    const envAdmins = ENV('ONEBOT_ALLOWED_USERS').split(',').map(value => value.trim()).filter(value => value !== '');
    const adminUsers = [...new Set([...config.adminUsers, ...envAdmins])];
    const allowAllUsers = config.allowAllUsers || ENV('ONEBOT_ALLOW_ALL_USERS').toLowerCase() === 'true';
    return {
        dmPolicy: allowAllUsers ? 'open' : 'allowlist',
        groupPolicy: config.allowAllGroups ? 'open' : 'allowlist',
        allowFrom: config.allowFrom, groupAllowFrom: config.groupAllowFrom,
        adminUsers, allowAllUsers,
        allowAllGroups: config.allowAllGroups, memberTools: config.memberTools, restrictedMemberPrefix: config.restrictedMemberPrefix,
        wakeNamesAdmin: config.wakeNamesAdmin, wakeNamesMember: config.wakeNamesMember, autoSteerPolicy: config.autoSteerPolicy,
    };
}
function resolvePolicy(config) {
    return runtime.chat.createChatPolicy(policyConfigFor(config));
}
/** 宿主 userQuestions 服务可能晚于插件挂载：调用时再解析，缺失时降级（提问转 pending / 答复未接受）。 */
function lazyUserQuestions(ctx) {
    const resolve = () => runtime.actions.resolveUserQuestions(ctx);
    const proxy = {
        askTimed: async (request, callId, timeoutMs) => {
            const service = resolve();
            return service === undefined ? { pending: true, callId } : service.askTimed(request, callId, timeoutMs);
        },
        answer: async (agent, callId, payload) => {
            const service = resolve();
            return service === undefined ? false : service.answer(agent, callId, payload);
        },
    };
    // 宿主服务的 attachWait 用于前台等待按剩余时间释放；调用时再取并绑定到宿主服务。
    Object.defineProperty(proxy, 'attachWait', {
        get: () => {
            const service = resolve();
            const attach = service?.attachWait;
            return attach === undefined ? undefined : attach.bind(service);
        },
    });
    return proxy;
}
export function apply(ctx, _hostConfig) {
    // 设置只认插件自己的 settings.json（~/.dsh/lingyu-bot/settings.json）；宿主 cordis.patch.yml 里的旧 config 不再作为设置来源（不迁移）。
    const config = settingsStore.read();
    if (config.mode === 'reverse' && String(config.accessToken ?? '') === '') {
        throw new Error('reverse 模式必须填 accessToken，现在是空的：插件不会启动（避免「显示已启用却没在监听」）。要么填 token，要么把连接模式切回 forward');
    }
    const mediaDir = resolveMediaDir(config.mediaDirEnabled === false ? '' : config.mediaDir);
    const stateDir = resolveStateDir(config.stateDir ?? '');
    config.mediaDir = mediaDir;
    config.stateDir = stateDir;
    config.botQQ = String(config.botQQ ?? '').trim();
    config.url = String(config.url ?? '').trim();
    const botLogPath = stateDir === '' ? '' : join(stateDir, 'qq-bot.log');
    if (botLogPath !== '') {
        try {
            if (statSync(botLogPath).size > 1024 * 1024)
                renameSync(botLogPath, botLogPath + '.1');
        }
        catch { /* 首次启动或不可读：无需处理 */ }
    }
    const log = (level, message) => {
        if (LOG_LEVEL_RANK[level] < LOG_LEVEL_RANK[config.logLevel])
            return;
        const line = '[bot] ' + message;
        if (level === 'error')
            console.error(line);
        else if (level === 'warn')
            console.warn(line);
        else
            console.log(line);
        if (botLogPath !== '' && level !== 'debug') {
            try {
                appendFileSync(botLogPath, new Date().toISOString() + ' ' + level + ' ' + message + '\n');
            }
            catch { /* 写日志失败不影响运行 */ }
        }
    };
    const unknownKeys = unknownConfigKeys(settingsStore.readRaw());
    if (unknownKeys.length > 0)
        log('warn', 'settings.json 里有不认识的键（已忽略，不影响启动）：' + unknownKeys.join(', ') + '。拼错或已改名？');
    const policy = resolvePolicy(config);
    const reverse = reverseListenAddress(config.reverseUrl);
    const reverseError = reverseListenUrlError(config.reverseUrl);
    if (reverseError !== undefined && reverseError !== '') {
        log('warn', 'reverseUrl 无效：' + reverseError + '；已回退默认监听地址 ' + DEFAULT_REVERSE_URL);
    }
    void runtime.platform.syncAndroidAccessibility({ enabled: config.androidAccessibilityEnabled, service: config.androidAccessibilityService, log })
        .catch(error => log('debug', '无障碍同步失败: ' + errorText(error)));
    if (config.workspacePath === '') {
        log('warn', '未配置 workspacePath：QQ 会话默认目录将使用宿主进程工作目录 ' + process.cwd() + '，建议在配置中设置 workspacePath，避免会话工作区落在宿主启动目录');
    }
    const connection = new runtime.connection.OneBotConnection({
        mode: config.mode, host: reverse.host, port: reverse.port, url: config.url, accessToken: config.accessToken,
        reconnectMaxAttempts: config.reconnectMaxAttempts, callTimeoutMs: 30_000, selfId: config.botQQ, log,
    });
    const media = new runtime.media.MediaStore({
        dir: mediaDir, ttlHours: config.tempTtlHours, imageMaxSize: config.inboundImageMaxPx, maxBytes: config.inboundFileMaxBytes,
        allowPrivateHosts: config.allowPrivateHosts, fileRefRoots: config.fileRefRoots, allowCidrs: config.allowCidrs, log,
    });
    const transcriber = new runtime.asr.Transcriber({
        enabled: config.sttEnabled, engine: config.sttEngine, command: config.sttCommand, args: config.sttArgs,
        model: config.sttModel, modelCpp: config.sttModelCpp, timeoutMs: config.sttTimeoutMs,
        getSpeechToText: () => { try {
            return ctx.get('speechToText');
        }
        catch {
            return undefined;
        } },
    });
    let traceSink = config.traceEnabled
        ? new runtime.trace.TraceSink({ dir: stateDir, enabled: true, level: config.traceLevel, log: (level, message) => log(level, message) })
        : undefined;
    let recorder = config.recordInbound
        ? new runtime.record.InboundRecorder({ dir: stateDir, redact: config.inboxRedact, log: (level, message) => log(level, message) })
        : undefined;
    const host = ctx;
    const sessionTitle = runtime.chat.resolveSessionTitle(ctx);
    const bridge = new runtime.bridge.ChatBridge({
        config, log, policy, connection, media, transcriber,
        agents: ctx.agents,
        agentEvents: ctx,
        sessionEvents: ctx,
        sessions: ctx.sessions,
        ...(host.sessionPersistence !== undefined ? { sessionPersistence: host.sessionPersistence } : {}),
        ...(host.agentPresets !== undefined ? { agentPresets: host.agentPresets } : {}),
        ...(host.workspaceRegistry !== undefined ? { workspaceRegistry: host.workspaceRegistry } : {}),
        defaultModel: () => { try {
            return host.agentDefaultModel?.currentSelection();
        }
        catch {
            return undefined;
        } },
        ...(sessionTitle !== undefined ? { sessionTitle } : {}),
        hostReady: async () => {
            try {
                const loader = ctx.get('loader');
                await loader?.await();
            }
            catch (error) {
                log('debug', 'loader.await failed: ' + errorText(error));
            }
        },
        ...(traceSink !== undefined ? { traceSink } : {}),
        ...(recorder !== undefined ? { recorder } : {}),
    });
    let injectChannel = config.injectEnabled
        ? new runtime.inject.InjectChannel({
            dir: stateDir, dryRun: config.injectDryRun, intervalMs: config.injectIntervalMs,
            handleEvent: event => bridge.handleInbound(event, { injected: true }),
            trace: traceSink, log: (level, message) => log(level, message),
        })
        : undefined;
    bridge.attachInject(injectChannel);
    const services = bridge.services();
    const guardedApi = {
        get connected() { return connection.connected; },
        get selfId() { return connection.selfId; },
        callApi: (action, params) => bridge.call(action, params ?? {}),
    };
    const actionsHost = {
        llmCatalog: { listProviders: () => ctx.llm.listProviders(), listModels: provider => ctx.llm.listModels(provider) },
        ...(host.agentDefaultModel !== undefined ? { defaultModel: host.agentDefaultModel } : {}),
        ...(host.agentPresets !== undefined
            ? { agentPresets: { defaultId: host.agentPresets.defaultId, resolve: id => host.agentPresets.resolve(id) } }
            : {}),
        ...(host.workspaceRegistry !== undefined ? { workspaceRegistry: host.workspaceRegistry } : {}),
        ...(host.commands !== undefined ? { commands: host.commands } : {}),
        health: bridge.healthPort(),
        pluginInfo: () => ({ name: 'dsh-lingyu-bot', version: runtime.health.pluginVersion(), commit: runtime.health.pluginCommit() }),
        ...(host.sessionPersistence !== undefined ? { sessionPersistence: host.sessionPersistence } : {}),
        dshHome: dshHome(),
    };
    const actions = runtime.actions.createActions({
        config: config, registry: services.registry, turn: services.turn, outbound: services.outbound,
        connection: guardedApi, media: media, host: actionsHost, tails: services.tails,
        userQuestions: lazyUserQuestions(ctx), log, refForError: (chatId, detail) => bridge.refForError(chatId, detail),
    });
    bridge.attachActions({ ...actions, commands: runtime.actions.COMMAND_NAMES });
    const initiative = new runtime.initiative.InitiativeScheduler({
        config: () => config, chats: () => bridge.chatIds(), isBusy: chatId => bridge.chatBusy(chatId),
        lastMessageAt: chatId => bridge.lastMessageAtOf(chatId),
        inject: (chatId, text) => bridge.injectInitiative(chatId, text), log,
    });
    try {
        ctx.provide('lingyuBot', { activeTurns: () => bridge.activeTurns(), silentChats: () => bridge.silentChatList() });
    }
    catch (error) {
        log('debug', 'lingyuBot 服务登记失败: ' + errorText(error));
    }
    let started = false;
    const connectionOptions = () => {
        const reverse = reverseListenAddress(config.reverseUrl);
        return {
            mode: config.mode, host: reverse.host, port: reverse.port, url: config.url, accessToken: config.accessToken,
            reconnectMaxAttempts: config.reconnectMaxAttempts, callTimeoutMs: 30_000, selfId: config.botQQ, log,
        };
    };
    const mediaOptions = (dir) => ({
        dir, ttlHours: config.tempTtlHours, imageMaxSize: config.inboundImageMaxPx, maxBytes: config.inboundFileMaxBytes,
        allowPrivateHosts: config.allowPrivateHosts, fileRefRoots: config.fileRefRoots, allowCidrs: config.allowCidrs, log,
    });
    const transcriberOptions = () => ({
        enabled: config.sttEnabled, engine: config.sttEngine, command: config.sttCommand, args: config.sttArgs,
        model: config.sttModel, modelCpp: config.sttModelCpp, timeoutMs: config.sttTimeoutMs,
        getSpeechToText: () => { try {
            return ctx.get('speechToText');
        }
        catch {
            return undefined;
        } },
    });
    /** 设置热应用：不重载插件，原地换配置；连接/媒体/转写/记录/注入/跟踪换新参数或实例，其余刷新快照。 */
    const applyConfig = (nextSettings) => {
        try {
            const next = nextSettings;
            const nextMediaDir = resolveMediaDir(next.mediaDirEnabled === false ? '' : next.mediaDir);
            const nextStateDir = resolveStateDir(next.stateDir ?? '');
            const before = {
                mode: config.mode, url: config.url, reverseUrl: config.reverseUrl, accessToken: config.accessToken,
                reconnectMaxAttempts: config.reconnectMaxAttempts, botQQ: config.botQQ, stateDir: config.stateDir,
                traceEnabled: config.traceEnabled, traceLevel: config.traceLevel, recordInbound: config.recordInbound, inboxRedact: config.inboxRedact,
                injectEnabled: config.injectEnabled, injectDryRun: config.injectDryRun, injectIntervalMs: config.injectIntervalMs,
            };
            Object.assign(config, next, { mediaDir: nextMediaDir, stateDir: nextStateDir, botQQ: String(next.botQQ ?? '').trim(), url: String(next.url ?? '').trim() });
            policy.refresh(policyConfigFor(config));
            bridge.applyConfig(config);
            initiative.applyConfig();
            media.applyConfig(mediaOptions(nextMediaDir));
            transcriber.applyConfig(transcriberOptions());
            const connChanged = before.mode !== config.mode || before.url !== config.url || before.reverseUrl !== config.reverseUrl
                || before.accessToken !== config.accessToken || before.reconnectMaxAttempts !== config.reconnectMaxAttempts || before.botQQ !== config.botQQ;
            if (connChanged) {
                const reverseError = reverseListenUrlError(config.reverseUrl);
                if (reverseError !== undefined && reverseError !== '')
                    log('warn', 'reverseUrl 无效：' + reverseError + '；已回退默认监听地址 ' + DEFAULT_REVERSE_URL);
                connection.applyConfig(connectionOptions());
                if (started) {
                    void (async () => {
                        try {
                            await connection.stop();
                            connection.start();
                        }
                        catch (error) {
                            log('warn', '连接热重启失败: ' + errorText(error));
                        }
                    })();
                }
            }
            if (before.traceEnabled !== config.traceEnabled || before.traceLevel !== config.traceLevel || before.stateDir !== config.stateDir) {
                const oldSink = traceSink;
                traceSink = config.traceEnabled
                    ? new runtime.trace.TraceSink({ dir: nextStateDir, enabled: true, level: config.traceLevel, log: (level, message) => log(level, message) })
                    : undefined;
                bridge.setTraceSink(traceSink);
                if (oldSink !== undefined)
                    void oldSink.flush().catch(() => undefined);
            }
            if (before.recordInbound !== config.recordInbound || before.inboxRedact !== config.inboxRedact || before.stateDir !== config.stateDir) {
                const oldRecorder = recorder;
                recorder = config.recordInbound
                    ? new runtime.record.InboundRecorder({ dir: nextStateDir, redact: config.inboxRedact, log: (level, message) => log(level, message) })
                    : undefined;
                bridge.setRecorder(recorder);
                if (oldRecorder !== undefined)
                    void oldRecorder.flush().catch(() => undefined);
            }
            if (before.injectEnabled !== config.injectEnabled || before.injectDryRun !== config.injectDryRun
                || before.injectIntervalMs !== config.injectIntervalMs || before.stateDir !== config.stateDir) {
                const oldInject = injectChannel;
                injectChannel = config.injectEnabled
                    ? new runtime.inject.InjectChannel({
                        dir: nextStateDir, dryRun: config.injectDryRun, intervalMs: config.injectIntervalMs,
                        handleEvent: event => bridge.handleInbound(event, { injected: true }),
                        trace: traceSink, log: (level, message) => log(level, message),
                    })
                    : undefined;
                bridge.attachInject(injectChannel);
                void (async () => {
                    try {
                        await oldInject?.stop();
                    }
                    catch { /* 旧注入通道停止失败不影响新通道 */ }
                    if (started) {
                        try {
                            await injectChannel?.start();
                        }
                        catch (error) {
                            log('warn', '注入通道热启动失败: ' + errorText(error));
                        }
                    }
                })();
            }
            void runtime.platform.syncAndroidAccessibility({ enabled: config.androidAccessibilityEnabled, service: config.androidAccessibilityService, log })
                .catch(error => log('debug', '无障碍同步失败: ' + errorText(error)));
        }
        catch (error) {
            log('error', '设置热应用失败: ' + errorText(error));
        }
    };
    const offSettings = settingsStore.onChange(next => applyConfig(next));
    ctx.effect(async () => {
        const mountDetails = ' (mode=' + config.mode + ', media=' + mediaDir + ', admins=' + policy.config.adminUsers.length + ')';
        log('info', 'starting' + mountDetails);
        // 只接宿主删除会话事件（映射/绑定/可切回/退休由 registry 按 stat 确认日志已删后清，tails 由 bridge 清）；
        // 不接 workspace/session-archived，归档等仍保留映射。
        let stopSessionRemoved;
        const onSessionRemoved = (sessionId) => {
            if (typeof sessionId !== 'string' || sessionId.trim() === '')
                return;
            void bridge.handleSessionRemoved(sessionId).catch(error => log('warn', '会话删除清理失败 (' + sessionId + '): ' + errorText(error)));
        };
        try {
            await runtime.migrate.migrateLegacyDirs({ mediaDir, stateDir, log: (level, message) => log(level, message) });
            await bridge.start();
            const events = ctx;
            stopSessionRemoved = events.on('api-session/removed', onSessionRemoved, { global: true });
            connection.start();
            started = true;
            await injectChannel?.start();
            initiative.start();
        }
        catch (error) {
            log('error', '启动失败: ' + errorText(error));
            try {
                stopSessionRemoved?.();
            }
            catch { /* 退订失败不影响停止 */ }
            await injectChannel?.stop().catch(() => undefined);
            await bridge.stop();
            await connection.stop();
            throw error;
        }
        log('info', 'mounted' + mountDetails);
        return async () => {
            started = false;
            initiative.stop();
            offSettings();
            try {
                stopSessionRemoved?.();
            }
            catch { /* 退订失败不影响停止 */ }
            await injectChannel?.stop();
            await bridge.stop();
            await connection.stop();
        };
    }, 'dsh-lingyu-bot.lifecycle');
}
/** 离线回放入口：读 qq-inbox.jsonl（或旧 raw 录制）→ 隔离管线逐条重放 → 返回按 traceId 汇总的报告。 */
export async function replayInboxFile(options) {
    const { config, inboxFile, traceDir, limit, outFile, log } = options;
    const replayLog = log ?? ((level, message) => { if (level !== 'debug')
        console.log('[bot-replay] ' + message); });
    const policy = resolvePolicy(config);
    const createPipeline = runtime.bridge.createReplayPipelineFactory({ config, policy, log: replayLog });
    return runtime.replay.replayInbox({
        inboxFile, traceDir, createPipeline, log: replayLog,
        ...(limit !== undefined ? { limit } : {}), ...(outFile !== undefined ? { outFile } : {}),
    });
}
