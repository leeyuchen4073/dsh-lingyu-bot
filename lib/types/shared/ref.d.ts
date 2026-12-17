export type FailureRefKind = 'conn' | 'msg';
export declare const REF_PREFIXES: Record<FailureRefKind, string>;
export declare const REF_RANDOM_CHARS = 4;
export declare const FAILURE_REF_MAX = 10;
export declare const FAILURE_REF_DETAIL_MAX = 160;
export interface FailureRefRecord {
    ref: string;
    kind: FailureRefKind;
    ts: number;
    stage: string;
    detail: string;
    traceId?: string;
}
export declare function newFailureRef(kind: FailureRefKind, options?: {
    now?: number;
    random?: () => number;
}): string;
export declare function isFailureRef(value: string): boolean;
export declare const failureRefSuffix: (ref: string | undefined) => string;
export declare class FailureRefRegistry {
    private readonly capacity;
    private readonly items;
    constructor(capacity?: number);
    mint(kind: FailureRefKind, options?: {
        now?: number;
        random?: () => number;
    }): string;
    record(record: FailureRefRecord): void;
    recent(count?: number): FailureRefRecord[];
    snapshot(): FailureRefRecord[];
}
