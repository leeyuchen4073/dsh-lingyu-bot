import { SerialQueue } from '../../shared/store.js';
import type { ChatId, ChatSession, ChatSettings, PersistedChatSettings, SessionLog, SwitchableSession } from '../types.js';
export declare const MAPPING_FILE = "chat-sessions.json";
export declare const RETIRED_FILE = "retired-sessions.json";
export declare const SWITCHABLE_FILE = "switchable-sessions.json";
export declare const SWITCHABLE_CAP = 20;
/** 把映射条目里的持久设置写回 chat settings；过期静音窗不恢复。 */
export declare function applyPersistedSettings(settings: ChatSettings, entry: Partial<PersistedChatSettings>, now: () => number): void;
export declare function buildMappingPayload(mapping: ReadonlyMap<ChatId, string>, chats: ReadonlyMap<ChatId, ChatSession>, settingsByChat: ReadonlyMap<ChatId, ChatSettings>, isBlocked: (sessionId: string) => boolean, now: number): Record<string, string | PersistedChatSettings>;
export interface MappingStoreOptions {
    dir(): string;
    now(): number;
    log: SessionLog;
    queue: SerialQueue;
    debounceMs: number;
    buildMapping(): Record<string, string | PersistedChatSettings>;
}
export declare class MappingStore {
    private readonly options;
    readonly mapping: Map<import("../index.js").ChatTarget, string>;
    readonly retired: Set<string>;
    switchable: Map<import("../index.js").ChatTarget, SwitchableSession[]>;
    private readonly saver;
    constructor(options: MappingStoreOptions);
    private readState;
    private writeState;
    loadMapping(apply: (chatId: ChatId, entry: Partial<PersistedChatSettings> & {
        session: string;
    }) => void): Promise<void>;
    private quarantine;
    saveMapping(): Promise<void>;
    scheduleMappingSave(): void;
    cancelScheduledSave(): void;
    private readWarn;
    loadRetired(): Promise<void>;
    saveRetired(): Promise<void>;
    loadSwitchable(): Promise<void>;
    saveSwitchable(): Promise<void>;
}
