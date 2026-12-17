export type SettingsData = Record<string, unknown>;
export declare function mergeDefaults(raw: SettingsData): SettingsData;
export interface SettingsStore {
    readonly path: string;
    readRaw(): SettingsData;
    read(): SettingsData;
    revision(): number;
    write(nextRaw: SettingsData): number;
    onChange(listener: (next: SettingsData) => void): () => void;
}
export declare function createSettingsStore(path: string): SettingsStore;
export declare const SETTINGS_PATH: string;
export declare const settingsStore: SettingsStore;
