/**
 * platform 公共出口（目前只有 Android 无障碍）。本模块不读配置，参数由调用方传入：
 * - 启动 / 设置保存：syncAndroidAccessibility({ enabled, service, log })，入参来自 config.androidAccessibilityEnabled / androidAccessibilityService；
 * - 设置页状态：getAccessibilityState({ service })。
 */
export { getAccessibilityState, syncAndroidAccessibility } from './android-accessibility.js';
export type { AccessibilityLevel, AccessibilityLog, AccessibilityOptions, AccessibilityServiceSource, AccessibilityState, AccessibilityVerdict, SyncAndroidAccessibilityOptions, } from './android-accessibility.js';
