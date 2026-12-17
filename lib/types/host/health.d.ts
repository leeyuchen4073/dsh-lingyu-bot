import type { FailureRefRecord } from '../shared/ref.js';
export declare const HEALTH_RECENT_FAILURES = 5;
export interface HealthDeps {
    stateDir: string;
    connection: {
        connected: boolean;
        selfId: string;
    };
    transport: {
        mode: string;
        host: string;
        port: number;
    };
    retryState: {
        reverseRetryAttempts?: number;
        reconnectAttempts?: number;
        selfHealing?: boolean;
    };
    dedup: {
        entries?: number;
        windowSeconds: number;
    };
    writeGate: {
        minuteUsed: number;
        minuteLimit: number;
        dayUsed: number;
        dayLimit: number;
    };
    recorder?: {
        enabled: boolean;
        redact: boolean;
        written: number;
    } | undefined;
    inject?: {
        enabled: boolean;
        dryRun: boolean;
        consumed: number;
        intercepted: number;
        skippedHistory: number;
    } | undefined;
    retiredSessions?: readonly string[];
    trace?: {
        getStats(): {
            written: number;
            dropped: number;
            suppressed: number;
            writeFailures: number;
            rotated: number;
        };
    } | undefined;
    configSnapshot: Record<string, unknown>;
    secrets?: readonly string[];
    failureRefs?: () => FailureRefRecord[];
    triggerRef?: string;
    log(level: 'info' | 'warn', message: string): void;
}
export declare function pluginVersion(): string | undefined;
export declare function pluginCommit(): string | undefined;
export declare function collectConfigSecrets(config: Record<string, unknown>): string[];
export declare function redactSnapshot(config: Record<string, unknown>): Record<string, unknown>;
export declare function scrubSecrets(text: string, secrets: readonly string[]): string;
export declare function formatBytes(size: number): string;
export declare function healthReport(deps: HealthDeps): Promise<string>;
interface TraceLine {
    ts: number;
    traceId: string;
    stage: string;
    ok: boolean;
    reason?: string;
    data?: {
        ref?: unknown;
    };
}
export declare function recentFailures(file: string, count: number): Promise<TraceLine[]>;
export declare function exportDiagnostics(deps: HealthDeps): Promise<string>;
export declare function crc32(buf: Buffer): number;
export declare function buildZip(entries: Array<{
    name: string;
    data: Buffer;
}>): Buffer;
export {};
