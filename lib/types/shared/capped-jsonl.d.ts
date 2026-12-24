export interface CappedJsonlOptions {
    dir: string;
    file: string;
    maxBytes: number;
    trimFailed: string;
    log: (level: 'warn', message: string) => void;
}
export declare class CappedJsonl {
    private readonly options;
    private dirEnsured;
    private trimCount;
    constructor(options: CappedJsonlOptions);
    get trimmed(): number;
    append(text: string): Promise<void>;
    private fit;
}
