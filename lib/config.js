import z from '@deepseek-ai/schemastery';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { DEFAULT_NAPCAT_API_ALLOW } from './onebot/napcat.js';
const TOOL_SPECS = [
    { tool: 'qq_send_text', memberKey: 'memberToolSendText', globalKey: 'toolSendText', label: '发消息', en: 'Send message' },
    { tool: 'qq_send_image', memberKey: 'memberToolSendImage', globalKey: 'toolSendImage', label: '发图片', en: 'Send image' },
    { tool: 'qq_sticker', memberKey: 'memberToolSticker', globalKey: 'toolSticker', label: '发贴图', en: 'Send sticker' },
    { tool: 'qq_send_voice', memberKey: 'memberToolSendVoice', globalKey: 'toolSendVoice', label: '发语音', en: 'Send voice' },
    { tool: 'qq_send_video', memberKey: 'memberToolSendVideo', globalKey: 'toolSendVideo', label: '发视频', en: 'Send video' },
    { tool: 'qq_send_file', memberKey: 'memberToolSendFile', globalKey: 'toolSendFile', label: '发文件', en: 'Send file' },
    { tool: 'qq_send_segments', memberKey: 'memberToolSendSegments', globalKey: 'segments.enabled', label: '分段发送', en: 'Send as segments', globalOn: false, memberNote: '须在工具开关开启分段发送', memberEnNote: 'Requires the global switch' },
    { tool: 'qq_poke', memberKey: 'memberToolPoke', globalKey: 'toolPoke', label: '戳一戳', en: 'Poke' },
    { tool: 'qq_group_history', memberKey: 'memberToolGroupHistory', globalKey: 'toolGroupHistory', label: '群历史', en: 'Group history' },
    { tool: 'qq_history_search', memberKey: 'memberToolHistorySearch', globalKey: 'toolHistorySearch', label: '搜聊天记录', en: 'Search chat history' },
    { tool: 'qq_react', memberKey: 'memberToolReact', globalKey: 'toolReact', label: '贴表情', en: 'React to messages' },
    { tool: 'qq_recall', memberKey: 'memberToolRecall', globalKey: 'toolRecall', label: '消息撤回', en: 'Message recall' },
    { tool: 'qq_napcat_api', memberKey: 'memberToolNapcatApi', globalKey: 'toolNapcatApi', label: 'NapCat API 调用', en: 'NapCat API', memberNote: '放行动作在下方编辑', memberEnNote: 'Allowed actions below' },
    { tool: 'qq_send_forward', memberKey: 'memberToolSendForward', globalKey: 'toolSendForward', label: '合并转发', en: 'Send merged forwards' },
    { tool: 'qq_silent', memberKey: 'memberToolSilent', globalKey: 'toolSilent', label: '临时免打扰', en: 'Temporary silent' },
    { tool: 'qq_inject', memberKey: 'memberToolInject', globalKey: 'toolInject', label: '注入消息', en: 'Inject message' },
];
export const MEMBER_TOOL_SWITCHES = TOOL_SPECS.map(spec => ({ tool: spec.tool, key: spec.memberKey, on: true }));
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
export const TOOL_SWITCHES = TOOL_SPECS.map(spec => ({
    tool: spec.tool, key: spec.globalKey, on: 'globalOn' in spec ? spec.globalOn : true,
}));
/** 工具总开关当前是否开启（未配置字段按默认；qq_send_segments 读 segments.enabled）。 */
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
    return ENV('HOME') !== '' ? ENV('HOME') : (homedir() || '/tmp');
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
    return ENV('DSH_HOME') !== '' ? ENV('DSH_HOME') : join(homedir() || '/tmp', '.dsh');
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
    if (typeof raw !== 'string' || raw.trim() === '')
        return '必须是 ws:// 或 wss:// 地址（如 ws://127.0.0.1:3001）';
    let url;
    try {
        url = new URL(raw.trim());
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
    const dict = Config.dict ?? {};
    const known = new Set(Object.keys(dict));
    if (config === null || typeof config !== 'object' || Array.isArray(config))
        return [];
    return Object.keys(config).filter(key => !known.has(key)).sort();
}
function toolField(spec, member) {
    const note = member && 'memberNote' in spec ? spec.memberNote : undefined;
    const enNote = member && 'memberEnNote' in spec ? spec.memberEnNote : undefined;
    return {
        label: spec.label,
        ...(note === undefined ? {} : { labelNote: note }),
        en: { label: spec.en, ...(enNote === undefined ? {} : { labelNote: enNote }) },
    };
}
const TOOL_PERMISSION_KEYS = ['memberToolSendText', 'memberToolSendImage', 'memberToolSticker', 'memberToolSendVoice', 'memberToolSendVideo', 'memberToolSendFile', 'memberToolPoke', 'memberToolGroupHistory', 'memberToolReact', 'memberToolRecall', 'memberToolSendForward', 'memberToolInject', 'memberToolSendSegments', 'memberToolHistorySearch', 'memberToolSilent', 'toolSendText', 'toolSendImage', 'toolSticker', 'toolSendVoice', 'toolSendVideo', 'toolSendFile', 'toolPoke', 'toolGroupHistory', 'toolReact', 'toolRecall', 'toolSendForward', 'toolInject', 'segments.enabled', 'segments.intervalMs', 'toolHistorySearch', 'toolSilent', 'askCardRelayEnabled', 'approvalRelayEnabled', 'memberToolNapcatApi', 'memberNapcatActions', 'toolNapcatApi', 'napcatApiAllow', 'napcatApiFileRoots'];
export const SETTINGS_GROUPS = [
    {
        id: 'connection', title: '连接', enTitle: 'Connection', headerless: true, fields: ['botQQ', 'napcatUrl', 'napcatToken', 'mode', 'url', 'reverseUrl', 'accessToken', 'allowPrivateHosts'],
    },
    {
        id: 'general', title: '通用', enTitle: 'General', headerless: true,
        sections: [
            { id: 'initiative', title: '主动开口', enTitle: 'Initiative chat', collapsible: true, keys: ['initiativeEnabled', 'initiativeFollowPrivate', 'initiativeChatIds', 'initiativeCooldownMinMinutes', 'initiativeCooldownMaxMinutes', 'initiativeQuietStart', 'initiativeQuietEnd', 'initiativeText'] },
            { id: 'dm', title: '私聊策略', enTitle: 'DM policy', capsuleKey: 'allowAllUsers', keys: ['allowAllUsers', 'allowFrom', 'dmPromptMode', 'dmPromptFile', 'dmPromptDirs'] },
            { id: 'group', title: '群聊策略', enTitle: 'Group chats', capsuleKey: 'allowAllGroups', keys: ['allowAllGroups', 'groupAllowFrom', 'groupPromptMode', 'groupPromptFile', 'groupPromptDirs'] },
            { id: 'wake', title: '唤醒策略', enTitle: 'Wake policy', collapsible: true, keys: ['wakeNamesAdmin', 'wakeNamesMember', 'bystanderEnabled', 'bystanderCapacity', 'bystanderCooldownMinutes', 'bystanderDailyLimit', 'bystanderTopics', 'replyCountsAsMention', 'requireMention', 'atAllCountsAsMention', 'reactionOnMention', 'reactionEmoji'] },
        ],
        fields: ['adminUsers', 'initiativeEnabled', 'initiativeFollowPrivate', 'initiativeChatIds', 'initiativeCooldownMinMinutes', 'initiativeCooldownMaxMinutes', 'initiativeQuietStart', 'initiativeQuietEnd', 'initiativeText', 'allowAllUsers', 'allowFrom', 'dmPromptMode', 'dmPromptFile', 'dmPromptDirs', 'allowAllGroups', 'groupAllowFrom', 'groupPromptMode', 'groupPromptFile', 'groupPromptDirs', 'wakeNamesAdmin', 'wakeNamesMember', 'bystanderEnabled', 'bystanderCapacity', 'bystanderCooldownMinutes', 'bystanderDailyLimit', 'bystanderTopics', 'replyCountsAsMention', 'requireMention', 'atAllCountsAsMention', 'reactionOnMention', 'reactionEmoji'],
    },
    { id: 'session', title: '会话', enTitle: 'Session', headerless: true, fields: ['firstMessageAsUser', 'titleSyncEnabled', 'newSessionGreeting', 'chatTailsEnabled', 'chatTailsMaxMessages', 'chatIdleEvictDays', 'agentPreset', 'agentPresetGroup', 'workspacePath', 'groupWorkspacePath', 'promptStyle'] },
    { id: 'behavior', title: '行为', enTitle: 'Behavior', headerless: true, notices: true, fields: ['bubblesEnabled', 'bubbleGapBaseMs', 'bubbleGapJitter', 'bubbleGapMinMs', 'bubbleGapMaxMs', 'inboundMergeEnabled', 'inboxQueueDelayMs', 'inboxQueueMaxWaitMs', 'rateLimitPerMinute', 'deferredTimeoutMs', 'inboxQueueEnabled', 'outboundDefenseEnabled', 'asideOnlySilentEnabled', 'hostTurnSilent', 'ignoreSelf', 'interimMessages', 'interimRecall', 'interimRecallMs', 'sendErrorNotice', 'unknownCommand', 'newMessagePolicy', 'autoSteerPolicy'] },
    { id: 'media', title: '媒体', enTitle: 'Media', headerless: true, fields: ['assetDirEnabled', 'assetDir', 'gifFramesEnabled', 'sttEnabled', 'sttEngine', 'sttCommand', 'sttArgs', 'sttModel', 'sttModelCpp', 'textImageEnabled', 'textImageThreshold', 'cardFooter', 'fontFiles', 'fontFamilies', 'outboundImageMaxBytes', 'inboundImageMaxPx', 'maxVoiceBytes', 'inboundFileMaxBytes', 'maxFileBytes'] },
    {
        id: 'permissions', title: '权限', enTitle: 'Permissions', headerless: true,
        sections: [
            { id: 'tool-permissions', title: '工具调用权限', enTitle: 'Tool permissions', keys: TOOL_PERMISSION_KEYS },
        ],
        fields: TOOL_PERMISSION_KEYS,
    },
    { id: 'diagnostics', title: '诊断', enTitle: 'Diagnostics', headerless: true, fields: ['androidAccessibilityEnabled', 'androidAccessibilityService', 'actionAuditEnabled', 'sensitivePatterns', 'traceEnabled', 'recordInbound', 'inboxRedact', 'injectEnabled', 'injectDryRun', 'logLevel'] },
];
export const SETTINGS_FIELDS = {
    mode: { desc: '连接模式：forward = 本插件主动连接 NapCat 的 ws 服务；reverse = NapCat ws-reverse 拨入（本插件监听 reverseUrl）。设置页「连接」组改，保存即生效（会重连）。', label: '连接模式', noteByValue: { forward: '正向：插件用 WebSocket 连协议端', reverse: '反向：协议端用 WebSocket 连本插件' }, optionLabels: { forward: '正向', reverse: '反向' }, en: { label: 'Connection mode', noteByValue: { forward: 'Forward: plugin dials the protocol endpoint over WebSocket', reverse: 'Reverse: protocol endpoint dials into this plugin' }, optionLabels: { forward: 'Forward', reverse: 'Reverse' } } },
    reverseUrl: { desc: 'reverse 模式监听地址：必须是 ws://主机:端口（如 ws://127.0.0.1:8643）；跨机部署（NapCat 从其他机器拨入）改成 ws://0.0.0.0:8643 或本机局域网 IP；IPv6 用 ws://[::1]:8643；路径会被忽略', label: '反向 WS 监听地址', showIf: { key: 'mode', value: 'reverse' }, placeholder: 'NapCat 网络配置里的 WebSocket 客户端地址', en: { label: 'Reverse WS listen address', placeholder: 'WebSocket client address in NapCat network settings' } },
    url: { desc: 'forward 模式的 NapCat ws 地址', label: '正向 WS 服务器地址', showIf: { key: 'mode', value: 'forward' }, placeholder: 'NapCat 网络配置里的 WebSocket 服务端地址', en: { label: 'Forward WS server address', placeholder: 'WebSocket server address from NapCat settings' } },
    accessToken: { desc: 'OneBot access_token（reverse 校验 / forward 发送 Authorization: Bearer）', label: '访问令牌（AccessToken）', hint: '反向模式必填；正向按 NapCat 配置', en: { label: 'Access token (AccessToken)', hint: 'Required in reverse mode; forward follows NapCat settings' } },
    napcatUrl: { desc: 'NapCat WebUI 地址（登录状态与二维码用）；填到端口即可，浏览器会自动加 /webui，带不带后缀都认', label: 'WebUI 地址', labelNote: '只用于查看 QQ 登录态，不填不影响连接', placeholder: 'http://127.0.0.1:6099', en: { label: 'WebUI URL', labelNote: 'Only for QQ login status; optional', placeholder: 'http://127.0.0.1:6099' } },
    napcatToken: { desc: 'NapCat WebUI 的 token（系统配置里可看）；不回显', label: 'WebUI 令牌（Token）', placeholder: '填写 NapCat WebUI 的 token', en: { label: 'WebUI Token', placeholder: 'Enter the NapCat WebUI token' } },
    napcatApiFileRoots: { desc: 'qq_napcat_api 本机文件放行目录：配置后，参数里像本机文件的值（绝对路径、file:// 地址，含 CQ 码里的）必须按 realpath 落在这些目录内且存在，网络共享 / 设备路径 / NTFS 流 / 相对路径一律拒绝；空数组（缺省）= 不检查，与以前一致。放开白名单（尤其 *）时建议配上', label: 'NapCat API 本机文件目录', hint: 'qq_napcat_api 传本机文件时，必须落在这些目录内；留空不检查，放开动作（尤其 *）时建议填上', showIf: { key: 'toolNapcatApi', value: true }, placeholder: '绝对路径；逗号、顿号、分号或换行分隔', en: { label: 'NapCat API local file roots', hint: 'Local files passed to qq_napcat_api must sit inside these directories; empty = not checked. Recommended when widening actions (especially *)', placeholder: 'Absolute paths; separate with commas, enumeration commas, semicolons, or newlines' } },
    allowPrivateHosts: { desc: '下载 SSRF 防护逃生门：true（默认）=允许解析到私网/环回/链路本地地址的下载目标（NapCat 文件服务器或反代部署在本机/内网的场景）；false=拒绝私网/环回/链路本地目标（协议仅 http/https、重定向逐跳复检仍生效）', label: '允许下载本机/内网地址', labelNote: '关闭则拦内网/回环链接', en: { label: 'Allow localhost/private-network downloads', labelNote: 'Blocks private/loopback links when off' } },
    botQQ: { desc: '机器人自身 QQ 号；建议手动填写。留空只能等 meta 事件自动学习，可能影响 @/引用识别、合并转发 uin 与启动期回补', label: '机器人 QQ 号', en: { label: 'Bot QQ id' } },
    adminUsers: { desc: '管理员 QQ 号（也可用环境变量 ONEBOT_ALLOWED_USERS 逗号分隔指定）', label: '管理员 ID', labelNote: '谁能触发与使用', oneLine: true, placeholder: '逗号、顿号、分号或换行分隔', en: { label: 'Admin IDs', labelNote: 'Who can trigger it', placeholder: 'Separate with commas, enumeration commas, semicolons, or newlines' } },
    dmPromptMode: { desc: '私聊提示词与记忆的填写方式：paths=文件路径列表；scan=自动扫描目录（可多个目录）内的 .md/.markdown/.txt 文档', label: '私聊提示词模式', optionLabels: { scan: '自动扫描', paths: '文件路径' }, en: { label: 'DM prompt mode', optionLabels: { scan: 'Scan folder', paths: 'File paths' } } },
    dmPromptFile: { desc: '私聊提示词与记忆：文件路径列表，默认 ~/.dsh/lingyu-bot/prompts/dm.md；支持 ~/ 展开；单文件超过 512KB 按大小跳过；文件内容并入私聊会话 system prompt；空白条目跳过', label: '私聊提示词与记忆', modeKey: 'dmPromptMode', scanKey: 'dmPromptDirs', placeholder: '文件路径；分割方式：逗号、顿号、分号或换行（可多个文件）', en: { label: 'DM prompt & memory', placeholder: 'File paths; split by comma, enumeration comma, semicolon, or newline (multiple files allowed)' } },
    dmPromptDirs: { desc: '私聊提示词与记忆：自动扫描的目录路径列表（只扫每个目录第一层的 .md/.markdown/.txt 文档；无默认目录）', label: '私聊扫描目录', placeholder: '目录路径；分割方式：逗号、顿号、分号或换行（可多个目录）', en: { label: 'DM scan folders', placeholder: 'Directory paths; split by comma, enumeration comma, semicolon, or newline (multiple folders allowed)' } },
    groupPromptMode: { desc: '群聊提示词与记忆的填写方式：paths=文件路径列表；scan=自动扫描目录（可多个目录）内的 .md/.markdown/.txt 文档', label: '群聊提示词模式', optionLabels: { scan: '自动扫描', paths: '文件路径' }, en: { label: 'Group prompt mode', optionLabels: { scan: 'Scan folder', paths: 'File paths' } } },
    groupPromptFile: { desc: '群聊提示词与记忆：同 dmPromptFile，只对群聊（group:）会话生效', label: '群聊提示词与记忆', modeKey: 'groupPromptMode', scanKey: 'groupPromptDirs', placeholder: '文件路径；分割方式：逗号、顿号、分号或换行（可多个文件）', en: { label: 'Group prompt & memory', placeholder: 'File paths; split by comma, enumeration comma, semicolon, or newline (multiple files allowed)' } },
    groupPromptDirs: { desc: '群聊提示词与记忆：自动扫描的目录路径列表（只扫每个目录第一层的 .md/.markdown/.txt 文档；无默认目录）', label: '群聊扫描目录', placeholder: '目录路径；分割方式：逗号、顿号、分号或换行（可多个目录）', en: { label: 'Group scan folders', placeholder: 'Directory paths; split by comma, enumeration comma, semicolon, or newline (multiple folders allowed)' } },
    askCardRelayEnabled: { desc: '提问卡转发：模型用 ask_user_question 提问时，把提问卡推到 QQ 并按你的回复结算（默认开）；关掉 = 由宿主 Web 面板弹出选项卡，QQ 里看不到', label: '提问卡转发', labelNote: '推到 QQ 作答，关掉走宿主面板', en: { label: 'Ask-card relay', labelNote: 'Answer via QQ; off = host panel only' } },
    approvalRelayEnabled: { desc: '权限审批转发：宿主要求批准敏感操作时，把审批卡推到 QQ，回「允许/拒绝」结算（默认开）；关掉 = 由宿主 Web 面板弹出审批卡', label: '权限审批转发', labelNote: '推到 QQ，关掉走宿主面板', en: { label: 'Approval relay', labelNote: 'Relay to QQ; off = host panel only' } },
    firstMessageAsUser: { desc: '首条按 User 注入：开着时每个新会话的第一条 QQ 消息按 User 注入，宿主会拿它自动命名会话；关掉后首条不再冒充 User，新会话只能留默认名；默认开', label: '首条按 User 注入', labelNote: '新会话首条按 User 注入，供宿主自动命名', en: { label: 'Inject first message as User', labelNote: 'First message of a new session is injected as User so the host can name it' } },
    titleSyncEnabled: { desc: 'QQ 会话标题同步：宿主还没有正式标题（或只有兜底标题）时，QQ 真实用户消息派发后让宿主刷新一次补标题；已有正式标题或手动命名的标题不再刷新；默认关', label: 'QQ 会话标题同步', labelNote: '还没正式标题时，QQ 消息后补一次刷新', en: { label: 'QQ session title sync', labelNote: 'Retry the title after a QQ message while no provider title exists' } },
    newSessionGreeting: { desc: '/new 之后让模型先说一句：带上上一会话的最后几句，别一睁眼干等着；默认开', label: '新会话主动开口', labelNote: '/new 之后让模型先开口', en: { label: 'Greet on new sessions', labelNote: 'After /new the model speaks first' } },
    chatTailsEnabled: { desc: '上下文尾巴开关：开启后 /new 把上一会话最后几句带进新会话，模型开场先接上一段话头；默认开（关掉则 /new 就是纯新会话）', label: '聊天续接', labelNote: '主动开口时，参考最近 {count} 条聊天记录', noteCountKey: 'chatTailsMaxMessages', showIf: { key: 'newSessionGreeting', value: true }, en: { label: 'Chat carry-over', labelNote: 'Include the last {count} messages when greeting' } },
    chatTailsMaxMessages: { desc: '续接条数上限（默认 8，1–50）：每个 chat 保留最近几条消息供 /new 续接；每条另按 300 字符截断，落盘 stateDir/chat-tails.json', label: '续接条数', hideLabel: true, showIf: { key: 'chatTailsEnabled', value: true }, placeholder: '条数，默认 8', en: { label: 'Carry-over lines', placeholder: 'lines, default 8' } },
    agentPreset: { desc: 'QQ 会话加入的 agent 预设 id；默认留空，跟随宿主默认预设（settings 的 agent-presets.default）。创建时总是解析有效预设并写入会话 header，Web 界面可见；resume 优先恢复会话自己记录的预设', label: '新会话智能体预设', appliesOn: 'newSession', placeholder: '留空跟随宿主默认预设', en: { label: 'Agent preset for new sessions', placeholder: 'Empty = host default; or a preset id' } },
    agentPresetGroup: { desc: '权限分档：群聊会话的 agent 预设 id（粗档）——设置后群聊使用它，私聊仍用 agentPreset；留空跟随宿主默认预设', label: '群聊智能体预设', appliesOn: 'newSession', placeholder: '留空跟随宿主默认；或填预设 id', en: { label: 'Agent preset for group sessions', placeholder: 'Empty = host default; or a preset id' } },
    workspacePath: { desc: 'QQ 会话的工作区目录（写入会话 cwd，并自动归入该工作区，不存在则创建）；留空优先宿主默认工作区，宿主未提供时用宿主进程工作目录，单聊 /workspace 覆盖优先且已持久化到会话映射文件，重启/恢复失败均不丢失', label: '私聊工作区路径', appliesOn: 'newSession', labelNote: '留空用宿主默认工作区', workspace: true, en: { label: 'DM workspace path', labelNote: 'Empty = host default workspace' } },
    groupWorkspacePath: { desc: '群工作区目录：设置后群聊会话默认落在该独立目录（自动归入该工作区），私聊不受影响；单聊 /workspace 覆盖仍最优先；留空 = 群聊与私聊同源 workspacePath（默认，维持现行为）', label: '群聊工作区路径', appliesOn: 'newSession', labelNote: '新会话默认目录，留空跟私聊走', workspace: true, en: { label: 'Group workspace path', labelNote: 'Default directory for new group sessions; empty = same as DM' } },
    chatIdleEvictDays: { desc: '会话空闲淘汰天数：chat 超过该天数无任何活动时，在下一条入站消息处理前清理其 agent（会话先落盘 flush、映射保留，之后同一 chat 的消息可 resume 恢复原会话）；0 = 禁用', label: '会话空闲淘汰', labelNote: '超时卸载会话，历史保留', placeholder: '天：0 = 不淘汰', range: [0], en: { label: 'Idle-session eviction', labelNote: 'Unload idle sessions from memory (history kept, resumes on return)', placeholder: 'days: 0 = never evict' } },
    promptStyle: { desc: '消息格式：tag 给模型的每条消息加前缀行（编号、日期时间、档位（仅群聊）、昵称:QQ号），正文包在 <msg> 里；plain 改成自然语言抬头 + 缩进正文；系统提示词、旁观回顾跟着换写法，出站清洗两种格式的复读都认；保存即生效', label: '消息格式', hintByValue: { tag: 'tag 标记：前缀行依次写编号、时间、档位（仅群聊）、昵称:QQ号，正文包在 <msg> 里', plain: '自然语言：一行抬头依次写编号、时间、档位（仅群聊）、昵称:QQ号 和私聊/群聊，原话缩进两格' }, optionLabels: { tag: 'tag 标记', plain: '自然语言' }, en: { label: 'Message format', hintByValue: { tag: 'Tags: the prefix line writes id, time, group tier (groups only), then sender; body is wrapped in <msg>', plain: 'Plain text: one header line with id, time, group tier (groups only), sender and private/group; body indented' }, optionLabels: { tag: 'Tags', plain: 'Natural language' } } },
    initiativeEnabled: { desc: '主动开口：隔一阵自己起个话头（注入该 chat 的会话，不走 QQ 信封）', label: '主动开口', en: { label: 'Initiative chat' } },
    initiativeFollowPrivate: { desc: '跟随私聊：自动跟管理员的私聊 chat（换新会话也跟，不用改配置）', label: '跟随私聊', labelNote: '自动跟管理员的私聊，换新会话也不用改', showIf: { key: 'initiativeEnabled', value: true }, en: { label: 'Follow private chat', labelNote: 'Auto-follows admin private chats; new sessions keep working without config' } },
    initiativeChatIds: { desc: '手动目标 chat id（private:QQ / group:群号；逗号、顿号、分号或换行分隔；群聊必须写这里）', label: '手动目标', labelNote: 'chat id：private:QQ / group:群号', showIf: { key: 'initiativeEnabled', value: true }, placeholder: 'group:123456, private:123456', en: { label: 'Manual targets', labelNote: 'chat ids: private:QQ / group:id', placeholder: 'group:123456, private:123456' } },
    initiativeCooldownMinMinutes: { desc: '开口间隔最短（分钟，0–60）：距上次开口和该 chat 最后一条真实消息，超过最短–最长间随机抽的间隔才考虑开口', label: '开口间隔最短', labelNote: '（分钟）', pair: true, noDivider: true, showIf: { key: 'initiativeEnabled', value: true }, range: [0, 60], placeholder: '10', en: { label: 'Interval min', labelNote: ' (minutes)', placeholder: '10' } },
    initiativeCooldownMaxMinutes: { desc: '开口间隔最长（分钟，0–60）', label: '开口间隔最长', labelNote: '（分钟）', pair: true, noDivider: true, showIf: { key: 'initiativeEnabled', value: true }, range: [0, 60], placeholder: '60', en: { label: 'Interval max', labelNote: ' (minutes)', placeholder: '60' } },
    initiativeQuietStart: { desc: '安静开始（时，0–23）；与结束相同 = 不启用', label: '安静开始', labelNote: '（时）', pair: true, noDivider: true, showIf: { key: 'initiativeEnabled', value: true }, range: [0, 23], placeholder: '23', en: { label: 'Quiet start', labelNote: ' (hour)', placeholder: '23' } },
    initiativeQuietEnd: { desc: '安静结束（时，0–23）', label: '安静结束', labelNote: '（时）', pair: true, noDivider: true, showIf: { key: 'initiativeEnabled', value: true }, range: [0, 23], placeholder: '8', en: { label: 'Quiet end', labelNote: ' (hour)', placeholder: '8' } },
    initiativeText: { desc: '附加唤醒内容：主动开口时塞进唤醒里的自定义内容；空着用自动唤醒提示', label: '附加唤醒内容', showIf: { key: 'initiativeEnabled', value: true }, placeholder: '心里冒出来的那句话', en: { label: 'Extra wake text', placeholder: 'The thought that just popped into your head' } },
    allowFrom: { desc: '私聊白名单：未开启「允许所有私聊」时允许私聊的 QQ 号', label: '私聊白名单', labelNote: '留空 = 只有管理员', oneLine: true, placeholder: '逗号、顿号、分号或换行分隔', showIf: { key: 'allowAllUsers', value: false }, en: { label: 'DM allowlist', labelNote: 'Empty = admins only', placeholder: 'Separate with commas, enumeration commas, semicolons, or newlines' } },
    allowAllUsers: { desc: '放行所有用户（仅开发用；也可用 ONEBOT_ALLOW_ALL_USERS=true）', label: '允许所有私聊', optionLabels: { true: '全部允许', false: '仅白名单' }, en: { label: 'Allow all users', optionLabels: { true: 'Allow all', false: 'Whitelist only' } } },
    allowAllGroups: { desc: '允许所有群聊（对应「允许所有私聊」）：打开后所有群都放行，不再看群聊白名单；关闭（默认）时只看群聊白名单。设置页「群聊策略」组可改，打开时隐藏群聊白名单', label: '允许所有群聊', optionLabels: { true: '全部允许', false: '仅白名单' }, en: { label: 'Allow all groups', optionLabels: { true: 'Allow all', false: 'Whitelist only' } } },
    groupAllowFrom: { desc: '群聊白名单：未开启「允许所有群聊」时允许的群号', label: '群聊白名单', labelNote: '填群号；留空 = 只有管理员能触发', oneLine: true, placeholder: '逗号、顿号、分号或换行分隔', showIf: { key: 'allowAllGroups', value: false }, en: { label: 'Group allowlist', labelNote: 'Group ids; empty = admins only', placeholder: 'Separate with commas, enumeration commas, semicolons, or newlines' } },
    requireMention: { desc: '群聊是否仅在叫到机器人时响应：@、引用/回复机器人消息、命中唤醒词；开引用唤醒时引用任意消息也算，开@全体唤醒时@全体也算。关=未叫到的群消息也直接接收', label: '@才被唤醒', en: { label: 'Wake only when @-ed' } },
    bystanderEnabled: { desc: '群聊旁观：独立开关，不用先开 @ 门；开启后未被 @ 的群消息进每群旁听缓冲，命中触发条件（提到唤醒词/话题词/明显提问/群内持续活跃）时开一次「回顾回合」，机器人可插话也可沉默（[[不回]]）；@ 关且旁观关时每条直回，@ 开且旁观关时只回被叫到的；默认关', label: '群聊旁观', labelNote: '未 @ 的消息进旁听缓冲，满足条件时插话', en: { label: 'Group lurking', labelNote: 'Un-@ed messages feed a buffer; a matching trigger adds one remark' } },
    bystanderCapacity: { desc: '群聊旁观：每群旁听缓冲条数上限（超出淘汰最旧）；默认 50', label: '旁听缓冲条数', showIf: { key: 'bystanderEnabled', value: true }, range: [5, 500], en: { label: 'Buffer size (entries)' } },
    bystanderCooldownMinutes: { desc: '群聊旁观：每群两次回顾回合的最小间隔（分钟）；默认 45，防刷屏', label: '回顾间隔（分钟）', showIf: { key: 'bystanderEnabled', value: true }, range: [5, 1440], pair: true, en: { label: 'Review cooldown (minutes)' } },
    bystanderDailyLimit: { desc: '群聊旁观：每群每日回顾回合上限（按本地日期重置）；默认 20，防刷屏', label: '每日回顾上限', showIf: { key: 'bystanderEnabled', value: true }, range: [1, 200], pair: true, en: { label: 'Daily review cap' } },
    bystanderTopics: { desc: '群聊旁观：话题词表，消息包含任一词即触发回顾（子串匹配，大小写不敏感）；默认空', label: '话题词表', showIf: { key: 'bystanderEnabled', value: true }, placeholder: '一行一个词', split: 'line', en: { label: 'Topic keywords', placeholder: 'One keyword per line' } },
    wakeNamesAdmin: { desc: '管理员唤醒词：群聊消息包含任一唤醒词即唤醒机器人并直送，但不算明确 @，信封头不标 @你（仅对管理员生效）；留空=不启用', label: '管理员唤醒词', oneLine: true, placeholder: '逗号、顿号、分号或换行分隔', en: { label: 'Admin wake names', placeholder: 'Separate with commas, enumeration commas, semicolons, or newlines' } },
    wakeNamesMember: { desc: '成员唤醒词：群聊消息包含任一唤醒词即唤醒机器人并直送，但不算明确 @，信封头不标 @你（仅对成员生效）；留空=不启用', label: '成员唤醒词', labelNote: '（群成员和白名单用户）', oneLine: true, placeholder: '逗号、顿号、分号或换行分隔', en: { label: 'Member wake names', labelNote: ' (group members and allowlisted users)', placeholder: 'Separate with commas, enumeration commas, semicolons, or newlines' } },
    replyCountsAsMention: { desc: '引用唤醒：开着=群聊中引用任何人的消息都算叫到机器人，跳过引用作者核实；关着=只认引用/回复机器人自己的消息，会核实被引用消息的作者；引用机器人始终算叫到。默认关', label: '引用唤醒', labelNote: '引用别人的消息也算叫我', en: { label: 'Quote wakes', labelNote: 'Quoting someone else\'s message also wakes me' } },
    atAllCountsAsMention: { desc: '@全体唤醒：@全体成员也算叫醒机器人；默认关', label: '@全体唤醒', labelNote: '@全体成员也算叫醒', en: { label: '@-all wakes', labelNote: 'An @all mention also counts as being woken' } },
    reactionOnMention: { desc: '群聊 @ 自动回执：群里被显式 @ 后给那条消息贴一个表情（set_msg_emoji_like 扩展 action；仅 NapCat/SnowLuma 支持，其他实现静默跳过）；默认关', label: '@自动回执', labelNote: '自动贴表情 · 仅 NapCat/SnowLuma 支持', en: { label: '@ auto receipt', labelNote: 'Auto reaction · NapCat/SnowLuma only' } },
    reactionEmoji: { desc: '回执表情 ID（set_msg_emoji_like 的 emoji_id）；默认 178（滑稽）', label: '回执表情 ID', labelNote: '默认 178（滑稽）', showIf: { key: 'reactionOnMention', value: true }, range: [0], en: { label: 'Receipt emoji id', labelNote: 'Default 178 (smirk)' } },
    napcatApiAllow: { desc: 'qq_napcat_api 放行的 OneBot 动作名；* 表示禁区以外全部放行。禁区写死在代码里、配置打不开', label: 'NapCat API 放行动作', hint: '逗号、顿号、分号或换行分隔；* = 禁区外全放行。禁区：cookie/凭据/密钥、原始协议包、退出或重启协议端、.handle_quick_operation', showIf: { key: 'toolNapcatApi', value: true }, placeholder: '动作名，逗号、顿号、分号或换行分隔；或只写 *', en: { label: 'NapCat API allowed actions', hint: 'Separate with commas, enumeration commas, semicolons, or newlines; * = all outside the deny zone', placeholder: 'Action names separated by commas, enumeration commas, semicolons, or newlines; or just *' } },
    memberNapcatActions: { label: '受限用户 NapCat 动作', labelNote: '逗号、顿号、分号或换行分隔；默认 delete_msg、get_forward_msg', showIf: { key: 'memberToolNapcatApi', value: true }, placeholder: '动作名，逗号、顿号、分号或换行分隔', en: { label: 'Restricted-user NapCat actions', labelNote: 'Separate with commas, enumeration commas, semicolons, or newlines; default delete_msg, get_forward_msg', placeholder: 'Action names separated by commas, enumeration commas, semicolons, or newlines' } },
    ...Object.fromEntries(TOOL_SPECS.map(spec => [spec.memberKey, toolField(spec, true)])),
    ...Object.fromEntries(TOOL_SPECS.filter(spec => spec.globalKey !== 'segments.enabled').map(spec => [spec.globalKey, toolField(spec, false)])),
    bubblesEnabled: { desc: '正文按空行分条：true（默认）=一条回复按自然段拆成多条气泡依次发；false=整条一次发送（节奏参数随它隐藏）', label: '分条气泡', labelNote: '开启后一条回复按自然段拆成多条气泡依次发', noteSampleKeys: ['bubbleGapBaseMs', 'bubbleGapJitter', 'bubbleGapMinMs', 'bubbleGapMaxMs'], en: { label: 'Split into bubbles', labelNote: 'Split a reply into one message per paragraph' } },
    bubbleGapBaseMs: { desc: '正文分条：下一条气泡的等待基数（毫秒 × 该条字数）；默认 150', label: '分段间隔基数', labelNote: '（毫秒/字）', pair: true, noDivider: true, showIf: { key: 'bubblesEnabled', value: true }, placeholder: '150 = 按字数×150ms 等', en: { label: 'Bubble gap base (ms/char)' } },
    bubbleGapJitter: { desc: '正文分条：等待随机幅度（0 = 不抖；0.25 = ±25%）；默认 0.25', label: '随机幅度', labelNote: '（0–1）', pair: true, noDivider: true, showIf: { key: 'bubblesEnabled', value: true }, placeholder: '0.25 = ±25% 抖动', en: { label: 'Gap jitter (0-1)' } },
    bubbleGapMinMs: { desc: '正文分条：单条最短等待（毫秒，钳制下限）；默认 400', label: '最短等待', labelNote: '（毫秒）', pair: true, noDivider: true, showIf: { key: 'bubblesEnabled', value: true }, placeholder: '400', en: { label: 'Min gap (ms)' } },
    bubbleGapMaxMs: { desc: '正文分条：单条最长等待（毫秒，钳制上限）；默认 6000', label: '最长等待', labelNote: '（毫秒）', pair: true, noDivider: true, showIf: { key: 'bubblesEnabled', value: true }, placeholder: '6000', en: { label: 'Max gap (ms)' } },
    'segments.enabled': { label: '分段发送', labelNote: '给模型一个主动调用支持分条发送的工具', standalone: true, en: { label: 'Split replies into segments', labelNote: 'Gives the model a tool to send segmented messages on its own' } },
    'segments.intervalMs': { label: '分段间隔', labelNote: '（毫秒，0–3000；0 = 跟分条气泡节奏）', standalone: true, showIf: { key: 'segments.enabled', value: true }, placeholder: '0 = 按下一段字数自动等', en: { label: 'Segment interval (ms)', labelNote: ' (ms, 0-3000; 0 = follow bubble pacing)' } },
    rateLimitPerMinute: { desc: '每 chat 每分钟允许的普通消息条数上限（60 秒滑动窗口）；命令消息不计入也不受限；超限时每窗口最多提示一次；0=禁用频控', label: '每分钟消息频率上限', pair: true, range: [0], en: { label: 'Per-minute message rate cap' } },
    deferredTimeoutMs: { desc: '等待模型回复超时阈值：回合超过该时长没有任何模型输出时提示超时并登记补发跟踪，任务完成后向原聊天自动补发最终文字（走既有出站管线）；发送明确失败最多尝试 3 次（退避），结果不确定时保留记录停止自动重试；/stop 终止该聊天的补发跟踪；0=关闭超时补发', label: '等待模型回复超时（毫秒）', pair: true, range: [0], en: { label: 'Model reply wait timeout (ms)' } },
    inboxQueueEnabled: { desc: '入站串行排队：开启后每个会话一条串行链（先到先答，带图慢消息不再插队），斜杠命令不合并、注入消息不合并直接串行；全局积压超过 50 条丢弃一条并记警告；默认开——关掉就回到「不排队」的路径', label: '入站串行排队', labelNote: '同一会话一条一条来，慢消息不插队', en: { label: 'Inbound serial queue', labelNote: 'One message at a time per session; slow messages do not jump the line' } },
    inboundMergeEnabled: { desc: '连发合并：true=同会话紧挨的几条消息并成一条投递（按发送者分组，群里只并同一个人的连发；斜杠命令不合并）；false（默认）=只串行排队、一条一条投递。合并后每条消息自带时间戳这件事还没做，先别开', label: '连发合并', labelNote: '紧挨着发的几条并成一条投递', en: { label: 'Merge rapid inbound messages', labelNote: 'Burst-sent messages are delivered as one' } },
    inboxQueueDelayMs: { desc: '连发合并窗口：同会话最后一条消息进来后等这么久再合并投递，从首条算起最多按 inboxQueueMaxWaitMs（默认 3000ms）封顶；仅在 inboundMergeEnabled 开启时生效；0=立即投递（等同关闭合并，串行链仍生效）', label: '合并等待窗口（毫秒）', pair: true, placeholder: '最后一条后等多久；0 = 立即', showIf: { key: 'inboundMergeEnabled', value: true }, range: [0], en: { label: 'Merge wait window (ms)', placeholder: 'Wait after last message; 0 = immediate' } },
    inboxQueueMaxWaitMs: { desc: '连发合并总封顶（毫秒）：同会话从第一条消息算起最多等待这么久就合并投递，避免持续发消息一直顺延；仅在 inboundMergeEnabled 开启时生效；0=不封顶（仅等合并窗口）；默认 3000', label: '合并总封顶上限（毫秒）', pair: true, placeholder: '从首条起最多等多久；0 = 不封顶', showIf: { key: 'inboundMergeEnabled', value: true }, range: [0], en: { label: 'Max merge wait cap (ms)', placeholder: 'Max wait from first message; 0 = unlimited' } },
    outboundDefenseEnabled: { desc: '出站防御（默认开）：回复正文先经 cleanOutboundText 清洗——砍复读（同一小段连着 8 次以上或整行连着 5 行以上）、切掉模型复读出来的 <msg> 信封尾巴、剥半截 DSML/收尾标记，残留的 [[reply…]]/[[qq_forward]] 歪写标记兜底删除，正文里的 [[at:QQ号]] 换成真 at 段；独立成行的 URL 保留不删', label: '出站清洗', labelNote: '切掉复读、信封尾巴、半截标记', en: { label: 'Outbound defense (strip leaks)', labelNote: 'Cuts repeats, envelope tails, and half-written markers' } },
    asideOnlySilentEnabled: { desc: '旁白静默：整条回复只剩括号旁白（如「（嗯……）」）时静默不发送；默认开（关掉则照常发送旁白）', label: '只有旁白时不发', labelNote: '只剩括号旁白时静默', en: { label: 'Silence aside-only replies', labelNote: 'Stays silent when the reply is only parenthesised asides' } },
    hostTurnSilent: { desc: '宿主轮静默：网页、定时任务、其它插件注入这类不是 QQ 发起的轮，回复默认也会推到 QQ；打开后这些轮的回复不再推 QQ（做宿主侧对话测试时打开，免得和网页里的内容重复），要回用户得靠 qq_* 工具', label: '宿主轮静默', labelNote: '非 QQ 轮次的回复不推 QQ', en: { label: 'Silence host-triggered turns', labelNote: 'Non-QQ turns do not push to QQ' } },
    ignoreSelf: { desc: '忽略机器人自己发出的消息（防自循环）', label: '忽略自己发的消息', labelNote: '机器人自己的回声不处理', en: { label: 'Ignore own messages', labelNote: 'The bot\'s own echo is left alone' } },
    interimMessages: { desc: '是否把模型每步（含工具调用之间的中间回复）的文本立即发出；false 则只发最终回复。true 时：中间消息实时可见、每条在 interimRecallMs 后自动单独撤回、回合结束先发一张整轮 t2i 小结卡再发最终回复', label: '中间消息', en: { label: 'Interim messages' } },
    interimRecall: { desc: '中间消息撤回开关：false（默认）=只发不撤——中间消息照常实时发出但保留在聊天里：不排自动撤回定时器、回合结束不发小结卡也不撤回原消息，只发最终回复；true=每条中间消息在 interimRecallMs 后自动撤回，回合结束先发整轮 t2i 小结卡再立即撤回原消息', label: '自动撤回中间消息', showIf: { key: 'interimMessages', value: true }, en: { label: 'Auto-recall interim messages' } },
    interimRecallMs: { desc: '中间消息各自发送完成后多久自动单独撤回（毫秒；QQ 撤回时限约 2 分钟，建议 ≤110000）', label: '中间消息保留时长（毫秒）', showIf: { key: 'interimRecall', value: true }, range: [0], en: { label: 'Interim message retention (ms)' } },
    sendErrorNotice: { desc: '一轮运行出错时向用户发送 ⚠️ 错误提示', label: '发送错误通知', en: { label: 'Send error notices' } },
    unknownCommand: { desc: '未知斜杠处理：passthrough（默认）=不像命令就当普通消息交给模型（比如聊 /tmp 目录）；intercept=把不认识的 /word 拦下来回一条提示。只有命令表里的名字/别名才算命令，不做模糊建议', label: '未知命令处理', optionLabels: { intercept: '拦截', passthrough: '透传' }, en: { label: 'Unknown command handling', optionLabels: { intercept: 'Intercept', passthrough: 'Pass through' } } },
    newMessagePolicy: { desc: '任务运行中的新消息处理策略（P1）：steer（默认）=插话——运行中收到的新消息（含图片、语音、文件、引用/合并转发）按「自动插话资格」决定是否作为补充指令加入当前任务（模型在下一步读取）并回复提交提示；queue=排队——新消息在当前任务结束后按序处理为后续回合，等待期间至多提示一次；超级小爱语音轮两种模式下都按排队处理；/steer 命令两种模式下均可用', label: '任务运行中的新消息', optionLabels: { queue: '排队', steer: '插话' }, en: { label: 'New messages while a task runs', optionLabels: { queue: 'Queue', steer: 'Steer' } } },
    autoSteerPolicy: { desc: 'steer 模式下自动插话的发送者资格：admin（默认）=仅管理员可自动插话；all=管理员和成员（含群聊受限成员）都可。只有当前进行中的回合是管理员档时，管理员才能自动插话；成员发起的回合进行中，管理员和成员的新消息都按排队处理。成员插话会把当前回合的权限档位降为成员（后续管理员消息也要排队）；/steer 命令始终仅管理员、不受本项影响；queue 模式行为不变', label: '自动插话资格', showIf: { key: 'newMessagePolicy', value: 'steer' }, optionLabels: { admin: '仅管理员', all: '所有成员' }, en: { label: 'Auto-steer eligibility', optionLabels: { admin: 'Admins only', all: 'All members' } } },
    sensitivePatterns: { desc: '出站敏感内容审计正则（默认内置 rm -rf/关机/删库/密钥 等模式；留空用默认）', label: '出站敏感词审计正则', split: 'line', placeholder: '一行一个正则；留空用内置（删库/关机/密钥等）；命中只记审计 warn，不拦截', en: { label: 'Outbound sensitive audit regex', placeholder: 'One regex per line; empty = built-ins (db drops, shutdown, secrets); hits only log an audit warning, no blocking' } },
    assetDirEnabled: { desc: '自定义表情包目录开关：关（默认）= 用 <dsh-home>/lingyu-bot/stickers；开 = 用下面配置的文件夹，Bot 发贴图、找图都从这里找', label: '自定义素材目录', labelNote: 'Bot 自己的素材文件夹', en: { label: 'Custom material directory', labelNote: 'The bot\'s own material folder' } },
    assetDir: { desc: 'Bot 自己的表情包文件夹（~/ 和 $DSH_HOME/ 会展开；留空默认 <dsh-home>/lingyu-bot/stickers）', label: '素材目录', hideLabel: true, showIf: { key: 'assetDirEnabled', value: true }, placeholder: '~/.dsh/lingyu-bot/stickers；~/ 和 $DSH_HOME/ 会展开', en: { label: 'Material directory', placeholder: '~/.dsh/lingyu-bot/stickers; ~/ and $DSH_HOME/ are expanded' } },
    gifFramesEnabled: { desc: 'GIF 分帧：开启后入站 .gif 附件旁边附一张 2 列 × 最多 3 行的分帧拼图（竖排），让只看得到静帧的模型看明白动图发生了什么；依赖 gifuct-js（optionalDependencies，未安装时静默降级不报错）；默认开，关掉等于回到不附分帧图的旧行为', label: 'GIF 动图分帧', labelNote: '收到 GIF 时另附最多 6 帧分帧拼图', en: { label: 'GIF frame splitting', labelNote: 'Attach a strip of up to 6 frames to received GIFs' } },
    sttEnabled: { desc: '入站语音是否转写（需要 ffmpeg 和 whisper CLI；失败时降级为 [语音] 占位）', label: '语音转写', labelNote: '语音消息先转成文字', en: { label: 'Speech-to-text', labelNote: 'Transcribe voice messages to text first' } },
    sttEngine: { desc: 'STT 引擎：auto 自动探测 whisper-cli / whisper / mlx_whisper；dsh = 宿主语音转写服务（实验性语音转写插件提供，宿主未启用时降级）', label: '语音转写引擎', labelNote: 'DSH 原生不参与自动探测', showIf: { key: 'sttEnabled', value: true }, optionLabels: { auto: '自动', openai: 'openai', 'whisper-cpp': 'whisper', custom: '自定义', dsh: 'DSH 原生' }, en: { label: 'Speech-to-text engine', labelNote: 'DSH native is not auto-detected', optionLabels: { auto: 'Auto', openai: 'openai', 'whisper-cpp': 'whisper', custom: 'Custom', dsh: 'DSH native' } } },
    sttCommand: { desc: 'custom 引擎的程序名/路径', label: '自定义转写程序', labelNote: '程序名或绝对路径（留空用 whisper）', showIf: { key: 'sttEngine', value: 'custom' }, noDivider: true, en: { label: 'Custom transcription program', labelNote: 'Program name or absolute path (empty = whisper)' } },
    sttArgs: { desc: 'custom 引擎参数模板，{file} 与 {out} 会被替换', label: '转写参数模板', split: 'line', placeholder: '一行一个；{file} 和 {out} 会被替换', showIf: { key: 'sttEngine', value: 'custom' }, noDivider: true, en: { label: 'Transcription argument template', placeholder: 'One per line; {file} and {out} are substituted' } },
    sttModel: { desc: 'whisper.py 用的模型：small/base/medium... 或 .pt 路径', label: '转写模型', labelNote: 'small/base/medium…', showIf: { key: 'sttEngine', value: 'openai' }, noDivider: true, en: { label: 'Transcription model', labelNote: 'small/base/medium…' } },
    sttModelCpp: { desc: 'whisper.cpp 用的模型名或 .bin 绝对路径', label: '转写模型', labelNote: '模型名或 .bin 路径', showIf: { key: 'sttEngine', value: 'whisper-cpp' }, noDivider: true, en: { label: 'Transcription model', labelNote: 'model name or .bin path' } },
    textImageEnabled: { desc: '文字图卡片总开关：false = 一律走纯文本，便于复制', label: '长文转图片卡片', en: { label: 'Long text as image card' } },
    textImageThreshold: { desc: '回复正文超过该长度（字符数）时渲染为文字图卡片发送；<=0 禁用卡片路径', label: '转卡片的字数阈值', showIf: { key: 'textImageEnabled', value: true }, pair: true, noDivider: true, placeholder: '0–10000；0 = 不转卡片', range: [0, 10000], en: { label: 'Text-length threshold for cards', placeholder: '0-10000; 0 = never card' } },
    cardFooter: { desc: '文字图卡片页脚品牌文字（"Powered by <brand>"）', label: '卡片页脚角标', pair: true, showIf: { key: 'textImageEnabled', value: true }, placeholder: '灵雨机器人', en: { label: 'Card footer badge', placeholder: 'Lingyu Bot' } },
    fontFiles: { desc: 't2i 渲染器注册的字体文件路径（Linux/自定义字体；macOS 自动用系统字体）', label: '卡片字体文件', oneLine: true, showIf: { key: 'textImageEnabled', value: true }, noDivider: true, placeholder: '逗号、顿号、分号或换行分隔；留空用系统字体', en: { label: 'Card font files', placeholder: 'Separate with commas, enumeration commas, semicolons, or newlines; empty = system fonts' } },
    fontFamilies: { desc: 't2i 渲染器优先使用的字体家族名，可填多个，按从上到下顺序优先（覆盖平台默认）', label: '卡片字体家族名', split: 'line', placeholder: '一行一个，从上到下优先；留空用平台默认', showIf: { key: 'textImageEnabled', value: true }, noDivider: true, en: { label: 'Card font family names', placeholder: 'One family name per line, top to bottom priority; empty = platform default' } },
    outboundImageMaxBytes: { desc: '出站图片大小上限（字节）', label: '出站图片大小上限（字节）', pair: true, dividerBefore: true, placeholder: '默认 8388608（8MB）；最高 104857600（100MB）', range: [1, 104857600], en: { label: 'Outbound image size cap (bytes)', placeholder: 'Default 8388608 (8MB); max 104857600 (100MB)' } },
    inboundImageMaxPx: { desc: '入站图片长边上限（像素）；超过则等比压缩后交给视觉模型，<=0 禁用', label: '入站图片长边上限（像素）', pair: true, placeholder: '推荐 1440 以上', range: [0], en: { label: 'Inbound image max long edge (px)', placeholder: 'Default 2048; 1440+ recommended' } },
    maxVoiceBytes: { desc: '出站语音大小上限（字节）', label: '出站语音大小上限（字节）', pair: true, placeholder: '默认 15728640（15MB）；最高 52428800（50MB）', range: [1, 52428800], en: { label: 'Outbound voice size cap (bytes)', placeholder: 'Default 15728640 (15MB); max 52428800 (50MB)' } },
    inboundFileMaxBytes: { desc: 'QQ 入站文件最大字节数（直链/base64 拉取，0 = 不限制）', label: '入站文件大小上限（字节）', pair: true, placeholder: '默认 20971520（20MB）；0 = 不限', range: [0], en: { label: 'Inbound file size cap (bytes)', placeholder: 'Default 20971520 (20MB); 0 = unlimited' } },
    maxFileBytes: { desc: '出站视频/文件大小上限（字节）', label: '出站文件/视频大小上限（字节）', fullWidth: true, placeholder: '默认 20971520（20MB）；最高 4294967296（4G）', range: [1, 4294967296], en: { label: 'Outbound file/video size cap (bytes)', placeholder: 'Default 20971520 (20MB); max 4294967296 (4G)' } },
    androidAccessibilityEnabled: { desc: 'Android 无障碍服务开关：开启后插件在启动/保存时用 root 把目标组件写入 enabled_accessibility_services 并打开总开关；关闭时只从列表摘除该组件（列表空了才把总开关设 0）；仅 Android 显示，需要 root；没有 root/写入失败不影响启动，后台执行并记日志；默认开', label: '无障碍服务', en: { label: 'Accessibility service' } },
    androidAccessibilityService: { desc: 'Android 无障碍服务组件：留空自动探测本宿主服务（已启用列表 → pm dump → 缓存）；手填则直接覆盖自动探测，格式 包名/类名。保存/关闭会用 root 把填的组件加入或摘除，填任意应用的服务都可能影响其它应用，请确认再保存', label: '无障碍服务组件', showIf: { key: 'androidAccessibilityEnabled', value: true }, placeholder: '包名/类名；留空自动探测，手填会覆盖自动探测', en: { label: 'Accessibility service component', placeholder: 'package/class; empty = auto-detect, manual entry overrides auto-detect' } },
    actionAuditEnabled: { desc: '主动写审计：每次主动写（成功/失败）与拒发事件追加写一行 JSON 到 stateDir/qq-actions.log（含 ts/chatId/action/ok/reason）；写失败仅 warn 不影响发送', label: '主动写审计', labelNote: '发送动作记一行审计', en: { label: 'Action audit', labelNote: 'Log one audit line per send action' } },
    traceEnabled: { desc: '链路追踪：为每条入站消息生成 traceId 并贯穿入站→模型回合→出站，决策事件（含限流/去重/白名单/@ 门控/闸门拒发与每个静默丢弃分支的中文 reason）逐行 JSON 落盘 stateDir/qq-trace.jsonl（1MiB 改名轮转，保留 qq-trace.1–4.jsonl，共 5 个文件；同一原因 5 分钟限频）；默认关闭——关闭时不生成 traceId、不落盘、决策行为与 0.6.0 完全一致', label: '决策追踪（trace）', labelNote: '写决策日志，排查用', en: { label: 'Decision trace', labelNote: 'Write decision logs for troubleshooting' } },
    recordInbound: { desc: '入站录制：把收到的每条入站事件（含被门控跳过的，附当时决策 reason）按可回放形状逐行 JSON 追加写 stateDir/qq-inbox.jsonl（2MiB 改名轮转，保留 qq-inbox.1/2.jsonl；注入的帧不会被二次录制）；纯旁路：写失败仅 warn 限频，绝不影响回复管线；默认关闭——零文件零开销', label: '入站事件录制', labelNote: '录制收到的消息', en: { label: 'Record inbound events', labelNote: 'Record received messages' } },
    inboxRedact: { desc: '录制脱敏：落盘前把帧中 6 位以上的数字串（QQ 号/群号等）脱敏为前 3 位+****（数字型 id 字段一并处理），便于把录制文件发给别人排查；默认开启', label: '录制脱敏', labelNote: '录制时给号码打码', showIf: { key: 'recordInbound', value: true }, en: { label: 'Redact recordings', labelNote: 'Mask ids when recording' } },
    injectEnabled: { desc: '事件注入通道（仅调试用——信任边界：注入是调试通道，勿在生产开启）：开启后监听 stateDir/qq-inject.jsonl，有新行就喂进真实入站管线（trace 事件标 stage=inject）；启动时已存在的历史行跳过并记一条说明；默认关闭', label: '事件注入（仅调试）', labelNote: '离线注入消息，调试用', en: { label: 'Event injection (debug only)', labelNote: 'Inject messages offline for debugging' } },
    injectDryRun: { desc: '注入干跑：true（默认）=注入回合触发的全部出站写操作（发消息/撤回等，含异步模型回合的最终回复——拦截点在出站动作层）被拦截计数、原文进 trace 事件、绝不真发 QQ；false=注入内容会真实发送，仅限隔离环境实验', label: '注入 dry-run', labelNote: '注入不真发，仅测试', showIf: { key: 'injectEnabled', value: true }, en: { label: 'Injection dry-run', labelNote: 'Injection does not really send; testing only' } },
    logLevel: { desc: '控制台日志级别门槛（debug < info < warn < error）：低于该级别的日志不输出。debug=全部输出（含「session 事件早退」等调试行）；info=常规信息（启动、连接建立、meta 事件等，默认）；warn=仅警告与错误；error=仅错误', label: '日志级别', labelNote: '（全量/常规/警告/错误）', optionLabels: { debug: 'debug', info: 'info', warn: 'warn', error: 'error' }, en: { label: 'Log level', labelNote: ' (full/normal/warnings/errors)', optionLabels: { debug: 'debug', info: 'info', warn: 'warn', error: 'error' } } },
};
function withDesc(key, node) {
    const desc = SETTINGS_FIELDS[key]?.desc;
    return desc === undefined ? node : node.description?.(desc) ?? node;
}
const toolSwitchSchemaFields = (items) => Object.fromEntries(items.map(item => [item.key, withDesc(item.key, z.boolean().default(item.on))]));
export const Config = z.object({
    mode: withDesc('mode', z.union([z.const('forward'), z.const('reverse')]).default('forward')),
    reverseUrl: withDesc('reverseUrl', z.string().default(DEFAULT_REVERSE_URL)),
    url: withDesc('url', z.string().default('ws://127.0.0.1:3001')),
    accessToken: withDesc('accessToken', z.string().role('secret').default('')),
    napcatUrl: withDesc('napcatUrl', z.string().default('http://127.0.0.1:6099')),
    napcatToken: withDesc('napcatToken', z.string().role('secret').default('')),
    reconnectMaxAttempts: z.number().default(100)
        .description('forward 模式重连上限：连续失败达到该次数后放弃重连并打印恢复指引；0 = 无限重试（退避间隔封顶 60s）'),
    botQQ: withDesc('botQQ', z.string().default('')),
    requireMention: withDesc('requireMention', z.boolean().default(false)),
    replyCountsAsMention: withDesc('replyCountsAsMention', z.boolean().default(false)),
    atAllCountsAsMention: withDesc('atAllCountsAsMention', z.boolean().default(false)),
    reactionOnMention: withDesc('reactionOnMention', z.boolean().default(false)),
    reactionEmoji: withDesc('reactionEmoji', z.number().default(178)),
    wakeNamesAdmin: withDesc('wakeNamesAdmin', z.array(z.string()).default([])),
    wakeNamesMember: withDesc('wakeNamesMember', z.array(z.string()).default([])),
    gifFramesEnabled: withDesc('gifFramesEnabled', z.boolean().default(true)),
    promptStyle: withDesc('promptStyle', z.union([z.const('tag'), z.const('plain')]).default('tag')),
    unknownCommand: withDesc('unknownCommand', z.union([z.const('intercept'), z.const('passthrough')]).default('passthrough')),
    newMessagePolicy: withDesc('newMessagePolicy', z.union([z.const('queue'), z.const('steer')]).default('steer')),
    autoSteerPolicy: withDesc('autoSteerPolicy', z.union([z.const('admin'), z.const('all')]).default('admin')),
    deferredTimeoutMs: withDesc('deferredTimeoutMs', z.number().default(600_000)),
    inboxQueueEnabled: withDesc('inboxQueueEnabled', z.boolean().default(true)),
    inboundMergeEnabled: withDesc('inboundMergeEnabled', z.boolean().default(false)),
    inboxQueueDelayMs: withDesc('inboxQueueDelayMs', z.number().default(600)),
    inboxQueueMaxWaitMs: withDesc('inboxQueueMaxWaitMs', z.number().default(3000)),
    bystanderEnabled: withDesc('bystanderEnabled', z.boolean().default(false)),
    bystanderCapacity: withDesc('bystanderCapacity', z.number().default(50)),
    bystanderTopics: withDesc('bystanderTopics', z.array(z.string()).default([])),
    bystanderCooldownMinutes: withDesc('bystanderCooldownMinutes', z.number().default(45)),
    bystanderDailyLimit: withDesc('bystanderDailyLimit', z.number().default(20)),
    allowFrom: withDesc('allowFrom', z.array(z.string()).default([])),
    groupAllowFrom: withDesc('groupAllowFrom', z.array(z.string()).default([])),
    adminUsers: withDesc('adminUsers', z.array(z.string()).default([])),
    allowAllUsers: withDesc('allowAllUsers', z.boolean().default(true)),
    allowAllGroups: withDesc('allowAllGroups', z.boolean().default(false)),
    ignoreSelf: withDesc('ignoreSelf', z.boolean().default(true)),
    interimMessages: withDesc('interimMessages', z.boolean().default(true)),
    interimRecallMs: withDesc('interimRecallMs', z.number().default(90_000)),
    interimRecall: withDesc('interimRecall', z.boolean().default(false)),
    sendErrorNotice: withDesc('sendErrorNotice', z.boolean().default(false)),
    notices: z.object({
        steerAccepted: z.union([z.boolean(), z.string()]).default(false)
            .description('steer 模式下补充指令受理后的自动回执文案：false=不发自动回执；true/缺省=默认文案；非空 string=自定义文案（/steer 命令确认同样改用，false 时不影响命令确认）；空串=不发'),
        queue: z.union([z.boolean(), z.string()]).default(false)
            .description('消息排队提示文案（每个运行回合至多一条）：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        newSession: z.union([z.boolean(), z.string()]).default(false)
            .description('/new 后的提示文案：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        answerAccepted: z.union([z.boolean(), z.string()]).default(true)
            .description('问题回答回执（✔ 已提交回答）文案：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        approvalAccepted: z.union([z.boolean(), z.string()]).default(true)
            .description('权限审批回执（✅ 已放行 / 已拒绝）文案：false=不发；true/缺省=按结果发默认文案；非空 string=自定义文案；空串=不发'),
        deferredTimeout: z.union([z.boolean(), z.string()]).default(true)
            .description('等待模型回复超时提示文案：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        rateLimited: z.union([z.boolean(), z.string()]).default(true)
            .description('消息太频繁频控提示文案（每窗口至多一条）：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
    }).default({})
        .description('自动回执开关/自定义文案集合；缺省：插话/排队/新会话提示关，答案/审批/超时/频控提示开'),
    segments: z.object({
        enabled: z.boolean().default(false)
            .description('qq_send_segments 分段发送工具开关：true=工具可用；false（默认）=工具下线（模型不可见，无法调用；正文仍按空行自动分条）'),
        intervalMs: z.number().min(0).max(3000).default(0)
            .description('分段消息相邻两段的发送间隔（毫秒，0–3000，默认 0）：0 = 自动跟随正文分条节奏（按下一段字数算、带随机抖动）；大于 0 = 固定间隔；qq_send_segments 的 intervalMs 参数可按次临时覆盖（同样截断到 0–3000）'),
    }).default({})
        .description('qq_send_segments 分段发送配置；缺省 = 工具关闭、间隔 0（跟随正文分条节奏）'),
    bubblesEnabled: withDesc('bubblesEnabled', z.boolean().default(true)),
    bubbleGapBaseMs: withDesc('bubbleGapBaseMs', z.number().min(1).max(2000).default(150)),
    bubbleGapJitter: withDesc('bubbleGapJitter', z.number().min(0).max(1).default(0.25)),
    bubbleGapMinMs: withDesc('bubbleGapMinMs', z.number().min(0).max(60000).default(400)),
    bubbleGapMaxMs: withDesc('bubbleGapMaxMs', z.number().min(0).max(60000).default(6000)),
    rateLimitPerMinute: withDesc('rateLimitPerMinute', z.number().default(30)),
    sensitivePatterns: withDesc('sensitivePatterns', z.array(z.string()).default([])),
    napcatApiFileRoots: withDesc('napcatApiFileRoots', z.array(z.string()).default([])),
    mediaDirEnabled: z.boolean().default(false)
        .description('自定义媒体目录开关：关（默认）= 用默认目录 <dsh-home>/lingyu-bot/media，下面的路径不生效；开 = 用下面配置的目录'),
    mediaDir: z.string().default('~/.dsh/lingyu-bot/media')
        .description('媒体文件目录（收下来的图/语音/视频/文件，按类型分子目录）；留空默认 <dsh-home>/lingyu-bot/media'),
    assetDirEnabled: withDesc('assetDirEnabled', z.boolean().default(false)),
    assetDir: withDesc('assetDir', z.string().default('')),
    stateDir: z.string().default('~/.dsh/lingyu-bot/data')
        .description('状态文件目录（会话映射、已见、尾巴、回复 id、退休名单、trace/inbox 这些 json）；留空默认 <dsh-home>/lingyu-bot/data。只能在启动前改：直接改 settings.json 后重启 App，运行中设置接口会拒绝改这个键'),
    tempTtlHours: z.number().default(6)
        .description('入站临时媒体文件保留时长（小时），到期自动清理'),
    outboundImageMaxBytes: withDesc('outboundImageMaxBytes', z.number().default(OUTBOUND_IMAGE_MAX_BYTES)),
    inboundImageMaxPx: withDesc('inboundImageMaxPx', z.number().default(INBOUND_IMAGE_MAX_PX)),
    maxVoiceBytes: withDesc('maxVoiceBytes', z.number().default(VOICE_MAX_BYTES)),
    maxFileBytes: withDesc('maxFileBytes', z.number().default(MEDIA_MAX_BYTES)),
    sttEnabled: withDesc('sttEnabled', z.boolean().default(true)),
    sttEngine: withDesc('sttEngine', z.union([z.const('auto'), z.const('openai'), z.const('whisper-cpp'), z.const('custom'), z.const('dsh')]).default('auto')),
    sttCommand: withDesc('sttCommand', z.string().default('')),
    sttArgs: withDesc('sttArgs', z.array(z.string()).default([])),
    sttModel: withDesc('sttModel', z.string().default('small')),
    sttModelCpp: withDesc('sttModelCpp', z.string().default('small')),
    sttTimeoutMs: z.number().default(60_000)
        .description('单次转写超时（毫秒，默认 60000）；超时后占位即终态，不追加转写'),
    textImageThreshold: withDesc('textImageThreshold', z.number().default(350)),
    textImageEnabled: withDesc('textImageEnabled', z.boolean().default(true)),
    cardFooter: withDesc('cardFooter', z.string().default('灵雨机器人')),
    fontFiles: withDesc('fontFiles', z.array(z.string()).default([])),
    fontFamilies: withDesc('fontFamilies', z.array(z.string()).default([])),
    monoFamilies: z.array(z.string()).default([])
        .description('t2i 渲染器代码文本优先使用的等宽字体家族名（优先于 fontFamilies 与平台默认，如 Cascadia Code / Consolas）'),
    agentPreset: withDesc('agentPreset', z.string().default('')),
    agentPresetGroup: withDesc('agentPresetGroup', z.string().default('')),
    ...toolSwitchSchemaFields(MEMBER_TOOL_SWITCHES),
    memberNapcatActions: withDesc('memberNapcatActions', z.array(z.string()).default(['delete_msg', 'get_forward_msg'])),
    napcatApiAllow: withDesc('napcatApiAllow', z.array(z.string()).default([...DEFAULT_NAPCAT_API_ALLOW])),
    ...toolSwitchSchemaFields(TOOL_SWITCHES.filter(item => item.key !== 'segments.enabled')),
    askCardRelayEnabled: withDesc('askCardRelayEnabled', z.boolean().default(true)),
    approvalRelayEnabled: withDesc('approvalRelayEnabled', z.boolean().default(true)),
    workspacePath: withDesc('workspacePath', z.string().default('')),
    groupWorkspacePath: withDesc('groupWorkspacePath', z.string().default('')),
    dmPromptMode: withDesc('dmPromptMode', z.union([z.const('scan'), z.const('paths')]).default('paths')),
    dmPromptFile: withDesc('dmPromptFile', z.array(z.string()).default(['~/.dsh/lingyu-bot/prompts/dm.md'])),
    dmPromptDirs: withDesc('dmPromptDirs', z.array(z.string()).default([])),
    groupPromptMode: withDesc('groupPromptMode', z.union([z.const('scan'), z.const('paths')]).default('paths')),
    groupPromptFile: withDesc('groupPromptFile', z.array(z.string()).default(['~/.dsh/lingyu-bot/prompts/group.md'])),
    groupPromptDirs: withDesc('groupPromptDirs', z.array(z.string()).default([])),
    chatTailsEnabled: withDesc('chatTailsEnabled', z.boolean().default(true)),
    chatTailsMaxMessages: withDesc('chatTailsMaxMessages', z.number().min(1).max(50).default(8)),
    newSessionGreeting: withDesc('newSessionGreeting', z.boolean().default(true)),
    firstMessageAsUser: withDesc('firstMessageAsUser', z.boolean().default(true)),
    titleSyncEnabled: withDesc('titleSyncEnabled', z.boolean().default(false)),
    inboundFileMaxBytes: withDesc('inboundFileMaxBytes', z.number().default(INBOUND_FILE_MAX_BYTES)),
    allowPrivateHosts: withDesc('allowPrivateHosts', z.boolean().default(true)),
    fileRefRoots: z.array(z.string()).default([])
        .description('允许复制的 file:// 源根目录列表；空数组（默认）拒绝所有入站 file:// ref；路径按 realpath 校验，必须在这些根目录内'),
    allowCidrs: z.array(z.string()).default([])
        .description('可选 CIDR 白名单（IPv4/IPv6，如 100.64.0.0/10、fd7a:115c:a1e0：/48）：只放行这些私网段，其他私网/环回仍拒绝；空数组保持原行为'),
    chatIdleEvictDays: withDesc('chatIdleEvictDays', z.number().default(0)),
    dedupWindowSeconds: z.number().default(300)
        .description('入站消息去重窗口：同一会话内相同 message_id 在该窗口内重投（断线重连重放等）只处理第一条，后续静默跳过并记 debug；仅对会触发回复处理的消息事件生效（notice/meta 类不经过此闸）；0 = 禁用去重'),
    actionRatePerMinute: z.number().default(20)
        .description('主动写操作每分钟全桥合计上限：约束 qq_send_image/voice/video/file/segments 与 qq_send_forward 等工具发起的主动发送（回合内的被动回复/interim/通知不受此闸，由 rateLimitPerMinute 与离线队列上限约束）；超限拒发并记 warn 与审计；0 = 禁用分钟限额'),
    actionRatePerDay: z.number().default(500)
        .description('主动写操作每日（本地自然日）全桥合计上限：口径同 actionRatePerMinute；超限拒发并记 warn 与审计，次日自动恢复；0 = 禁用日限额'),
    actionAuditEnabled: withDesc('actionAuditEnabled', z.boolean().default(true)),
    outboundDefenseEnabled: withDesc('outboundDefenseEnabled', z.boolean().default(true)),
    asideOnlySilentEnabled: withDesc('asideOnlySilentEnabled', z.boolean().default(true)),
    hostTurnSilent: withDesc('hostTurnSilent', z.boolean().default(false)),
    traceEnabled: withDesc('traceEnabled', z.boolean().default(false)),
    traceLevel: z.union([z.const('debug'), z.const('warn')]).default('debug')
        .description('追踪事件级别：debug=记录全部决策事件；warn=仅记录 ok:false（被拒/失败/丢弃）事件'),
    recordInbound: withDesc('recordInbound', z.boolean().default(false)),
    inboxRedact: withDesc('inboxRedact', z.boolean().default(true)),
    injectEnabled: withDesc('injectEnabled', z.boolean().default(false)),
    injectDryRun: withDesc('injectDryRun', z.boolean().default(true)),
    androidAccessibilityEnabled: withDesc('androidAccessibilityEnabled', z.boolean().default(true)),
    androidAccessibilityService: withDesc('androidAccessibilityService', z.string().default('')),
    initiativeEnabled: withDesc('initiativeEnabled', z.boolean().default(true)),
    initiativeFollowPrivate: withDesc('initiativeFollowPrivate', z.boolean().default(true)),
    initiativeChatIds: withDesc('initiativeChatIds', z.string().default('')),
    initiativeCooldownMinMinutes: withDesc('initiativeCooldownMinMinutes', z.number().default(10)),
    initiativeCooldownMaxMinutes: withDesc('initiativeCooldownMaxMinutes', z.number().default(60)),
    initiativeQuietStart: withDesc('initiativeQuietStart', z.number().default(23)),
    initiativeQuietEnd: withDesc('initiativeQuietEnd', z.number().default(8)),
    initiativeText: withDesc('initiativeText', z.string().default('')),
    logLevel: withDesc('logLevel', z.union([z.const('debug'), z.const('info'), z.const('warn'), z.const('error')]).default('info')),
});
export const SETTINGS_NOTICES = [
    { key: 'steerAccepted', label: '插话提示', enLabel: 'Steer notice', afterField: 'autoSteerPolicy', noDivider: true, def: '✅ 已作为补充指令提交，模型下一步读取。' },
    { key: 'queue', label: '排队提示', enLabel: 'Queue notice', afterField: 'newMessagePolicy', def: '⏳ 当前任务运行中，新消息已排队，结束后依次处理。' },
    { key: 'newSession', label: '新会话提示', enLabel: 'New-session notice', def: '✅ 已开启新会话。' },
    { key: 'answerAccepted', label: '回答提示', enLabel: 'Answer notice', group: 'behavior', labelNote: '答完提问后回一句确认；在权限页工具开关打开提问卡转发后出现', showIf: { key: 'askCardRelayEnabled', value: true }, def: '✔ 已提交回答' },
    { key: 'approvalAccepted', label: '审批提示', enLabel: 'Approval notice', group: 'behavior', labelNote: '回复审批卡后回一句确认；在权限页工具开关打开权限审批转发后出现', showIf: { key: 'approvalRelayEnabled', value: true }, def: '✅ 已放行，这次执行照常进行。' },
    { key: 'rateLimited', label: '限流提示', enLabel: 'Rate-limit notice', beforeField: 'rateLimitPerMinute', showUnlessZero: 'rateLimitPerMinute', def: '⏳ 消息太频繁，请稍后再试。' },
    { key: 'deferredTimeout', label: '超时补发提示', enLabel: 'Timeout notice', beforeField: 'deferredTimeoutMs', showUnlessZero: 'deferredTimeoutMs', def: '⏳ 等待模型回复超时（约 X 秒），任务仍在后台运行；完成后自动补发，发 /stop 可停止。' },
];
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
