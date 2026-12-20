import type Z from '@deepseek-ai/schemastery';
declare const TOOL_SPECS: readonly [{
    readonly tool: "qq_send_text";
    readonly memberKey: "memberToolSendText";
    readonly globalKey: "toolSendText";
    readonly label: "发消息";
    readonly en: "Send message";
}, {
    readonly tool: "qq_send_image";
    readonly memberKey: "memberToolSendImage";
    readonly globalKey: "toolSendImage";
    readonly label: "发图片";
    readonly en: "Send image";
}, {
    readonly tool: "qq_sticker";
    readonly memberKey: "memberToolSticker";
    readonly globalKey: "toolSticker";
    readonly label: "发贴图";
    readonly en: "Send sticker";
}, {
    readonly tool: "qq_send_voice";
    readonly memberKey: "memberToolSendVoice";
    readonly globalKey: "toolSendVoice";
    readonly label: "发语音";
    readonly en: "Send voice";
}, {
    readonly tool: "qq_send_video";
    readonly memberKey: "memberToolSendVideo";
    readonly globalKey: "toolSendVideo";
    readonly label: "发视频";
    readonly en: "Send video";
}, {
    readonly tool: "qq_send_file";
    readonly memberKey: "memberToolSendFile";
    readonly globalKey: "toolSendFile";
    readonly label: "发文件";
    readonly en: "Send file";
}, {
    readonly tool: "qq_send_segments";
    readonly memberKey: "memberToolSendSegments";
    readonly globalKey: "segments.enabled";
    readonly label: "分段发送";
    readonly en: "Send as segments";
    readonly globalOn: false;
    readonly memberNote: "须在工具开关开启分段发送";
    readonly memberEnNote: "Requires the global switch";
}, {
    readonly tool: "qq_poke";
    readonly memberKey: "memberToolPoke";
    readonly globalKey: "toolPoke";
    readonly label: "戳一戳";
    readonly en: "Poke";
}, {
    readonly tool: "qq_group_history";
    readonly memberKey: "memberToolGroupHistory";
    readonly globalKey: "toolGroupHistory";
    readonly label: "群历史";
    readonly en: "Group history";
}, {
    readonly tool: "qq_history_search";
    readonly memberKey: "memberToolHistorySearch";
    readonly globalKey: "toolHistorySearch";
    readonly label: "搜聊天记录";
    readonly en: "Search chat history";
}, {
    readonly tool: "qq_react";
    readonly memberKey: "memberToolReact";
    readonly globalKey: "toolReact";
    readonly label: "贴表情";
    readonly en: "React to messages";
}, {
    readonly tool: "qq_recall";
    readonly memberKey: "memberToolRecall";
    readonly globalKey: "toolRecall";
    readonly label: "消息撤回";
    readonly en: "Message recall";
}, {
    readonly tool: "qq_napcat_api";
    readonly memberKey: "memberToolNapcatApi";
    readonly globalKey: "toolNapcatApi";
    readonly label: "NapCat API 调用";
    readonly en: "NapCat API";
    readonly memberNote: "放行动作在下方编辑";
    readonly memberEnNote: "Allowed actions below";
}, {
    readonly tool: "qq_send_forward";
    readonly memberKey: "memberToolSendForward";
    readonly globalKey: "toolSendForward";
    readonly label: "合并转发";
    readonly en: "Send merged forwards";
}, {
    readonly tool: "qq_silent";
    readonly memberKey: "memberToolSilent";
    readonly globalKey: "toolSilent";
    readonly label: "临时免打扰";
    readonly en: "Temporary silent";
}, {
    readonly tool: "qq_inject";
    readonly memberKey: "memberToolInject";
    readonly globalKey: "toolInject";
    readonly label: "注入消息";
    readonly en: "Inject message";
}];
type ToolSpec = (typeof TOOL_SPECS)[number];
export type MemberToolConfigKey = ToolSpec['memberKey'];
export type ToolConfigKey = Exclude<ToolSpec['globalKey'], 'segments.enabled'>;
type ToolSwitchFields = {
    [K in MemberToolConfigKey | ToolConfigKey]: boolean;
};
export interface Config extends ToolSwitchFields {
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
    textImageThreshold: number;
    textImageEnabled: boolean;
    cardFooter: string;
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
export declare const MEMBER_TOOL_SWITCHES: ReadonlyArray<{
    tool: string;
    key: MemberToolConfigKey;
    on: boolean;
}>;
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
/** 工具总开关当前是否开启（未配置字段按默认；qq_send_segments 读 segments.enabled）。 */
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
export interface SettingsFieldText {
    label?: string;
    labelNote?: string;
    noteByValue?: Record<string, string>;
    hint?: string;
    hintByValue?: Record<string, string>;
    placeholder?: string;
    optionLabels?: Record<string, string>;
}
export interface SettingsFieldUi extends SettingsFieldText {
    label: string;
    /** 仅喂给宿主 Config schema 的 description；UI 不显示 */
    desc?: string;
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
    modeKey?: string;
    scanKey?: string;
    /** 标题小字里的 {count} 取哪个同组字段的当前值 */
    noteCountKey?: string;
    /** 分条气泡实时示例用的四个参数键（基数、抖动、最短、最长） */
    noteSampleKeys?: string[];
    /** 生效时机徽标：改动后与已保存值不同时显示；缺省不设 */
    appliesOn?: 'newSession';
    /** 显式校验范围；缺省时数值字段取 schema 的 min/max，再无则 ≥0 */
    range?: readonly [number, number?];
    en?: SettingsFieldText;
}
export interface SettingsSectionMeta {
    id: string;
    title: string;
    enTitle: string;
    keys: readonly string[];
    collapsible?: boolean;
    capsuleKey?: string;
}
export interface SettingsGroupMeta {
    id: string;
    title: string;
    enTitle: string;
    headerless?: boolean;
    notices?: boolean;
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
    showUnlessZero?: string;
    noDivider?: boolean;
}
export declare const SETTINGS_GROUPS: readonly SettingsGroupMeta[];
export declare const SETTINGS_FIELDS: Readonly<Record<string, SettingsFieldUi>>;
export declare const Config: Z<Config>;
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
export {};
