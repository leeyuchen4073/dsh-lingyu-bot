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
    appliesOn?: 'newSession';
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
    activeTurns: string[];
    accessibilityVerdict?: string;
}
export interface SettingsDeps {
    activeTurns?: () => readonly string[];
    workspaceRegistry?: WorkspaceRegistryLike;
    ctx?: {
        get(key: string): unknown;
    };
    entryActive?: boolean;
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
