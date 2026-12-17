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
export declare function replayInboxFile(options: ReplayInboxOptions): Promise<ReplayReport>;
