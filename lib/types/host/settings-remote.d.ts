import type { Context } from '@deepseek-ai/cordis';
import type { SettingsFieldText, SettingsGroupMeta, SettingsNoticeMeta } from '../settings-meta.js';
import type { AccessibilityState, AccessibilityVerdict } from '../platform/index.js';
import type { SettingsStore } from '../settings-store.js';
import type { QqLoginState } from './napcat-login.js';
import type { BiliState } from '../social/types.js';
import type { TiebaState } from '../social/types.js';
export declare const ENTRY_ID = "dsh-lingyu-bot";
export declare const NAMESPACE = "lingyuSettings";
export declare const EDIT_FAILED_CODE = "lingyu-settings/edit-failed";
export declare const CONFLICT_CODE = "lingyu-settings/conflict";
export declare const ALL_KEYS: readonly string[];
export declare const SCHEMA_DEFAULTS: Readonly<Record<string, unknown>>;
export declare const SECRET_KEYS: readonly string[];
export declare const SECRET_MASK = "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
export declare const NOTICE_KEYS: readonly string[];
export interface ClientFieldMeta extends SettingsFieldText {
    key: string;
    chatId?: string;
    type: 'boolean' | 'number' | 'string' | 'stringArray' | 'enum' | 'secret';
    label: string;
    options?: string[];
    emptyOption?: string;
    showIf?: {
        key: string;
        value: string | boolean | readonly (string | boolean)[];
    };
    split?: 'line';
    oneLine?: boolean;
    pair?: boolean;
    noteCountKey?: string;
    noteSampleKeys?: string[];
    dividerBefore?: boolean;
    noDivider?: boolean;
    hideLabel?: boolean;
    appliesOn?: 'newSession';
    standalone?: boolean;
    workspace?: boolean;
    modeKey?: string;
    scanKey?: string;
    asTitle?: boolean;
    passwordInput?: boolean;
    range?: [number, number | null];
    readOnly?: boolean;
    countdown?: boolean;
    copyable?: boolean;
    en?: SettingsFieldText;
}
export interface ClientGroupMeta {
    id: string;
    title: string;
    enTitle: string;
    headerless?: boolean;
    notices?: boolean;
    noticeExtraKeys?: string[];
    sections?: SettingsGroupMeta['sections'];
    fields: ClientFieldMeta[];
}
export interface ClientSettingsMeta {
    groups: ClientGroupMeta[];
    notices: SettingsNoticeMeta[];
    numberRange: Record<string, [number, number | null]>;
    defaults: Record<string, unknown>;
    resetKeepKeys: string[];
}
export interface SilentChatField {
    chatId: string;
    until: number;
}
export declare function insertAfter(fields: ClientFieldMeta[], anchorKey: string, inserted: ClientFieldMeta[]): void;
export declare function settingsClientMeta(silentChats?: readonly SilentChatField[], sessionBadges?: SessionBadges): ClientSettingsMeta;
export interface SessionBadgeEntry {
    chatId: string;
    sessionId: string;
}
export interface SessionBadges {
    private?: SessionBadgeEntry;
    group?: SessionBadgeEntry;
}
export interface SettingsSnapshot {
    revision: number;
    entryActive: boolean;
    config: Record<string, unknown>;
    meta: ClientSettingsMeta;
    activeTurns: string[];
    accessibilityPending?: boolean;
    webuiLoginUrl?: string;
    pluginVersion?: string;
    platform?: string;
}
export interface SettingsDeps {
    activeTurns?: () => readonly string[];
    workspaceRegistry?: WorkspaceRegistryLike;
    ctx?: {
        get(key: string): unknown;
    };
    entryActive?: boolean;
    silentChats?: () => SilentChatField[];
    sessionBadges?: () => SessionBadges;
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
    path?: string;
    defaultEnvironmentId?: string;
    sessionIds?: readonly string[];
}
export interface WorkspaceRegistryLike {
    list(): readonly WorkspaceLike[];
    environments?: {
        mainDirectory(id: string): string;
    };
}
export declare function getSettings(deps?: SettingsDeps, store?: SettingsStore): SettingsSnapshot;
export declare function validatePatch(patch: unknown): Record<string, unknown>;
export declare function describeEditFailure(cause: unknown): string;
export declare function updateSettings(patch: unknown, expectedRevision?: number, deps?: SettingsDeps, store?: SettingsStore): Promise<SettingsSnapshot>;
export declare function applyAndroidAccessibility(enabled: boolean, service?: string): Promise<AccessibilityVerdict>;
export declare function getAccessibilityState(service?: string): Promise<AccessibilityState>;
export declare function listWorkspaces(registry: WorkspaceRegistryLike | undefined): WorkspaceListResult;
export declare function hotReloadHost(ctx?: {
    get(key: string): unknown;
}): Promise<{
    restarting: boolean;
    hot?: boolean;
    reason?: string;
}>;
export declare function openQqGroup(platform?: string): Promise<{
    ok: boolean;
    error?: string;
}>;
export declare function restartHost(platform?: string, argv0?: string): {
    restarting: boolean;
    reason?: string;
};
declare const BaseService: new (ctx: Context, name: string) => object;
export declare function withAgentPresetOptions(snapshot: SettingsSnapshot, presets: readonly {
    id: string;
    name?: string;
}[], defaultId?: string): SettingsSnapshot;
declare class LingyuSettingsService extends BaseService {
    static inject: string[];
    private readonly ownerCtx;
    constructor(ctx: Context);
    private deps;
    getSettings(): Promise<SettingsSnapshot>;
    getActiveTurns(): Promise<{
        activeTurns: string[];
    }>;
    updateSettings(patch: unknown, expectedRevision?: number): Promise<SettingsSnapshot>;
    getAccessibilityState(): Promise<AccessibilityState>;
    listWorkspaces(): Promise<WorkspaceListResult>;
    restartHost(): Promise<{
        restarting: boolean;
        reason?: string;
    }>;
    reloadPlugin(): Promise<{
        restarting: boolean;
        hot?: boolean;
        reason?: string;
    }>;
    openQqGroup(): Promise<{
        ok: boolean;
        error?: string;
    }>;
    getNotice(): Promise<unknown>;
    getQqLoginState(): Promise<QqLoginState>;
    refreshQqLoginQrcode(): Promise<QqLoginState>;
    getBiliState(): Promise<BiliState>;
    saveBiliCookie(cookie: string): Promise<BiliState>;
    refreshBiliQrcode(): Promise<BiliState>;
    logoutBili(): Promise<BiliState>;
    getTiebaState(): Promise<TiebaState>;
    saveTiebaCookie(cookie: string): Promise<TiebaState>;
    logoutTieba(): Promise<TiebaState>;
}
export default LingyuSettingsService;
export { LingyuSettingsService };
