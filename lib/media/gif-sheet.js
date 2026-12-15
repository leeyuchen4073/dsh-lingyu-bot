/**
 * GIF 抽帧：均匀抽最多 6 帧，按 2 列 × 最多 3 行竖排拼图；n=1 → 1×1，n=2 → 2×1，n≥3 → 2 列 × ceil(n/2) 行，
 * 空位与透明处填底色。
 * gifuct-js 为 optionalDependencies，按本模块位置相对加载；资源上限先于解码器加载校验，
 * 缺失/超限/坏图都抛错，由 gifFramesNote 静默降级。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_DIMENSION = 1024;
export const MAX_FRAMES = 150;
const MAX_SHEET_FRAMES = 6;
// 空位/透明处铺不透明底色：模型侧不能拿到透明 PNG，透明区域容易看成黑块或花图。
const BACKGROUND = '#101010';
/** 解 GIF 并拼图；任何失败都抛错，静默降级在 gifFramesNote。 */
export async function gifSheet(input, output) {
    const raw = readFileSync(input);
    if (raw.length > MAX_FILE_BYTES)
        throw new Error('动图 ' + Math.round(raw.length / 1048576) + 'MB，超过分帧上限');
    const gifuct = require('gifuct-js');
    const { createCanvas } = require('@napi-rs/canvas');
    const gif = gifuct.parseGIF(raw);
    const { width, height } = gif.lsd;
    if (width > MAX_DIMENSION || height > MAX_DIMENSION)
        throw new Error('动图 ' + width + 'x' + height + '，超过分帧尺寸上限');
    if (Array.isArray(gif.frames) && gif.frames.length > MAX_FRAMES)
        throw new Error('动图 ' + gif.frames.length + ' 帧，超过分帧上限');
    const frames = gifuct.decompressFrames(gif, true);
    if (frames.length === 0)
        throw new Error('没有可解的画面');
    // 最多取 6 帧，均匀取帧；只留要用的 n 张快照，内存不随原图帧数增长。
    const n = Math.min(MAX_SHEET_FRAMES, frames.length);
    const columns = n === 1 ? 1 : 2;
    const rows = Math.ceil(n / columns);
    const wanted = new Map();
    for (let i = 0; i < n; i += 1) {
        wanted.set(Math.min(frames.length - 1, Math.floor(((i + 0.5) * frames.length) / n)), i);
    }
    const slots = new Array(n);
    const cell = createCanvas(width, height);
    const ctx = cell.getContext('2d');
    let previous;
    let saved;
    frames.forEach((frame, index) => {
        if (previous !== undefined) {
            if (previous.disposalType === 2) {
                ctx.clearRect(previous.dims.left, previous.dims.top, previous.dims.width, previous.dims.height);
            }
            else if (previous.disposalType === 3 && saved !== undefined) {
                ctx.putImageData(saved, 0, 0);
            }
        }
        // disposal 3 要恢复的是「画这一帧之前」的画面，必须 draw 前快照；画完再存等于没清。
        if (frame.disposalType === 3)
            saved = ctx.getImageData(0, 0, width, height);
        // 补丁先落到小画布再 drawImage 叠加：putImageData 会连透明像素一起硬写，把底下已画好的画面戳出洞。
        const patch = createCanvas(frame.dims.width, frame.dims.height);
        const pctx = patch.getContext('2d');
        const image = pctx.createImageData(frame.dims.width, frame.dims.height);
        image.data.set(frame.patch);
        pctx.putImageData(image, 0, 0);
        ctx.drawImage(patch, 0, 0, frame.dims.width, frame.dims.height, frame.dims.left, frame.dims.top, frame.dims.width, frame.dims.height);
        const slot = wanted.get(index);
        if (slot !== undefined) {
            const snapshot = createCanvas(width, height);
            snapshot.getContext('2d').drawImage(cell, 0, 0, width, height, 0, 0, width, height);
            slots[slot] = snapshot;
        }
        previous = frame;
    });
    // 先铺满不透明底色，再把快照画上去做 alpha 合成：空位和帧内透明像素都不留透明。
    const sheetWidth = width * columns;
    const sheetHeight = height * rows;
    const sheet = createCanvas(sheetWidth, sheetHeight);
    const sctx = sheet.getContext('2d');
    sctx.fillStyle = BACKGROUND;
    sctx.fillRect(0, 0, sheetWidth, sheetHeight);
    for (let i = 0; i < n; i += 1) {
        const slot = slots[i];
        if (slot === undefined)
            continue;
        sctx.drawImage(slot, 0, 0, width, height, (i % columns) * width, Math.floor(i / columns) * height, width, height);
    }
    writeFileSync(output, sheet.toBuffer('image/png'));
    return { frames: frames.length, picked: n, width, height, columns, rows, output };
}
/** 收到 .gif 时在旁边拼最多六格（2 列，最多 3 行）分帧图；关闭、非 GIF 或任何失败都返回空串（绝不挡住消息）。 */
export async function gifFramesNote(path, options) {
    if (!options.enabled || !/\.gif$/i.test(path))
        return '';
    const out = path.replace(/\.gif$/i, '') + '-frames.png';
    try {
        await (options.sheet ?? gifSheet)(path, out);
        return '\n[动图分帧:' + out + ']';
    }
    catch {
        return '';
    }
}
