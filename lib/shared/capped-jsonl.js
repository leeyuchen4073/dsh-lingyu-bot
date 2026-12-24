/** 单文件 JSONL 追加器：超过上限时保留末尾约一半内容，再继续追加。 */
import { appendFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describeError } from './error.js';
export class CappedJsonl {
    options;
    dirEnsured = false;
    trimCount = 0;
    constructor(options) {
        this.options = options;
    }
    get trimmed() {
        return this.trimCount;
    }
    async append(text) {
        const { dir, file, maxBytes } = this.options;
        const chunk = this.fit(text, maxBytes);
        if (chunk === '')
            return;
        if (!this.dirEnsured) {
            await mkdir(dir, { recursive: true });
            this.dirEnsured = true;
        }
        const path = join(dir, file);
        await appendFile(path, chunk, 'utf8');
        try {
            if ((await stat(path)).size <= maxBytes)
                return;
            await writeFile(path, this.fit(await readFile(path, 'utf8'), Math.max(1, Math.floor(maxBytes / 2))), 'utf8');
            this.trimCount += 1;
        }
        catch (error) {
            this.options.log('warn', this.options.trimFailed + describeError(error));
        }
    }
    fit(text, maxBytes) {
        if (Buffer.byteLength(text, 'utf8') <= maxBytes)
            return text;
        const lines = text.split('\n').filter(line => line !== '');
        const kept = [];
        let total = 0;
        for (let i = lines.length - 1; i >= 0; i--) {
            const bytes = Buffer.byteLength(lines[i], 'utf8') + 1;
            if (bytes > maxBytes)
                continue;
            if (total + bytes > maxBytes)
                break;
            kept.unshift(lines[i]);
            total += bytes;
        }
        return kept.length === 0 ? '' : kept.join('\n') + '\n';
    }
}
