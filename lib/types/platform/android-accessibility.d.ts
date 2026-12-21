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
}
export interface AccessibilityOptions {
    service?: string;
    log?: AccessibilityLog;
}
export interface SyncAndroidAccessibilityOptions extends AccessibilityOptions {
    enabled: boolean;
}
export declare const hostFromPath: (path: string) => string | undefined;
export declare function accessibilitySyncPending(): boolean;
export declare function syncAndroidAccessibility(options: SyncAndroidAccessibilityOptions): Promise<AccessibilityVerdict>;
export declare function getAccessibilityState(options?: AccessibilityOptions): Promise<AccessibilityState>;
