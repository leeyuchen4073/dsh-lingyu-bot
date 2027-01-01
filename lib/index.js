/** Cordis 入口：配置、模块装配与启停。 */
import { describeError } from './shared/error.js';
import { biliToolEnabledOf, memberAllowedToolsOf, tiebaToolEnabledOf } from './config.js';
import { settingsStore } from './settings-store.js';
import { BILI_TOOL_SPECS, TIEBA_TOOL_SPECS } from './settings-meta.js';
import { registerBiliTools } from './social/bili/tools.js';
import { registerTiebaTools } from './social/tieba/tools.js';
let configModule;
try {
    configModule = await import('./config.js');
}
catch (error) {
    console.error('[bot] 挂载失败：peer 依赖解析失败或关键模块缺失 —— 部署需要完整的 @deepseek-ai/* 宿主包与依赖；原始错误：' + describeError(error));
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
const { DEFAULT_REVERSE_URL, defaultAssetDir, dshHome, resolveAssetDir, resolveMediaDir, resolveStateDir, reverseListenAddress, reverseListenUrlError, unknownConfigKeys, } = configModule;
let runtime;
try {
    const [connection, bridge, media, asr, platform, actions, chat, trace, record, inject, health, initiativeModule] = await Promise.all([
        import('./onebot/connection.js'), import('./bridge.js'), import('./media/index.js'), import('./asr/recognize.js'),
        import('./platform/index.js'), import('./actions/index.js'), import('./chat/index.js'),
        import('./host/trace.js'), import('./host/record.js'), import('./host/inject.js'), import('./host/health.js'),
        import('./initiative.js'),
    ]);
    runtime = { connection, bridge, media, asr, platform, actions, chat, trace, record, inject, health, initiative: initiativeModule };
}
catch (error) {
    console.error('[bot] 挂载失败：peer 依赖解析失败或关键模块缺失 —— 部署需要完整的 @deepseek-ai/* 宿主包与依赖；原始错误：' + describeError(error));
    throw error;
}
const LOG_LEVEL_RANK = { debug: 0, info: 1, warn: 2, error: 3 };
const ENV = (key) => process.env[key] ?? '';
function policyConfigFor(config) {
    const envAdmins = ENV('ONEBOT_ALLOWED_USERS').split(',').map(value => value.trim()).filter(value => value !== '');
    const adminUsers = [...new Set([...config.adminUsers, ...envAdmins])];
    const allowAllUsers = config.allowAllUsers || ENV('ONEBOT_ALLOW_ALL_USERS').toLowerCase() === 'true';
    return {
        allowFrom: config.allowFrom, groupAllowFrom: config.groupAllowFrom,
        adminUsers, allowAllUsers,
        allowAllGroups: config.allowAllGroups, memberAllowedTools: memberAllowedToolsOf(config),
        wakeNamesAdmin: config.wakeNamesAdmin, wakeNamesMember: config.wakeNamesMember, autoSteerPolicy: config.autoSteerPolicy,
    };
}
function resolvePolicy(config) {
    return runtime.chat.createChatPolicy(policyConfigFor(config));
}
export function resolveSessionTitle(ctx) {
    try {
        const host = ctx;
        const service = typeof host.get === 'function' ? host.get('sessionTitle') : host.sessionTitle;
        return (service ?? undefined);
    }
    catch {
        return undefined;
    }
}
function lazyUserQuestions(ctx) {
    const resolve = () => runtime.actions.resolveUserQuestions(ctx);
    const proxy = {
        ask: async (request) => {
            const service = resolve();
            if (service === undefined || service.ask === undefined)
                throw new Error('宿主 userQuestions 不支持 ask');
            return service.ask(request);
        },
        askTimed: async (request, callId, timeoutMs) => {
            const service = resolve();
            return service === undefined ? { pending: true, callId } : service.askTimed(request, callId, timeoutMs);
        },
        answer: async (agent, callId, payload) => {
            const service = resolve();
            return service === undefined ? false : service.answer(agent, callId, payload);
        },
    };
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
    try {
        configModule.ensureDefaultPromptFiles();
    }
    catch { /* 建不了不影响启动 */ }
    const config = settingsStore.read();
    if (config.mode === 'reverse' && String(config.accessToken ?? '') === '') {
        throw new Error('reverse 模式必须填 accessToken，现在是空的：插件不会启动（避免「显示已启用却没在监听」）。要么填 token，要么把连接模式切回 forward');
    }
    const mediaDir = resolveMediaDir(config.mediaDirEnabled === false ? '' : config.mediaDir);
    const stateDir = resolveStateDir(config.stateDir ?? '');
    const assetDir = config.assetDirEnabled === true ? resolveAssetDir(config.assetDir ?? '') : defaultAssetDir();
    Object.assign(config, {
        mediaDir, stateDir, assetDir,
        botQQ: String(config.botQQ ?? '').trim(),
        url: String(config.url ?? '').trim(),
    });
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
    };
    const unknownKeys = unknownConfigKeys(settingsStore.readRaw());
    if (unknownKeys.length > 0)
        log('warn', 'settings.json 里有不认识的键（已忽略，不影响启动）：' + unknownKeys.join(', ') + '。拼错或已改名？');
    const policy = resolvePolicy(config);
    const reverseError = reverseListenUrlError(config.reverseUrl);
    if (reverseError !== undefined && reverseError !== '')
        log('warn', 'reverseUrl 无效：' + reverseError + '；已回退默认监听地址 ' + DEFAULT_REVERSE_URL);
    void runtime.platform.syncAndroidAccessibility({ enabled: config.androidAccessibilityEnabled, service: config.androidAccessibilityService, log })
        .catch(error => log('debug', '无障碍同步失败: ' + describeError(error)));
    if (config.workspacePath === '')
        log('warn', '未配置 workspacePath：QQ 会话默认目录将用宿主默认工作区（拿不到就落到宿主进程工作目录 ' + process.cwd() + '），建议在配置中设置 workspacePath');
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
    const connection = new runtime.connection.OneBotConnection(connectionOptions());
    const media = new runtime.media.MediaStore(mediaOptions(mediaDir));
    const transcriber = new runtime.asr.Transcriber(transcriberOptions());
    const makeTraceSink = () => config.traceEnabled
        ? new runtime.trace.TraceSink({ dir: stateDir, enabled: true, level: config.traceLevel, log })
        : undefined;
    const makeRecorder = () => config.recordInbound
        ? new runtime.record.InboundRecorder({ dir: stateDir, redact: config.inboxRedact, log })
        : undefined;
    let traceSink = makeTraceSink();
    let recorder = makeRecorder();
    const host = ctx;
    const attachments = (() => { try {
        return ctx.get('attachments');
    }
    catch {
        return undefined;
    } })();
    const biliToolsOptions = () => ({
        stateDir: () => resolveStateDir(String(settingsStore.read().stateDir ?? '')),
        getAttachments: () => { try {
            return ctx.get('attachments');
        }
        catch {
            return undefined;
        } },
        log,
        enabled: (tool) => biliToolEnabledOf(config, tool),
    });
    let biliToolsCleanup = registerBiliTools(ctx, biliToolsOptions());
    ctx.effect(() => () => { biliToolsCleanup(); }, 'dsh-lingyu-bot.bili-tools');
    const tiebaToolsOptions = () => ({
        stateDir: () => resolveStateDir(String(settingsStore.read().stateDir ?? '')),
        log,
        enabled: (tool) => tiebaToolEnabledOf(config, tool),
    });
    let tiebaToolsCleanup = registerTiebaTools(ctx, tiebaToolsOptions());
    ctx.effect(() => () => { tiebaToolsCleanup(); }, 'dsh-lingyu-bot.tieba-tools');
    const llm = (() => { try {
        return ctx.get('llm');
    }
    catch {
        return undefined;
    } })();
    let notifyTurnSettled;
    let notifyInitiativeCommand;
    const bridge = new runtime.bridge.ChatBridge({
        config, log, policy, connection, media, transcriber,
        ...(attachments !== undefined ? { attachments } : {}),
        ...(llm !== undefined ? { llm } : {}),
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
        get sessionTitle() { return resolveSessionTitle(ctx); },
        hostReady: async () => {
            try {
                const loader = ctx.get('loader');
                await loader?.await();
            }
            catch (error) {
                log('debug', 'loader.await failed: ' + describeError(error));
            }
        },
        ...(traceSink !== undefined ? { traceSink } : {}),
        ...(recorder !== undefined ? { recorder } : {}),
        historyDir: configModule.defaultHistoryDir(),
        onTurnSettled: chatId => notifyTurnSettled?.(chatId),
        onInitiativeCommand: (chatId, command) => notifyInitiativeCommand?.(chatId, command),
    });
    const makeInject = () => config.injectEnabled
        ? new runtime.inject.InjectChannel({
            dir: stateDir, dryRun: config.injectDryRun,
            handleEvent: event => bridge.handleInbound(event, { injected: true }),
            trace: traceSink, log,
        })
        : undefined;
    let injectChannel = makeInject();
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
        get permissionPresets() {
            let service;
            try {
                service = ctx.get('permissionPresets');
            }
            catch {
                return undefined;
            }
            if (service === undefined)
                return undefined;
            return {
                catalog: () => service.catalog(),
                current: (agent) => service.current(agent.session),
                set: (agent, name) => service.set(agent.session, name),
            };
        },
        health: bridge.healthPort(),
        pluginInfo: () => ({ name: 'dsh-lingyu-bot', version: runtime.health.pluginVersion(), commit: runtime.health.pluginCommit() }),
        dshHome: dshHome(),
    };
    const actions = runtime.actions.createActions({
        config: config, registry: services.registry, turn: services.turn, outbound: services.outbound,
        connection: guardedApi, media: media, host: actionsHost, tails: services.tails, history: services.history, replyMids: services.replyMids,
        userQuestions: lazyUserQuestions(ctx), injectAgent: (event, trusted) => bridge.handleInbound(event, { injected: true, trusted: trusted === true, agent: true }),
        sessionInject: (chatId, sessionId, text, nickname, userId, trusted, sourceSessionId) => bridge.injectSession(chatId, sessionId, text, nickname, userId, trusted === true, sourceSessionId),
        log, refForError: (chatId, detail) => bridge.refForError(chatId, detail),
        onSilentChanged: chatId => services.inbound.refreshSilentBacklog(chatId),
    });
    bridge.attachActions(actions);
    const initiative = new runtime.initiative.InitiativeScheduler({
        config: () => ({ ...config, adminUsers: [...policy.config.adminUsers] }), chats: () => bridge.chatIds(), isBusy: chatId => bridge.chatBusy(chatId),
        isSilent: chatId => {
            const until = services.registry.getSettings(chatId).silentUntil;
            return typeof until === 'number' && until > Date.now();
        },
        lastOutboundAt: chatId => bridge.lastOutboundAtOf(chatId),
        lastOutboundText: chatId => bridge.lastOutboundTextOf(chatId),
        inject: (chatId, text) => bridge.injectInitiative(chatId, text), log,
    });
    notifyTurnSettled = chatId => initiative.noteTurnSettled(chatId);
    notifyInitiativeCommand = (chatId, command) => initiative.setDirective(chatId, command.kind, command.delayMs);
    try {
        ctx.provide('lingyuBot', { activeTurns: () => bridge.activeTurns(), silentChats: () => bridge.silentChatList(), sessionBadges: () => bridge.sessionBadges(), get connected() { return connection.connected; } });
    }
    catch (error) {
        log('debug', 'lingyuBot 服务登记失败: ' + describeError(error));
    }
    let started = false;
    const biliToolsSignature = (value) => [value.biliToolsEnabled === true ? '1' : '0', ...BILI_TOOL_SPECS.map(spec => (value[spec.key] === undefined ? !spec.defaultOff : value[spec.key]) ? '1' : '0')].join('');
    const tiebaToolsSignature = (value) => [value.tiebaToolsEnabled === true ? '1' : '0', ...TIEBA_TOOL_SPECS.map(spec => value[spec.key] === false ? '0' : '1')].join('');
    const applyConfig = (nextSettings) => {
        try {
            const next = nextSettings;
            const nextMediaDir = resolveMediaDir(next.mediaDirEnabled === false ? '' : next.mediaDir);
            const nextAssetDir = next.assetDirEnabled === true ? resolveAssetDir(next.assetDir ?? '') : defaultAssetDir();
            const beforeBiliTools = biliToolsSignature(config);
            const beforeTiebaTools = tiebaToolsSignature(config);
            const before = {
                mode: config.mode, url: config.url, reverseUrl: config.reverseUrl, accessToken: config.accessToken,
                reconnectMaxAttempts: config.reconnectMaxAttempts, botQQ: config.botQQ,
                traceEnabled: config.traceEnabled, traceLevel: config.traceLevel, recordInbound: config.recordInbound, inboxRedact: config.inboxRedact,
                injectEnabled: config.injectEnabled, injectDryRun: config.injectDryRun,
            };
            Object.assign(config, next, { mediaDir: nextMediaDir, assetDir: nextAssetDir, stateDir: config.stateDir, botQQ: String(next.botQQ ?? '').trim(), url: String(next.url ?? '').trim() });
            policy.refresh(policyConfigFor(config));
            if (beforeBiliTools !== biliToolsSignature(config)) {
                try {
                    biliToolsCleanup();
                }
                catch (error) {
                    log('warn', 'B站工具卸载失败: ' + describeError(error));
                }
                biliToolsCleanup = registerBiliTools(ctx, biliToolsOptions());
            }
            if (beforeTiebaTools !== tiebaToolsSignature(config)) {
                try {
                    tiebaToolsCleanup();
                }
                catch (error) {
                    log('warn', '贴吧工具卸载失败: ' + describeError(error));
                }
                tiebaToolsCleanup = registerTiebaTools(ctx, tiebaToolsOptions());
            }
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
                            log('warn', '连接热重启失败: ' + describeError(error));
                        }
                    })();
                }
            }
            if (before.traceEnabled !== config.traceEnabled || before.traceLevel !== config.traceLevel) {
                const oldSink = traceSink;
                traceSink = makeTraceSink();
                bridge.setTraceSink(traceSink);
                injectChannel?.setTrace(traceSink);
                if (oldSink !== undefined)
                    void oldSink.flush().catch(() => undefined);
            }
            if (before.recordInbound !== config.recordInbound || before.inboxRedact !== config.inboxRedact) {
                const oldRecorder = recorder;
                recorder = makeRecorder();
                bridge.setRecorder(recorder);
                if (oldRecorder !== undefined)
                    void oldRecorder.flush().catch(() => undefined);
            }
            if (before.injectEnabled !== config.injectEnabled || before.injectDryRun !== config.injectDryRun) {
                const oldInject = injectChannel;
                injectChannel = makeInject();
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
                            log('warn', '注入通道热启动失败: ' + describeError(error));
                        }
                    }
                })();
            }
        }
        catch (error) {
            log('error', '设置热应用失败: ' + describeError(error));
        }
    };
    const offSettings = settingsStore.onChange(next => applyConfig(next));
    const emitStartup = (reason, ms) => {
        if (traceSink === undefined || !traceSink.enabled)
            return;
        traceSink.emit({ traceId: runtime.trace.newTraceId(traceSink.now()), stage: 'startup', ok: true, reason, ...(ms !== undefined ? { ms } : {}), data: { mode: config.mode } });
    };
    ctx.effect(async () => {
        const startedAt = Date.now();
        const mountDetails = ' (mode=' + config.mode + ', media=' + mediaDir + ', admins=' + policy.config.adminUsers.length + ')';
        emitStartup('开始启动');
        log('info', 'starting' + mountDetails);
        let stopSessionRemoved;
        const onSessionRemoved = (sessionId) => {
            if (typeof sessionId !== 'string' || sessionId.trim() === '')
                return;
            void bridge.handleSessionRemoved(sessionId).catch(error => log('warn', '会话删除清理失败 (' + sessionId + '): ' + describeError(error)));
        };
        try {
            await bridge.start();
            const events = ctx;
            stopSessionRemoved = events.on('api-session/removed', onSessionRemoved, { global: true });
            connection.start();
            started = true;
            await injectChannel?.start();
            initiative.start();
        }
        catch (error) {
            log('error', '启动失败: ' + describeError(error));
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
        emitStartup('挂载完成', Date.now() - startedAt);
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
