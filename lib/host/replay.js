/**
 * 离线回放：把 qq-inbox.jsonl（兼容旧 raw `frame` 与新归一化 `event`）逐条喂进一条隔离管线，
 * 出站写操作 dry-run 拦截；按 traceId 汇总每条消息的决策链。管线由调用方（bridge）注入，
 * 本模块只负责读文件、喂事件、汇总报告，不碰真实连接 / 会话。
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { toInboundEvent } from './codec.js';
import { TraceSink, TRACE_FILE } from './trace.js';
export async function replayInbox(options) {
    const log = options.log ?? ((level, message) => {
        if (level !== 'debug')
            console.log('[bot-replay] ' + message);
    });
    const raw = await readFile(options.inboxFile, 'utf8');
    const lines = raw.split('\n').map(line => line.trim()).filter(line => line !== '');
    const events = [];
    let skipped = 0;
    for (const line of lines) {
        let parsed;
        try {
            parsed = JSON.parse(line);
        }
        catch {
            skipped += 1;
            continue;
        }
        const event = toInboundEvent(parsed);
        if (event === undefined)
            skipped += 1;
        else
            events.push(event);
    }
    const limit = options.limit !== undefined && options.limit > 0 ? options.limit : events.length;
    const batch = events.slice(0, limit);
    const traceDir = options.traceDir;
    const trace = new TraceSink({ dir: traceDir, level: 'debug', log: (level, message) => log(level, message) });
    const pipeline = await options.createPipeline({
        trace,
        traceDir,
        mediaDir: join(traceDir, 'media'),
        stateDir: join(traceDir, 'state'),
    });
    let replayed = 0;
    try {
        for (const event of batch) {
            await pipeline.handleEvent(event);
            replayed += 1;
        }
        await trace.flush();
    }
    finally {
        await pipeline.stop();
    }
    const all = await readTraceEvents(traceDir);
    const byTrace = new Map();
    for (const event of all) {
        const list = byTrace.get(event.traceId);
        if (list === undefined)
            byTrace.set(event.traceId, [event]);
        else
            list.push(event);
    }
    const entries = [];
    for (const [traceId, chain] of byTrace) {
        if (chain[0].stage !== 'inbound')
            continue;
        const last = chain[chain.length - 1];
        const first = chain[0];
        const messageType = first.data?.['messageType'];
        entries.push({
            traceId,
            chatId: last.chatId ?? first.chatId ?? '',
            kind: typeof messageType === 'string' ? messageType : 'message',
            decision: { stage: last.stage, ok: last.ok, ...(last.reason !== undefined ? { reason: last.reason } : {}) },
            chain: chain.map(event => ({ stage: event.stage, ok: event.ok, ...(event.reason !== undefined ? { reason: event.reason } : {}) })),
        });
    }
    const interceptedOutbound = pipeline.interceptedOutbound?.() ?? all.filter(event => event.stage === 'replay').length;
    const report = { sourceFile: basename(options.inboxFile), total: lines.length, replayed, skipped, interceptedOutbound, entries };
    if (options.outFile !== undefined)
        await writeFile(options.outFile, JSON.stringify(report, null, 2) + '\n', 'utf8');
    return report;
}
async function readTraceEvents(dir) {
    const file = join(dir, TRACE_FILE);
    if (!existsSync(file))
        return [];
    try {
        const text = await readFile(file, 'utf8');
        const out = [];
        for (const line of text.split('\n')) {
            const trimmed = line.trim();
            if (trimmed === '')
                continue;
            try {
                out.push(JSON.parse(trimmed));
            }
            catch {
            }
        }
        return out;
    }
    catch {
        return [];
    }
}
