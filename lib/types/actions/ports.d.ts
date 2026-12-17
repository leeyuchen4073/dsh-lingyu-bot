/**
 * actions 端口类型：bridge / host 注入的窄接口（actions 不 import host）。
 * OneBotApi / ActionMedia 由 OneBotConnection / MediaStore 结构兼容直接传入。
 */
import type { Config } from '../config.js';
import type { HashResolver, MediaRef, ResolvedMedia } from '../media/index.js';
/** actions 读取的配置子集（完整 Config 可直接传入）。 */
export type ActionConfigKeys = 'interimMessages' | 'promptStyle' | 'newSessionGreeting' | 'chatTailsEnabled' | 'notices' | 'outboundImageMaxBytes' | 'maxVoiceBytes' | 'maxFileBytes' | 'segments' | 'bubblesEnabled' | 'bubbleGapBaseMs' | 'bubbleGapJitter' | 'bubbleGapMinMs' | 'bubbleGapMaxMs' | 'pokeEnabled' | 'outboundDefenseEnabled' | 'napcatApiAllow' | 'napcatApiFileRoots' | 'askCardRelayEnabled' | 'approvalRelayEnabled' | 'stateDir' | 'assetDir';
export type ActionsConfig = Pick<Partial<Config>, ActionConfigKeys>;
/** OneBot 动作端口（OneBotConnection 结构兼容）。 */
export interface OneBotApi {
    readonly connected: boolean;
    readonly selfId: string;
    callApi<T = unknown>(action: string, params?: Record<string, unknown>): Promise<T>;
}
/** 媒体端口：传入 inbound 用的同一个 MediaStore，SSRF/私网/文件根规则随该实例配置生效。 */
export interface ActionMedia {
    readonly dir: string;
    downloadUrl(url: string, ext: string, maxBytes?: number): Promise<string>;
    resolve(ref: MediaRef, resolveHash: HashResolver): Promise<ResolvedMedia | undefined>;
}
