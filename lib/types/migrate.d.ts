export declare function migrateLegacyDirs(options: {
    mediaDir: string;
    stateDir: string;
    log: (level: 'info' | 'warn', message: string) => void;
}): Promise<void>;
