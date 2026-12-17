import type Z from '@deepseek-ai/schemastery';
export interface Config {
    mode: 'reverse' | 'forward';
    reverseUrl: string;
    url: string;
    accessToken: string;
    reconnectMaxAttempts: number;
    botQQ: string;
    requireMention: boolean;
    pokeEnabled: boolean;
    replyCountsAsMention: boolean;
    atAllCountsAsMention: boolean;
    reactionOnMention: boolean;
    reactionEmoji: number;
    wakeNamesAdmin: string[];
    wakeNamesMember: string[];
    gifFramesEnabled: boolean;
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
    dmPolicy: 'open' | 'allowlist';
    groupPolicy: 'open' | 'allowlist';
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
    restrictedMemberPrefix: boolean;
    sensitivePatterns: string[];
    napcatApiAllow: string[];
    napcatApiFileRoots: string[];
    mediaDirEnabled: boolean;
    mediaDir: string;
    assetDirEnabled: boolean;
    assetDir: string;
    stateDir: string;
    tempTtlHours: number;
    outboundImageMaxBytes: number;
    maxVoiceBytes: number;
    maxFileBytes: number;
    inboundImageMaxPx: number;
    sttEnabled: boolean;
    sttEngine: 'auto' | 'openai' | 'whisper-cpp' | 'custom' | 'dsh';
    sttCommand: string;
    sttArgs: string[];
    sttModel: string;
    sttModelCpp: string;
    sttTimeoutMs: number;
    initiativeEnabled: boolean;
    initiativeFollowPrivate: boolean;
    initiativeChatIds: string;
    initiativeIntervalMinutes: number;
    initiativeCooldownMinMinutes: number;
    initiativeCooldownMaxMinutes: number;
    initiativeSkipAfterChatMinutes: number;
    initiativeSkipAfterChatJitter: number;
    initiativeQuietStart: number;
    initiativeQuietEnd: number;
    initiativeText: string;
    textImageThreshold: number;
    textImageEnabled: boolean;
    cardFooter: string;
    fontFiles: string[];
    fontFamilies: string[];
    monoFamilies: string[];
    agentPreset: string;
    agentPresetGroup: string;
    memberTools: 'none' | 'all';
    askCardRelayEnabled: boolean;
    approvalRelayEnabled: boolean;
    workspacePath: string;
    groupWorkspacePath: string;
    startupResumeEnabled: boolean;
    forceSessionId: string;
    forceSessionEnabled: boolean;
    dmPromptFile: string;
    groupPromptFile: string;
    memoryFilesEnabled: boolean;
    memoryFiles: string[];
    chatTailsEnabled: boolean;
    chatTailsMaxMessages: number;
    newSessionGreeting: boolean;
    firstMessageAsUser: boolean;
    titleSyncEnabled: boolean;
    inboundFileMaxBytes: number;
    chatIdleEvictDays: number;
    allowPrivateHosts: boolean;
    fileRefRoots: string[];
    allowCidrs: string[];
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
    logLevel: 'debug' | 'info' | 'warn' | 'error';
}
export declare function resolveMediaDir(raw: string): string;
export declare function resolveAssetDir(raw: string): string;
export declare function defaultPluginRoot(): string;
export declare function defaultMediaDir(): string;
export declare function defaultAssetDir(): string;
export declare function defaultStateDir(): string;
export declare function defaultHistoryDir(): string;
export declare function resolveStateDir(raw: string): string;
export declare function dshHome(): string;
/** 反向 WS 默认监听地址（与旧默认 host 127.0.0.1 + port 8643 等价）。 */
export declare const DEFAULT_REVERSE_URL = "ws://127.0.0.1:8643";
export declare const Config: Z<Config>;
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
export interface SettingsFieldText {
    label?: string;
    labelNote?: string;
    hint?: string;
    hintByValue?: Record<string, string>;
    placeholder?: string;
    optionLabels?: Record<string, string>;
}
export interface SettingsFieldUi extends SettingsFieldText {
    label: string;
    showIf?: {
        key: string;
        value: string | boolean | readonly (string | boolean)[];
    };
    split?: 'line';
    oneLine?: boolean;
    pair?: boolean;
    fullWidth?: boolean;
    dividerBefore?: boolean;
    noDivider?: boolean;
    hideLabel?: boolean;
    standalone?: boolean;
    workspace?: boolean;
    /** 生效时机徽标：改动后与已保存值不同时显示；缺省不设 */
    appliesOn?: 'restart' | 'newSession';
    /** 显式校验范围；缺省时数值字段取 schema 的 min/max，再无则 ≥0 */
    range?: readonly [number, number?];
    en?: SettingsFieldText;
}
export interface SettingsSectionMeta {
    id: string;
    title: string;
    enTitle: string;
    keys: readonly string[];
}
export interface SettingsGroupMeta {
    id: string;
    title: string;
    enTitle: string;
    headerless?: boolean;
    sections?: readonly SettingsSectionMeta[];
    fields: readonly string[];
}
export interface SettingsNoticeMeta {
    key: string;
    label: string;
    enLabel: string;
    def: string;
    labelNote?: string;
    group?: 'behavior' | 'general' | 'session';
    afterField?: string;
    beforeField?: string;
    showIf?: {
        key: string;
        value: string | boolean;
    };
    noDivider?: boolean;
}
export declare const SETTINGS_GROUPS: readonly SettingsGroupMeta[];
export declare const SETTINGS_FIELDS: Readonly<Record<string, SettingsFieldUi>>;
export declare const SETTINGS_NOTICES: readonly SettingsNoticeMeta[];
export type SettingsFieldKind = 'enum' | 'number' | 'boolean' | 'string' | 'stringArray' | 'object';
/** 可经 remote 读写的键 = Config schema 的全部键（新增键不会漏；设置页只渲染分组里列出的字段）。 */
export declare function isValidRegex(pattern: unknown): pattern is string;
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
