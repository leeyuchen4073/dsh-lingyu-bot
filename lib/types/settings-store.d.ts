export type SettingsData = Record<string, unknown>;
/** schema 默认值 + 盘上覆盖；顶层键只认 schema 有的，嵌套对象（notices/segments）按子键合并。 */
export declare function mergeDefaults(raw: SettingsData): SettingsData;
export interface SettingsStore {
    readonly path: string;
    /** 盘上原始对象（无文件/坏 JSON → {}；坏 JSON 会改名成 .bak-*）。 */
    readRaw(): SettingsData;
    /** 有效设置：schema 默认值 + 盘上覆盖。 */
    read(): SettingsData;
    /** 指纹（盘上原始内容）变化时递增；外部手改也能测到。 */
    revision(): number;
    /** 原子写整份原始对象，更新指纹与 revision，通知 onChange(read())。返回新 revision。 */
    write(nextRaw: SettingsData): number;
    onChange(listener: (next: SettingsData) => void): () => void;
}
export declare function createSettingsStore(path: string): SettingsStore;
export declare const SETTINGS_PATH: string;
export declare const settingsStore: SettingsStore;
