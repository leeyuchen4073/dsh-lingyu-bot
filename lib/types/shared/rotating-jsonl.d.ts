export interface RotatingJsonlOptions {
    dir: string;
    file: string;
    rotated: (generation: number) => string;
    maxBytes: number;
    keepRotated: number;
    rotationFailed: string;
    log: (level: 'warn', message: string) => void;
}
export declare class RotatingJsonl {
    private readonly options;
    private dirEnsured;
    private rotationCount;
    constructor(options: RotatingJsonlOptions);
    get rotations(): number;
    append(text: string): Promise<void>;
    private atCap;
    private rotate;
}
