/**
 * 通用状态文件工具：原子写 / 读 JSON / 去抖任务 / 串行队列。
 * 无业务、不读配置；chat 的会话映射、尾巴、水位、claim 记号共用。
 */
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
/** 同目录唯一临时文件写完再 rename：崩溃不会留下半截 JSON；失败清临时文件。 */
export async function atomicWriteText(file, text) {
    await mkdir(dirname(file), { recursive: true });
    const tmp = file + '.tmp-' + process.pid + '-' + Math.random().toString(36).slice(2, 10);
    try {
        await writeFile(tmp, text, 'utf8');
        await rename(tmp, file);
    }
    catch (error) {
        try {
            await unlink(tmp);
        }
        catch {
            // 临时文件可能还没创建
        }
        throw error;
    }
}
export async function atomicWriteJson(file, value) {
    await atomicWriteText(file, JSON.stringify(value, null, 2) + '\n');
}
export async function readJsonFile(file) {
    let raw;
    try {
        raw = await readFile(file, 'utf8');
    }
    catch (error) {
        if (error?.code === 'ENOENT')
            return { ok: false, reason: 'missing' };
        return { ok: false, reason: 'io', error };
    }
    try {
        return { ok: true, value: JSON.parse(raw) };
    }
    catch (error) {
        return { ok: false, reason: 'invalid', error };
    }
}
/** 去抖任务：schedule 重置计时；flush 立即执行并等待（含已在跑的一次）；stop 前用它保证最后状态落盘。 */
export class DebouncedTask {
    timer;
    running;
    delayMs;
    run;
    unref;
    constructor(delayMs, run, options = {}) {
        this.delayMs = Number.isFinite(delayMs) ? Math.max(0, Math.floor(delayMs)) : 0;
        this.run = run;
        this.unref = options.unref === true;
    }
    get pending() {
        return this.timer !== undefined;
    }
    schedule() {
        if (this.timer !== undefined)
            clearTimeout(this.timer);
        this.timer = setTimeout(() => {
            this.timer = undefined;
            void this.fire();
        }, this.delayMs);
        if (this.unref)
            this.timer.unref?.();
    }
    async flush() {
        if (this.timer !== undefined) {
            clearTimeout(this.timer);
            this.timer = undefined;
            await this.fire();
            return;
        }
        if (this.running !== undefined)
            await this.running;
    }
    cancel() {
        if (this.timer !== undefined) {
            clearTimeout(this.timer);
            this.timer = undefined;
        }
    }
    fire() {
        let current;
        current = Promise.resolve().then(this.run).finally(() => {
            if (this.running === current)
                this.running = undefined;
        });
        this.running = current;
        return current;
    }
}
/** 按调用顺序串行执行异步任务：同一文件的多路写不会乱序覆盖。 */
export class SerialQueue {
    tail = Promise.resolve();
    run(task) {
        const next = this.tail.then(task, task);
        this.tail = next.then(() => undefined, () => undefined);
        return next;
    }
    async idle() {
        await this.tail;
    }
}
