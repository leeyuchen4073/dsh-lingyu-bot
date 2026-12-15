import type { InboundEvent } from '../onebot/types.js';
import { TraceSink } from './trace.js';
export interface ReplayEntry {
    traceId: string;
    chatId: string;
    kind: string;
    decision: {
        stage: string;
        ok: boolean;
        reason?: string;
    };
    chain: Array<{
        stage: string;
        ok: boolean;
        reason?: string;
    }>;
}
export interface ReplayReport {
    sourceFile: string;
    total: number;
    replayed: number;
    skipped: number;
    interceptedOutbound: number;
    entries: ReplayEntry[];
}
export interface ReplayPipelineOptions {
    trace: TraceSink;
    traceDir: string;
    mediaDir: string;
    stateDir: string;
}
/** 隔离管线：假 agent / 假连接；出站写调用 dry-run 拦截并计数。 */
export interface ReplayPipeline {
    handleEvent(event: InboundEvent): Promise<void>;
    stop(): Promise<void>;
    interceptedOutbound?(): number;
}
export interface ReplayOptions {
    inboxFile: string;
    traceDir: string;
    limit?: number;
    outFile?: string;
    log?: (level: 'info' | 'warn' | 'error' | 'debug', message: string) => void;
    createPipeline: (options: ReplayPipelineOptions) => ReplayPipeline | Promise<ReplayPipeline>;
}
export declare function replayInbox(options: ReplayOptions): Promise<ReplayReport>;
