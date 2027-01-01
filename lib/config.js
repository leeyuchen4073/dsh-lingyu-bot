import { T2I_SPLIT_CHARS_DEFAULT, T2I_SPLIT_TOLERANCE_DEFAULT } from './t2i/render.js';
import z from '@deepseek-ai/schemastery';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { DEFAULT_NAPCAT_API_ALLOW } from './onebot/napcat.js';
import { BILI_TOOL_SPECS, DEFAULT_NAPCAT_WEBUI_URL, SETTINGS_FIELDS, SETTINGS_GROUPS, TIEBA_TOOL_SPECS, TOOL_SPECS } from './settings-meta.js';
const MEMBER_TOOL_SWITCHES = TOOL_SPECS.map(spec => ({ tool: spec.tool, key: spec.memberKey, on: true }));
/** 默认受限用户可用工具（16 个全部开启，含合并转发、临时免打扰、注入）。 */
export const DEFAULT_MEMBER_ALLOWED_TOOLS = MEMBER_TOOL_SWITCHES.filter(item => item.on).map(item => item.tool);
/** 参与受限用户开关的 16 个 qq_* 工具。 */
export const ALL_MEMBER_TOOL_NAMES = MEMBER_TOOL_SWITCHES.map(item => item.tool);
export function memberAllowedToolsOf(config) {
    const out = [];
    for (const item of MEMBER_TOOL_SWITCHES) {
        const value = config[item.key];
        if (value === undefined ? item.on : value === true)
            out.push(item.tool);
    }
    return out;
}
/** 工具总开关（全局）：qq_send_segments 复用既有 segments.enabled，其余各一个布尔。 */
export const TOOL_SWITCHES = [
    ...TOOL_SPECS.map(spec => ({ tool: spec.tool, key: spec.globalKey, on: 'globalOn' in spec ? spec.globalOn : true })),
    { tool: 'qq_cmd', key: 'toolCmd', on: true },
];
const AFTER_SEGMENT_SWITCH_KEYS = new Set(['toolPoke', 'toolGroupHistory', 'toolHistorySearch', 'toolReact', 'toolRecall', 'toolSendForward', 'toolSilent', 'toolInject']);
/** 工具总开关当前是否开启（未配置字段按默认；qq_send_segments 读 segments.enabled）。 */
const BILI_TOOL_KEYS = new Map(BILI_TOOL_SPECS.map(spec => [spec.tool, { key: spec.key, defaultOn: !spec.defaultOff }]));
/** B站工具当前是否注册：总开关关掉全部不注册；总开关打开时按各工具开关（未配置按工具默认）。 */
export function biliToolEnabledOf(config, tool) {
    if (config.biliToolsEnabled !== true)
        return false;
    const meta = BILI_TOOL_KEYS.get(tool);
    if (meta === undefined)
        return false;
    const value = config[meta.key];
    return value === undefined ? meta.defaultOn : value === true;
}
const TIEBA_TOOL_KEYS = new Map(TIEBA_TOOL_SPECS.map(spec => [spec.tool, spec.key]));
/** 贴吧工具当前是否注册：总开关关掉全部不注册；总开关打开时按各工具开关（未配置按默认开）。 */
export function tiebaToolEnabledOf(config, tool) {
    if (config.tiebaToolsEnabled !== true)
        return false;
    const key = TIEBA_TOOL_KEYS.get(tool);
    if (key === undefined)
        return false;
    const value = config[key];
    return value === undefined ? true : value === true;
}
export function toolEnabledOf(config, tool) {
    const item = TOOL_SWITCHES.find(entry => entry.tool === tool);
    if (item === undefined)
        return true;
    if (item.key === 'segments.enabled')
        return config.segments?.enabled === true;
    const value = config[item.key];
    return value === undefined ? item.on : value === true;
}
const ENV = (name) => process.env[name] ?? '';
function homeDir() {
    return ENV('HOME') || (homedir() || '/tmp');
}
function expandPath(raw, fallback) {
    const value = raw.trim();
    if (value === '' || value === '~')
        return fallback;
    if (value.indexOf('~/') === 0)
        return join(homeDir(), value.slice(2));
    if (value.indexOf('$DSH_HOME/') === 0)
        return join(dshHome(), value.slice('$DSH_HOME/'.length));
    return value;
}
export function resolveMediaDir(raw) {
    return expandPath(raw, defaultMediaDir());
}
export function resolveAssetDir(raw) {
    return expandPath(raw, defaultAssetDir());
}
export function defaultPluginRoot() {
    return join(dshHome(), 'lingyu-bot');
}
export function defaultMediaDir() {
    return join(defaultPluginRoot(), 'media');
}
export function defaultAssetDir() {
    return join(defaultPluginRoot(), 'stickers');
}
export function defaultStateDir() {
    return join(defaultPluginRoot(), 'data');
}
export function ensureDefaultPromptFiles() {
    const defaults = settingsDefaults();
    for (const key of ['dmPromptFile', 'groupPromptFile']) {
        const list = defaults[key];
        if (!Array.isArray(list))
            continue;
        for (const raw of list) {
            if (typeof raw !== 'string' || raw.trim() === '')
                continue;
            const path = expandPath(raw.trim(), raw.trim());
            if (existsSync(path))
                continue;
            try {
                mkdirSync(dirname(path), { recursive: true });
                writeFileSync(path, '', { mode: 0o600 });
            }
            catch { /* 建不了不影响启动 */ }
        }
    }
}
export function defaultHistoryDir() {
    return join(defaultPluginRoot(), 'history');
}
export function resolveStateDir(raw) {
    return expandPath(raw, defaultStateDir());
}
export function dshHome() {
    return ENV('DSH_HOME') || join(homedir() || '/tmp', '.dsh');
}
const INBOUND_IMAGE_MAX_PX = 2048;
const OUTBOUND_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
const INBOUND_FILE_MAX_BYTES = 20 * 1024 * 1024;
const VOICE_MAX_BYTES = 15 * 1024 * 1024;
const MEDIA_MAX_BYTES = 20 * 1024 * 1024;
/** 反向 WS 默认监听地址（与旧默认 host 127.0.0.1 + port 8643 等价）。 */
export const DEFAULT_REVERSE_URL = 'ws://127.0.0.1:8643';
const DEFAULT_REVERSE_HOST = '127.0.0.1';
const DEFAULT_REVERSE_PORT = 8643;
/** 解析反向 WS 监听地址（只收 ws://host:port，IPv6 用 [::1]）；非法返回 { error }，永不抛错。 */
function parseReverseListenUrl(raw) {
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (text === '')
        return { error: '必须是 ws://host:port 形式的地址' };
    const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//.exec(text);
    if (scheme === null)
        return { error: '必须是 ws://host:port 形式的地址' };
    if (scheme[1].toLowerCase() !== 'ws')
        return { error: '只支持 ws:// 协议（不支持 wss:// 等）' };
    const rest = text.slice(scheme[0].length);
    if (rest.includes('@'))
        return { error: '不支持用户名/密码' };
    const authority = rest.split(/[/?#]/, 1)[0] ?? '';
    if (authority === '')
        return { error: '缺少主机地址' };
    let host = '';
    let portText = '';
    let bracketed = false;
    if (authority.startsWith('[')) {
        bracketed = true;
        const close = authority.indexOf(']');
        if (close < 0)
            return { error: 'IPv6 地址缺少右方括号（如 ws://[::1]:8643）' };
        host = authority.slice(1, close);
        const tail = authority.slice(close + 1);
        if (tail === '')
            return { error: '必须带端口' };
        if (!tail.startsWith(':'))
            return { error: '主机地址不合法' };
        portText = tail.slice(1);
    }
    else {
        const colon = authority.lastIndexOf(':');
        if (colon < 0)
            return { error: '必须带端口' };
        host = authority.slice(0, colon);
        portText = authority.slice(colon + 1);
        if (host === '')
            return { error: '缺少主机地址' };
        if (host.includes(':'))
            return { error: `IPv6 地址需用方括号包裹（如 ws://[::1]:8643）` };
        if (!/^[A-Za-z0-9._-]+$/.test(host))
            return { error: '主机地址不合法' };
    }
    if (host === '')
        return { error: '缺少主机地址' };
    if (bracketed && (!host.includes(':') || !/^[0-9a-fA-F:.]+$/.test(host)))
        return { error: `IPv6 地址不合法（如 ws://[::1]:8643）` };
    if (portText === '')
        return { error: '必须带端口' };
    if (!/^\d+$/.test(portText))
        return { error: '端口必须是 0–65535 的数字' };
    const port = Number(portText);
    if (!Number.isInteger(port) || port < 0 || port > 65535)
        return { error: '端口必须是 0–65535 的数字' };
    return { host, port };
}
/** 校验反向 WS 监听地址；合法返回 undefined，非法返回中文原因（不抛错）。 */
export function reverseListenUrlError(raw) {
    const parsed = parseReverseListenUrl(raw);
    return 'error' in parsed ? parsed.error : undefined;
}
/** 解析反向 WS 监听 host/port；无效（含空串/非字符串）回退默认 127.0.0.1:8643，永不抛错。 */
export function reverseListenAddress(raw) {
    const parsed = parseReverseListenUrl(raw);
    return 'error' in parsed ? { host: DEFAULT_REVERSE_HOST, port: DEFAULT_REVERSE_PORT } : parsed;
}
/** 校验正向 WS 连接地址（ws:// 或 wss://，端口可省略）；合法返回 undefined，非法返回中文原因。 */
export function forwardUrlError(raw) {
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (text === '')
        return '必须是 ws:// 或 wss:// 地址（如 ws://127.0.0.1:3001）';
    let url;
    try {
        url = new URL(text);
    }
    catch {
        return '必须是 ws:// 或 wss:// 地址（如 ws://127.0.0.1:3001）';
    }
    if (url.protocol !== 'ws:' && url.protocol !== 'wss:')
        return '只支持 ws:// 或 wss:// 协议';
    if (url.hostname === '')
        return '缺少主机地址';
    if (url.username !== '' || url.password !== '')
        return '不支持用户名/密码';
    return undefined;
}
export function unknownConfigKeys(config) {
    if (config === null || typeof config !== 'object' || Array.isArray(config))
        return [];
    const dict = Config.dict ?? {};
    const known = new Set(Object.keys(dict));
    return Object.keys(config).filter(key => !known.has(key)).sort();
}
function withDesc(key, node) {
    const desc = SETTINGS_FIELDS[key]?.desc;
    return desc === undefined ? node : node.description?.(desc) ?? node;
}
const toolSwitchSchemaFields = (items) => Object.fromEntries(items.map(item => [item.key, withDesc(item.key, z.boolean().default(item.on))]));
export const Config = z.object({
    settingsEntry: withDesc('settingsEntry', z.union([z.const('all'), z.const('sidebar'), z.const('settings')]).default('all')),
    biliToolsEnabled: withDesc('biliToolsEnabled', z.boolean().default(false)),
    ...Object.fromEntries(BILI_TOOL_SPECS.map(spec => [spec.key, withDesc(spec.key, z.boolean().default(!spec.defaultOff))])),
    tiebaToolsEnabled: withDesc('tiebaToolsEnabled', z.boolean().default(false)),
    ...Object.fromEntries(TIEBA_TOOL_SPECS.map(spec => [spec.key, withDesc(spec.key, z.boolean().default(true))])),
    mode: withDesc('mode', z.union([z.const('forward'), z.const('reverse')]).default('forward')),
    url: withDesc('url', z.string().default('ws://127.0.0.1:3001')),
    reverseUrl: withDesc('reverseUrl', z.string().default(DEFAULT_REVERSE_URL)),
    accessToken: withDesc('accessToken', z.string().role('secret').default('')),
    botQQ: withDesc('botQQ', z.string().default('')),
    napcatUrl: withDesc('napcatUrl', z.string().default(DEFAULT_NAPCAT_WEBUI_URL)),
    napcatToken: withDesc('napcatToken', z.string().role('secret').default('')),
    allowPrivateHosts: withDesc('allowPrivateHosts', z.boolean().default(true)),
    adminUsers: withDesc('adminUsers', z.array(z.string()).default([])),
    rateLimitPerMinute: withDesc('rateLimitPerMinute', z.number().default(30)),
    deferredTimeoutMs: withDesc('deferredTimeoutMs', z.number().default(600_000)),
    initiativeEnabled: withDesc('initiativeEnabled', z.boolean().default(true)),
    initiativeFollowPrivate: withDesc('initiativeFollowPrivate', z.boolean().default(true)),
    initiativeChatIds: withDesc('initiativeChatIds', z.string().default('')),
    initiativeCooldownMinMinutes: withDesc('initiativeCooldownMinMinutes', z.number().default(10)),
    initiativeCooldownMaxMinutes: withDesc('initiativeCooldownMaxMinutes', z.number().default(60)),
    initiativeQuietStart: withDesc('initiativeQuietStart', z.number().default(23)),
    initiativeQuietEnd: withDesc('initiativeQuietEnd', z.number().default(8)),
    initiativeText: withDesc('initiativeText', z.string().default('')),
    allowAllUsers: withDesc('allowAllUsers', z.boolean().default(true)),
    allowFrom: withDesc('allowFrom', z.array(z.string()).default([])),
    dmPromptMode: withDesc('dmPromptMode', z.union([z.const('scan'), z.const('paths')]).default('paths')),
    dmPromptFile: withDesc('dmPromptFile', z.array(z.string()).default(['~/.dsh/lingyu-bot/prompts/dm.md'])),
    dmPromptDirs: withDesc('dmPromptDirs', z.array(z.string()).default([])),
    allowAllGroups: withDesc('allowAllGroups', z.boolean().default(false)),
    groupAllowFrom: withDesc('groupAllowFrom', z.array(z.string()).default([])),
    groupPromptMode: withDesc('groupPromptMode', z.union([z.const('scan'), z.const('paths')]).default('paths')),
    groupPromptFile: withDesc('groupPromptFile', z.array(z.string()).default(['~/.dsh/lingyu-bot/prompts/group.md'])),
    groupPromptDirs: withDesc('groupPromptDirs', z.array(z.string()).default([])),
    wakeNamesAdmin: withDesc('wakeNamesAdmin', z.array(z.string()).default([])),
    wakeNamesMember: withDesc('wakeNamesMember', z.array(z.string()).default([])),
    bystanderEnabled: withDesc('bystanderEnabled', z.boolean().default(false)),
    bystanderCapacity: withDesc('bystanderCapacity', z.number().default(50)),
    bystanderCooldownMinutes: withDesc('bystanderCooldownMinutes', z.number().default(45)),
    bystanderDailyLimit: withDesc('bystanderDailyLimit', z.number().default(20)),
    bystanderTopics: withDesc('bystanderTopics', z.array(z.string()).default([])),
    replyCountsAsMention: withDesc('replyCountsAsMention', z.boolean().default(false)),
    requireMention: withDesc('requireMention', z.boolean().default(false)),
    atAllCountsAsMention: withDesc('atAllCountsAsMention', z.boolean().default(false)),
    reactionOnMention: withDesc('reactionOnMention', z.boolean().default(false)),
    reactionEmoji: withDesc('reactionEmoji', z.number().default(178)),
    firstMessageAsUser: withDesc('firstMessageAsUser', z.boolean().default(true)),
    titleSyncEnabled: withDesc('titleSyncEnabled', z.boolean().default(true)),
    newSessionGreeting: withDesc('newSessionGreeting', z.boolean().default(true)),
    chatTailsEnabled: withDesc('chatTailsEnabled', z.boolean().default(true)),
    chatTailsMaxMessages: withDesc('chatTailsMaxMessages', z.number().min(1).max(50).default(8)),
    chatIdleEvictDays: withDesc('chatIdleEvictDays', z.number().default(0)),
    agentPreset: withDesc('agentPreset', z.string().default('')),
    agentPresetGroup: withDesc('agentPresetGroup', z.string().default('')),
    workspacePath: withDesc('workspacePath', z.string().default('')),
    groupWorkspacePath: withDesc('groupWorkspacePath', z.string().default('')),
    promptStyle: withDesc('promptStyle', z.union([z.const('tag'), z.const('plain')]).default('tag')),
    notices: z.object({
        steerAccepted: z.union([z.boolean(), z.string()]).default(false)
            .description('steer 模式下补充指令受理后的自动回执文案：false=不发自动回执；true/缺省=默认文案；非空 string=自定义文案（/steer 命令确认同样改用，false 时不影响命令确认）；空串=不发'),
        queue: z.union([z.boolean(), z.string()]).default(false)
            .description('消息排队提示文案（每个运行回合至多一条）：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        newSession: z.union([z.boolean(), z.string()]).default(false)
            .description('/new 后的提示文案：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        answerAccepted: z.union([z.boolean(), z.string()]).default(true)
            .description('问题回答回执（💯 已提交回答）文案：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        approvalAccepted: z.union([z.boolean(), z.string()]).default(true)
            .description('权限审批回执（💘 已放行 / 已拒绝）文案：false=不发；true/缺省=按结果发默认文案；非空 string=自定义文案；空串=不发'),
        rateLimited: z.union([z.boolean(), z.string()]).default(true)
            .description('消息太频繁频控提示文案（每窗口至多一条）：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        deferredTimeout: z.union([z.boolean(), z.string()]).default(true)
            .description('等待模型回复超时提示文案：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
    }).default({})
        .description('自动回执开关/自定义文案集合'),
    sendErrorNotice: withDesc('sendErrorNotice', z.boolean().default(false)),
    bubblesEnabled: withDesc('bubblesEnabled', z.boolean().default(true)),
    bubbleGapBaseMs: withDesc('bubbleGapBaseMs', z.number().min(1).max(2000).default(150)),
    bubbleGapJitter: withDesc('bubbleGapJitter', z.number().min(0).max(1).default(0.25)),
    bubbleGapMinMs: withDesc('bubbleGapMinMs', z.number().min(0).max(60000).default(400)),
    bubbleGapMaxMs: withDesc('bubbleGapMaxMs', z.number().min(0).max(60000).default(6000)),
    hostTurnSilent: withDesc('hostTurnSilent', z.boolean().default(false)),
    outboundDefenseEnabled: withDesc('outboundDefenseEnabled', z.boolean().default(true)),
    asideOnlySilentEnabled: withDesc('asideOnlySilentEnabled', z.boolean().default(true)),
    inboxQueueEnabled: withDesc('inboxQueueEnabled', z.boolean().default(true)),
    inboundMergeEnabled: withDesc('inboundMergeEnabled', z.boolean().default(false)),
    inboxQueueDelayMs: withDesc('inboxQueueDelayMs', z.number().default(600)),
    inboxQueueMaxWaitMs: withDesc('inboxQueueMaxWaitMs', z.number().default(3000)),
    interimMessages: withDesc('interimMessages', z.boolean().default(true)),
    interimRecall: withDesc('interimRecall', z.boolean().default(false)),
    interimRecallMs: withDesc('interimRecallMs', z.number().default(90_000)),
    ignoreSelf: withDesc('ignoreSelf', z.boolean().default(true)),
    unknownCommand: withDesc('unknownCommand', z.union([z.const('intercept'), z.const('passthrough')]).default('passthrough')),
    newMessagePolicy: withDesc('newMessagePolicy', z.union([z.const('queue'), z.const('steer')]).default('steer')),
    autoSteerPolicy: withDesc('autoSteerPolicy', z.union([z.const('admin'), z.const('all')]).default('admin')),
    assetDirEnabled: withDesc('assetDirEnabled', z.boolean().default(true)),
    assetDir: withDesc('assetDir', z.string().default('~/.dsh/lingyu-bot/stickers')),
    gifFramesEnabled: withDesc('gifFramesEnabled', z.boolean().default(true)),
    gifFramesColumns: withDesc('gifFramesColumns', z.number().default(2)),
    gifFramesRows: withDesc('gifFramesRows', z.number().default(3)),
    sttEnabled: withDesc('sttEnabled', z.boolean().default(true)),
    sttEngine: withDesc('sttEngine', z.union([z.const('auto'), z.const('openai'), z.const('whisper-cpp'), z.const('custom'), z.const('dsh')]).default('auto')),
    sttCommand: withDesc('sttCommand', z.string().default('')),
    sttArgs: withDesc('sttArgs', z.array(z.string()).default([])),
    sttModel: withDesc('sttModel', z.string().default('small')),
    sttModelCpp: withDesc('sttModelCpp', z.string().default('small')),
    textImageEnabled: withDesc('textImageEnabled', z.boolean().default(true)),
    textImageThreshold: withDesc('textImageThreshold', z.number().default(500)),
    cardFooter: withDesc('cardFooter', z.string().default('')),
    textImageMaxChars: withDesc('textImageMaxChars', z.number().default(T2I_SPLIT_CHARS_DEFAULT)),
    textImageCharTolerance: withDesc('textImageCharTolerance', z.number().default(T2I_SPLIT_TOLERANCE_DEFAULT)),
    cardStatusBarColor: withDesc('cardStatusBarColor', z.string().default('#f7f7f7')),
    cardBackgroundColor: withDesc('cardBackgroundColor', z.string().default('#faf7ef')),
    fontFiles: withDesc('fontFiles', z.array(z.string()).default([])),
    fontFamilies: withDesc('fontFamilies', z.array(z.string()).default([])),
    outboundImageMaxBytes: withDesc('outboundImageMaxBytes', z.number().default(OUTBOUND_IMAGE_MAX_BYTES)),
    inboundImageMaxPx: withDesc('inboundImageMaxPx', z.number().default(INBOUND_IMAGE_MAX_PX)),
    maxVoiceBytes: withDesc('maxVoiceBytes', z.number().default(VOICE_MAX_BYTES)),
    inboundFileMaxBytes: withDesc('inboundFileMaxBytes', z.number().default(INBOUND_FILE_MAX_BYTES)),
    maxFileBytes: withDesc('maxFileBytes', z.number().default(MEDIA_MAX_BYTES)),
    ...toolSwitchSchemaFields(MEMBER_TOOL_SWITCHES),
    memberNapcatActions: withDesc('memberNapcatActions', z.array(z.string()).default(['delete_msg', 'get_forward_msg'])),
    ...toolSwitchSchemaFields(TOOL_SWITCHES.filter(item => item.key !== 'segments.enabled' && item.tool !== 'qq_napcat_api' && !AFTER_SEGMENT_SWITCH_KEYS.has(item.key))),
    segments: z.object({
        enabled: z.boolean().default(false)
            .description('qq_send_segments 分段发送工具开关：true=工具可用；false=工具下线（模型不可见，无法调用；正文仍按空行自动分条）'),
        intervalMs: z.number().min(0).max(3000).default(0)
            .description('分段消息相邻两段的发送间隔（毫秒，0–3000，默认 0）：0 = 自动跟随正文分条节奏（按下一段字数算、带随机抖动）；大于 0 = 固定间隔；qq_send_segments 的 intervalMs 参数可按次临时覆盖（同样截断到 0–3000）'),
    }).default({})
        .description('qq_send_segments 分段发送配置；缺省 = 工具关闭、间隔 0（跟随正文分条节奏）'),
    ...toolSwitchSchemaFields(TOOL_SWITCHES.filter(item => AFTER_SEGMENT_SWITCH_KEYS.has(item.key))),
    askCardRelayEnabled: withDesc('askCardRelayEnabled', z.boolean().default(true)),
    approvalRelayEnabled: withDesc('approvalRelayEnabled', z.boolean().default(true)),
    ...toolSwitchSchemaFields(TOOL_SWITCHES.filter(item => item.tool === 'qq_napcat_api')),
    napcatApiAllow: withDesc('napcatApiAllow', z.array(z.string()).default([...DEFAULT_NAPCAT_API_ALLOW])),
    napcatApiFileRoots: withDesc('napcatApiFileRoots', z.array(z.string()).default([])),
    androidAccessibilityEnabled: withDesc('androidAccessibilityEnabled', z.boolean().default(true)),
    androidAccessibilityService: withDesc('androidAccessibilityService', z.string().default('')),
    actionAuditEnabled: withDesc('actionAuditEnabled', z.boolean().default(true)),
    sensitivePatterns: withDesc('sensitivePatterns', z.array(z.string()).default([])),
    traceEnabled: withDesc('traceEnabled', z.boolean().default(false)),
    recordInbound: withDesc('recordInbound', z.boolean().default(false)),
    inboxRedact: withDesc('inboxRedact', z.boolean().default(true)),
    injectEnabled: withDesc('injectEnabled', z.boolean().default(false)),
    injectDryRun: withDesc('injectDryRun', z.boolean().default(true)),
    logLevel: withDesc('logLevel', z.union([z.const('debug'), z.const('info'), z.const('warn'), z.const('error')]).default('info')),
    reconnectMaxAttempts: z.number().default(100)
        .description('forward 模式重连上限：连续失败达到该次数后放弃重连并打印恢复指引；0 = 无限重试（退避间隔封顶 60s）'),
    mediaDirEnabled: z.boolean().default(false)
        .description('自定义媒体目录开关：关= 用默认目录 <dsh-home>/lingyu-bot/media，下面的路径不生效；开 = 用下面配置的目录'),
    mediaDir: z.string().default('~/.dsh/lingyu-bot/media')
        .description('媒体文件目录（收下来的图/语音/视频/文件，按类型分子目录）；留空默认 <dsh-home>/lingyu-bot/media'),
    stateDir: z.string().default('~/.dsh/lingyu-bot/data')
        .description('状态文件目录（会话映射、已见、尾巴、回复 id、trace/inbox 这些 json）；留空默认 <dsh-home>/lingyu-bot/data。只能在启动前改：直接改 settings.json 后重启 App，运行中设置接口会拒绝改这个键'),
    tempTtlHours: z.number().default(6)
        .description('入站临时媒体文件保留时长（小时），到期自动清理'),
    sttTimeoutMs: z.number().default(60_000)
        .description('单次转写超时（毫秒，默认 60000）；超时后占位即终态，不追加转写'),
    monoFamilies: z.array(z.string()).default([])
        .description('t2i 渲染器代码文本优先使用的等宽字体家族名（优先于 fontFamilies 与平台默认，如 Cascadia Code / Consolas）'),
    fileRefRoots: z.array(z.string()).default([])
        .description('允许复制的 file:// 源根目录列表；空数组（默认）拒绝所有入站 file:// ref；路径按 realpath 校验，必须在这些根目录内'),
    allowCidrs: z.array(z.string()).default([])
        .description('可选 CIDR 白名单（IPv4/IPv6，如 100.64.0.0/10、fd7a:115c:a1e0：/48）：只放行这些私网段，其他私网/环回仍拒绝；空数组保持原行为'),
    dedupWindowSeconds: z.number().default(300)
        .description('入站消息去重窗口：同一会话内相同 message_id 在该窗口内重投（断线重连重放等）只处理第一条，后续静默跳过并记 debug；仅对会触发回复处理的消息事件生效（notice/meta 类不经过此闸）；0 = 禁用去重'),
    actionRatePerMinute: z.number().default(20)
        .description('主动写操作每分钟全桥合计上限：约束 qq_send_image/voice/video/file/segments 与 qq_send_forward 等工具发起的主动发送（回合内的被动回复/interim/通知不受此闸，由 rateLimitPerMinute 与离线队列上限约束）；超限拒发并记 warn 与审计；0 = 禁用分钟限额'),
    actionRatePerDay: z.number().default(500)
        .description('主动写操作每日（本地自然日）全桥合计上限：口径同 actionRatePerMinute；超限拒发并记 warn 与审计，次日自动恢复；0 = 禁用日限额'),
    traceLevel: z.union([z.const('debug'), z.const('warn')]).default('debug')
        .description('追踪事件级别：debug=记录全部决策事件；warn=仅记录 ok:false（被拒/失败/丢弃）事件'),
});
function schemaNodeOf(key) {
    const dict = Config.dict;
    if (dict === undefined)
        return undefined;
    if (key.startsWith('segments.'))
        return dict['segments']?.dict?.[key.slice('segments.'.length)];
    return dict[key];
}
/** 可经 remote 读写的键 = Config schema 的全部键（新增键不会漏；设置页只渲染分组里列出的字段）。 */
export function isValidRegex(pattern) {
    if (typeof pattern !== 'string')
        return false;
    try {
        new RegExp(pattern, 'i');
        return true;
    }
    catch {
        return false;
    }
}
/** 按设置面板顺序重排 settings.json 顶层键（面板里没列的键保持原顺序跟在后面）。 */
export function orderSettingsData(raw) {
    const order = [];
    const add = (key) => {
        if (!order.includes(key))
            order.push(key);
    };
    for (const group of SETTINGS_GROUPS) {
        if (group.notices === true) {
            add('notices');
            for (const key of group.noticeExtraKeys ?? [])
                add(key);
        }
        for (const key of group.fields)
            add(key.split('.')[0]);
    }
    const out = {};
    for (const key of order) {
        if (Object.prototype.hasOwnProperty.call(raw, key))
            out[key] = raw[key];
    }
    for (const [key, value] of Object.entries(raw)) {
        if (!Object.prototype.hasOwnProperty.call(out, key))
            out[key] = value;
    }
    return out;
}
export function settingsKeys() {
    return Object.keys(Config.dict ?? {});
}
/** 有效默认值：直接让 schema 填一遍，避免与 Config 定义漂移。 */
export function settingsDefaults() {
    return Config({});
}
export function settingsKindOf(key) {
    const type = schemaNodeOf(key)?.type;
    if (type === 'union')
        return 'enum';
    if (type === 'number' || type === 'boolean' || type === 'string' || type === 'array' || type === 'object') {
        return type === 'array' ? 'stringArray' : type;
    }
    return undefined;
}
export function settingsEnumOf(key) {
    const node = schemaNodeOf(key);
    if (node?.type !== 'union')
        return undefined;
    return (node.list ?? []).map(item => String(item.value ?? ''));
}
/** 嵌套对象（notices / segments）的键；来自 schema 的 dict。 */
export function settingsSubKeys(key) {
    const node = schemaNodeOf(key);
    return node?.dict !== undefined ? Object.keys(node.dict) : [];
}
/** 数值字段的校验范围：元数据显式范围优先，其次 schema min/max，再无则下限 0。 */
export function settingsNumberRange(key) {
    const ui = SETTINGS_FIELDS[key];
    if (ui?.range !== undefined)
        return ui.range;
    const meta = schemaNodeOf(key)?.meta;
    if (meta?.min !== undefined || meta?.max !== undefined)
        return [meta.min ?? 0, meta.max];
    return [0];
}
export function settingsSecretKeys() {
    const dict = Config.dict ?? {};
    return Object.keys(dict).filter(key => dict[key]?.meta?.role === 'secret').sort();
}
