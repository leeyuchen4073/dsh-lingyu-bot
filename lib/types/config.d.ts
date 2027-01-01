import type Z from '@deepseek-ai/schemastery';
import { BILI_TOOL_SPECS, TIEBA_TOOL_SPECS } from './settings-meta.js';
import type { ToolSpec } from './settings-meta.js';
export type MemberToolConfigKey = ToolSpec['memberKey'];
export type ToolConfigKey = Exclude<ToolSpec['globalKey'], 'segments.enabled'>;
type ToolSwitchFields = {
    [K in MemberToolConfigKey | ToolConfigKey]: boolean;
};
type BiliToolConfigKey = (typeof BILI_TOOL_SPECS)[number]['key'];
type BiliToolSwitchFields = {
    [K in BiliToolConfigKey]: boolean;
};
type TiebaToolConfigKey = (typeof TIEBA_TOOL_SPECS)[number]['key'];
type TiebaToolSwitchFields = {
    [K in TiebaToolConfigKey]: boolean;
};
export interface Config extends ToolSwitchFields, BiliToolSwitchFields, TiebaToolSwitchFields {
    biliToolsEnabled: boolean;
    tiebaToolsEnabled: boolean;
    toolCmd: boolean;
    mode: 'reverse' | 'forward';
    reverseUrl: string;
    url: string;
    accessToken: string;
    napcatUrl: string;
    napcatToken: string;
    reconnectMaxAttempts: number;
    botQQ: string;
    requireMention: boolean;
    replyCountsAsMention: boolean;
    atAllCountsAsMention: boolean;
    reactionOnMention: boolean;
    reactionEmoji: number;
    wakeNamesAdmin: string[];
    wakeNamesMember: string[];
    gifFramesEnabled: boolean;
    gifFramesColumns: number;
    gifFramesRows: number;
    promptStyle: 'tag' | 'plain';
    unknownCommand: 'intercept' | 'passthrough';
    newMessagePolicy: 'queue' | 'steer';
    autoSteerPolicy: 'admin' | 'all';
    deferredTimeoutMs: number;
    inboxQueueEnabled: boolean;
    inboundMergeEnabled: boolean;
    inboxQueueDelayMs: number;
    inboxQueueMaxWaitMs: number;
    bystanderEnabled: boolean;
    bystanderCapacity: number;
    bystanderTopics: string[];
    bystanderCooldownMinutes: number;
    bystanderDailyLimit: number;
    allowFrom: string[];
    groupAllowFrom: string[];
    adminUsers: string[];
    allowAllUsers: boolean;
    allowAllGroups: boolean;
    ignoreSelf: boolean;
    interimMessages: boolean;
    interimRecallMs: number;
    interimRecall: boolean;
    sendErrorNotice: boolean;
    notices: {
        steerAccepted?: boolean | string;
        queue?: boolean | string;
        newSession?: boolean | string;
        answerAccepted?: boolean | string;
        approvalAccepted?: boolean | string;
        deferredTimeout?: boolean | string;
        rateLimited?: boolean | string;
    };
    segments: {
        enabled: boolean;
        intervalMs: number;
    };
    bubblesEnabled: boolean;
    bubbleGapBaseMs: number;
    bubbleGapJitter: number;
    bubbleGapMinMs: number;
    bubbleGapMaxMs: number;
    rateLimitPerMinute: number;
    sensitivePatterns: string[];
    napcatApiFileRoots: string[];
    mediaDirEnabled: boolean;
    mediaDir: string;
    assetDirEnabled: boolean;
    assetDir: string;
    stateDir: string;
    tempTtlHours: number;
    outboundImageMaxBytes: number;
    inboundImageMaxPx: number;
    maxVoiceBytes: number;
    maxFileBytes: number;
    sttEnabled: boolean;
    sttEngine: 'auto' | 'openai' | 'whisper-cpp' | 'custom' | 'dsh';
    sttCommand: string;
    sttArgs: string[];
    sttModel: string;
    sttModelCpp: string;
    sttTimeoutMs: number;
    textImageEnabled: boolean;
    textImageThreshold: number;
    cardFooter: string;
    textImageMaxChars: number;
    textImageCharTolerance: number;
    cardStatusBarColor: string;
    cardBackgroundColor: string;
    fontFiles: string[];
    fontFamilies: string[];
    monoFamilies: string[];
    agentPreset: string;
    agentPresetGroup: string;
    memberNapcatActions: string[];
    napcatApiAllow: string[];
    askCardRelayEnabled: boolean;
    approvalRelayEnabled: boolean;
    workspacePath: string;
    groupWorkspacePath: string;
    dmPromptMode: 'scan' | 'paths';
    dmPromptFile: string[];
    dmPromptDirs: string[];
    groupPromptMode: 'scan' | 'paths';
    groupPromptFile: string[];
    groupPromptDirs: string[];
    chatTailsEnabled: boolean;
    chatTailsMaxMessages: number;
    newSessionGreeting: boolean;
    firstMessageAsUser: boolean;
    titleSyncEnabled: boolean;
    inboundFileMaxBytes: number;
    allowPrivateHosts: boolean;
    fileRefRoots: string[];
    allowCidrs: string[];
    chatIdleEvictDays: number;
    dedupWindowSeconds: number;
    actionRatePerMinute: number;
    actionRatePerDay: number;
    actionAuditEnabled: boolean;
    outboundDefenseEnabled: boolean;
    asideOnlySilentEnabled: boolean;
    hostTurnSilent: boolean;
    traceEnabled: boolean;
    traceLevel: 'debug' | 'warn';
    recordInbound: boolean;
    inboxRedact: boolean;
    injectEnabled: boolean;
    injectDryRun: boolean;
    androidAccessibilityEnabled: boolean;
    androidAccessibilityService: string;
    initiativeEnabled: boolean;
    initiativeFollowPrivate: boolean;
    initiativeChatIds: string;
    initiativeCooldownMinMinutes: number;
    initiativeCooldownMaxMinutes: number;
    initiativeQuietStart: number;
    initiativeQuietEnd: number;
    initiativeText: string;
    logLevel: 'debug' | 'info' | 'warn' | 'error';
}
/** 默认受限用户可用工具（16 个全部开启，含合并转发、临时免打扰、注入）。 */
export declare const DEFAULT_MEMBER_ALLOWED_TOOLS: readonly string[];
/** 参与受限用户开关的 16 个 qq_* 工具。 */
export declare const ALL_MEMBER_TOOL_NAMES: readonly string[];
export declare function memberAllowedToolsOf(config: Partial<Pick<Config, MemberToolConfigKey>>): string[];
/** 工具总开关（全局）：qq_send_segments 复用既有 segments.enabled，其余各一个布尔。 */
export declare const TOOL_SWITCHES: ReadonlyArray<{
    tool: string;
    key: string;
    on: boolean;
}>;
/** B站工具当前是否注册：总开关关掉全部不注册；总开关打开时按各工具开关（未配置按工具默认）。 */
export declare function biliToolEnabledOf(config: Partial<Config>, tool: string): boolean;
/** 贴吧工具当前是否注册：总开关关掉全部不注册；总开关打开时按各工具开关（未配置按默认开）。 */
export declare function tiebaToolEnabledOf(config: Partial<Config>, tool: string): boolean;
export declare function toolEnabledOf(config: Partial<Config>, tool: string): boolean;
export declare function resolveMediaDir(raw: string): string;
export declare function resolveAssetDir(raw: string): string;
export declare function defaultPluginRoot(): string;
export declare function defaultMediaDir(): string;
export declare function defaultAssetDir(): string;
export declare function defaultStateDir(): string;
export declare function ensureDefaultPromptFiles(): void;
export declare function defaultHistoryDir(): string;
export declare function resolveStateDir(raw: string): string;
export declare function dshHome(): string;
/** 反向 WS 默认监听地址（与旧默认 host 127.0.0.1 + port 8643 等价）。 */
export declare const DEFAULT_REVERSE_URL = "ws://127.0.0.1:8643";
/** 校验反向 WS 监听地址；合法返回 undefined，非法返回中文原因（不抛错）。 */
export declare function reverseListenUrlError(raw: unknown): string | undefined;
/** 解析反向 WS 监听 host/port；无效（含空串/非字符串）回退默认 127.0.0.1:8643，永不抛错。 */
export declare function reverseListenAddress(raw: unknown): {
    host: string;
    port: number;
};
/** 校验正向 WS 连接地址（ws:// 或 wss://，端口可省略）；合法返回 undefined，非法返回中文原因。 */
export declare function forwardUrlError(raw: unknown): string | undefined;
export declare function unknownConfigKeys(config: unknown): string[];
export declare const Config: Z<Config>;
export type SettingsFieldKind = 'enum' | 'number' | 'boolean' | 'string' | 'stringArray' | 'object';
/** 可经 remote 读写的键 = Config schema 的全部键（新增键不会漏；设置页只渲染分组里列出的字段）。 */
export declare function isValidRegex(pattern: unknown): pattern is string;
/** 按设置面板顺序重排 settings.json 顶层键（面板里没列的键保持原顺序跟在后面）。 */
export declare function orderSettingsData(raw: Record<string, unknown>): Record<string, unknown>;
export declare function settingsKeys(): string[];
/** 有效默认值：直接让 schema 填一遍，避免与 Config 定义漂移。 */
export declare function settingsDefaults(): Record<string, unknown>;
export declare function settingsKindOf(key: string): SettingsFieldKind | undefined;
export declare function settingsEnumOf(key: string): string[] | undefined;
/** 嵌套对象（notices / segments）的键；来自 schema 的 dict。 */
export declare function settingsSubKeys(key: string): string[];
/** 数值字段的校验范围：元数据显式范围优先，其次 schema min/max，再无则下限 0。 */
export declare function settingsNumberRange(key: string): readonly [number, number?];
export declare function settingsSecretKeys(): string[];
export {};
