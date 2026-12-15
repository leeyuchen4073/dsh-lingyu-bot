/**
 * Cordis 入口：解析配置/路径/日志/权限，构造连接、media、ASR、host 诊断原语、actions 与 bridge，管理启停顺序。
 * 业务都在各模块；宿主工具权限只按提示词，这里不做任何 guard/包装。
 */
import type { Context as CordisContext } from '@deepseek-ai/cordis';
import type { Config as ConfigShape } from './config.js';
import type { SessionLog } from './chat/index.js';
import type { ReplayReport } from './host/replay.js';
export declare const name = "dsh-lingyu-bot";
export declare const inject: string[];
export declare const Config: Z<ConfigShape>;
export type Config = ConfigShape;
export declare function apply(ctx: CordisContext, _hostConfig?: Config): void;
export interface ReplayInboxOptions {
    inboxFile: string;
    traceDir: string;
    limit?: number;
    outFile?: string;
    config: Config;
    log?: SessionLog;
}
/** 离线回放入口：读 qq-inbox.jsonl（或旧 raw 录制）→ 隔离管线逐条重放 → 返回按 traceId 汇总的报告。 */
export declare function replayInboxFile(options: ReplayInboxOptions): Promise<ReplayReport>;
