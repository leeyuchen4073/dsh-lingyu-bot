export type AccessibilityLevel = 'info' | 'warn' | 'error' | 'debug';
export type AccessibilityLog = (level: AccessibilityLevel, message: string) => void;
export type AccessibilityVerdict = 'skipped' | 'already' | 'added' | 'removed' | 'no-service' | 'no-root' | 'failed';
export type AccessibilityServiceSource = 'enabled' | 'pm dump' | 'config';
export interface AccessibilityState {
    ok: boolean;
    hasOwn: boolean;
    accessibilityEnabled: boolean;
    raw: string;
    component?: string;
    source?: AccessibilityServiceSource;
    reason?: string;
}
/**
 * 两个出口的公共参数：service 由调用方从 config.androidAccessibilityService 传入；run / argv0 / exeLink / uid
 * 是测试注入缝，默认分别走 su -c、process.argv0、/proc/self/exe 与 process.getuid。
 */
export interface AccessibilityOptions {
    service?: string;
    platform?: string;
    timeoutMs?: number;
    log?: AccessibilityLog;
    run?: (command: string, timeoutMs: number) => Promise<string>;
    argv0?: () => string;
    exeLink?: () => Promise<string>;
    uid?: () => number | undefined;
}
export interface SyncAndroidAccessibilityOptions extends AccessibilityOptions {
    enabled: boolean;
}
/** 测试缝：清掉上次探测结果，避免用例间串状态。 */
export declare function resetAndroidAccessibilityForTest(): void;
export declare function syncAndroidAccessibility(options: SyncAndroidAccessibilityOptions): Promise<AccessibilityVerdict>;
export declare function getAccessibilityState(options?: AccessibilityOptions): Promise<AccessibilityState>;
