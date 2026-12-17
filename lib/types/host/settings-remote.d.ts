import type { Context } from '@deepseek-ai/cordis';
import type { SettingsFieldText, SettingsGroupMeta, SettingsNoticeMeta } from '../config.js';
import type { AccessibilityState, AccessibilityVerdict } from '../platform/index.js';
import type { SettingsStore } from '../settings-store.js';
export declare const ENTRY_ID = "dsh-lingyu-bot";
export declare const NAMESPACE = "lingyuSettings";
export declare const REMOTE_EFFECT = "restart";
export declare const EDIT_FAILED_CODE = "lingyu-settings/edit-failed";
export declare const CONFLICT_CODE = "lingyu-settings/conflict";
export declare const ALL_KEYS: readonly string[];
export declare const SCHEMA_DEFAULTS: Readonly<Record<string, unknown>>;
export declare const SECRET_KEYS: readonly string[];
export declare const NOTICE_KEYS: readonly string[];
export interface ClientFieldMeta extends SettingsFieldText {
    key: string;
    chatId?: string;
    type: 'boolean' | 'number' | 'string' | 'stringArray' | 'enum' | 'secret';
    label: string;
    options?: string[];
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
    appliesOn?: 'restart' | 'newSession';
    standalone?: boolean;
    workspace?: boolean;
    range?: [number, number | null];
    readOnly?: boolean;
    countdown?: boolean;
    en?: SettingsFieldText;
}
export interface ClientGroupMeta {
    id: string;
    title: string;
    enTitle: string;
    headerless?: boolean;
    sections?: SettingsGroupMeta['sections'];
    fields: ClientFieldMeta[];
}
export interface ClientSettingsMeta {
    groups: ClientGroupMeta[];
    notices: SettingsNoticeMeta[];
    numberRange: Record<string, [number, number | null]>;
    defaults: Record<string, unknown>;
    secretKeys: string[];
    noticeKeys: string[];
}
export interface SilentChatField {
    chatId: string;
    until: number;
}
/** 设置页渲染所需的全部元数据（由 config 单源生成，随 getSettings 下发）。 */
export declare function settingsClientMeta(silentChats?: readonly SilentChatField[]): ClientSettingsMeta;
export interface SettingsSnapshot {
    revision: number;
    entryActive: boolean;
    config: Record<string, unknown>;
    secrets: Array<{
        path: string[];
        set: boolean;
    }>;
    groups: Record<string, string[]>;
    effect: typeof REMOTE_EFFECT;
    meta: ClientSettingsMeta;
    /** 正在运行回合的 chatId 列表；仅用于设置页警告（保存/重启仍可继续，但会打断这些回合）。 */
    activeTurns: string[];
    accessibilityVerdict?: string;
}
export interface SettingsDeps {
    /** 仅用于快照 activeTurns 警告；不参与保存/重启判定。 */
    activeTurns?: () => readonly string[];
    workspaceRegistry?: WorkspaceRegistryLike;
    /**
     * 宿主/插件上下文的最小读取面：用于看 lingyuBot 服务是否在线，从而计算 entryActive。
     * 不传 ctx（独立调用/无宿主）时 entryActive 视为 true，不误报未激活。
     */
    ctx?: {
        get(key: string): unknown;
    };
    /** 显式覆盖 entryActive（优先于 ctx 探测；测试或特殊挂载可用）。 */
    entryActive?: boolean;
    /** 设置页只读展示：私聊/群聊免打扰的截止时间（毫秒时间戳，来自会话运行时，不是配置键）。 */
    silentChats?: () => SilentChatField[];
}
export interface WorkspaceSummary {
    id: string;
    path: string;
    sessionCount: number;
}
export interface WorkspaceListResult {
    available: boolean;
    workspaces: WorkspaceSummary[];
}
export interface WorkspaceLike {
    id?: unknown;
    path?: unknown;
    sessionIds?: readonly string[];
}
export interface WorkspaceRegistryLike {
    list(): readonly WorkspaceLike[];
}
export declare function validatePatch(patch: unknown): Record<string, unknown>;
export declare function getSettings(deps?: SettingsDeps, store?: SettingsStore): SettingsSnapshot;
export declare function describeEditFailure(cause: unknown): string;
export declare function updateSettings(patch: unknown, expectedRevision?: number, deps?: SettingsDeps, store?: SettingsStore): Promise<SettingsSnapshot>;
export declare function applyAndroidAccessibility(enabled: boolean, service?: string): Promise<AccessibilityVerdict>;
export declare function getAccessibilityState(service?: string): Promise<AccessibilityState>;
export declare function listWorkspaces(registry: WorkspaceRegistryLike | undefined): WorkspaceListResult;
/**
 * 重启：最傻的方式——整 App 重启（am start -S），前后端一起刷新，几秒回来。
 * 拿不到 su／执行失败（非 Android 或没 root）时退回 SIGTERM 让 App 自己把宿主拉回。
 */
export declare function restartHost(): {
    restarting: boolean;
};
export declare function createSettingsMethods(deps?: SettingsDeps, store?: SettingsStore): {
    getSettings(): Promise<SettingsSnapshot> | SettingsSnapshot;
    updateSettings(patch: unknown, expectedRevision?: number): Promise<SettingsSnapshot>;
    listWorkspaces(): Promise<WorkspaceListResult>;
    getAccessibilityState(): Promise<AccessibilityState>;
    restartHost(): {
        restarting: boolean;
    };
};
declare const BaseService: new (ctx: Context, name: string) => object;
/** 默认导出的 cordis 服务类：`settings-remote` 行自注册；方法名/参数名与 client 侧 wire 名一致。 */
declare class LingyuSettingsService extends BaseService {
    static inject: string[];
    private readonly ownerCtx;
    constructor(ctx: Context);
    private deps;
    getSettings(): Promise<SettingsSnapshot>;
    updateSettings(patch: unknown, expectedRevision?: number): Promise<SettingsSnapshot>;
    getAccessibilityState(): Promise<AccessibilityState>;
    listWorkspaces(): Promise<WorkspaceListResult>;
    restartHost(): Promise<{
        restarting: boolean;
    }>;
}
export default LingyuSettingsService;
export { LingyuSettingsService };
