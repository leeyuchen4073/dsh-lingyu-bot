/** 按大小轮转的 JSONL 追加器。 */
import { appendFile, mkdir, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { describeError } from './error.js';
export class RotatingJsonl {
    options;
    dirEnsured = false;
    rotationCount = 0;
    constructor(options) {
        this.options = options;
    }
    get rotations() {
        return this.rotationCount;
    }
    async append(text) {
        const { dir, file } = this.options;
        if (!this.dirEnsured) {
            await mkdir(dir, { recursive: true });
            this.dirEnsured = true;
        }
        const path = join(dir, file);
        if (await this.atCap(path))
            await this.rotate(path);
        await appendFile(path, text, 'utf8');
        if (await this.atCap(path))
            await this.rotate(path);
    }
    async atCap(path) {
        try {
            return (await stat(path)).size >= this.options.maxBytes;
        }
        catch {
            return false;
        }
    }
    async rotate(path) {
        const { dir, rotated, keepRotated, rotationFailed, log } = this.options;
        for (let i = keepRotated - 1; i >= 1; i--) {
            try {
                await rename(join(dir, rotated(i)), join(dir, rotated(i + 1)));
            }
            catch {
            }
        }
        try {
            await rename(path, join(dir, rotated(1)));
            this.rotationCount += 1;
        }
        catch (error) {
            log('warn', rotationFailed + describeError(error));
        }
    }
}
