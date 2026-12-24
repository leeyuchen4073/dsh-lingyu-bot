/** GIF 缩略拼图。 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_DIMENSION = 1024;
export const MAX_FRAMES = 150;
const DEFAULT_GIF_COLUMNS = 2;
const DEFAULT_GIF_ROWS = 3;
const MAX_GIF_COLUMNS = 3;
const MAX_GIF_ROWS = 4;
// 空位/透明处铺不透明底色：模型侧不能拿到透明 PNG，透明区域容易看成黑块或花图。
const BACKGROUND = '#101010';
const clampInt = (value, fallback, min, max) => value === undefined || !Number.isFinite(value) ? fallback : Math.min(max, Math.max(min, Math.trunc(value)));
function drawFrameBadge(ctx, x, y, number, width, height) {
    const min = Math.min(width, height);
    if (min < 24)
        return;
    const radius = Math.max(8, Math.min(28, Math.round(min * 0.08)));
    const margin = Math.max(3, Math.round(radius * 0.35));
    const cx = x + margin + radius;
    const cy = y + margin + radius;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + Math.round(radius * 1.05) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const text = String(number);
    const metrics = ctx.measureText(text);
    const baseline = cy + ((metrics.actualBoundingBoxAscent ?? 0) - (metrics.actualBoundingBoxDescent ?? 0)) / 2;
    ctx.fillText(text, cx, baseline);
}
/** 解 GIF 并拼图；任何失败都抛错，静默降级在 gifFrames。 */
export async function gifSheet(input, output, layout = {}) {
    const columns = clampInt(layout.columns, DEFAULT_GIF_COLUMNS, 1, MAX_GIF_COLUMNS);
    const rows = clampInt(layout.rows, DEFAULT_GIF_ROWS, 1, MAX_GIF_ROWS);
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
    // 按列 × 行上限均匀取帧；只留要用的 n 张快照，内存不随原图帧数增长。
    const n = Math.min(columns * rows, frames.length);
    const actualColumns = Math.min(columns, n);
    const actualRows = Math.ceil(n / actualColumns);
    const wanted = new Map(Array.from({ length: n }, (_, i) => [Math.min(frames.length - 1, Math.floor(((i + 0.5) * frames.length) / n)), i]));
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
    const sheetWidth = width * actualColumns;
    const sheetHeight = height * actualRows;
    const sheet = createCanvas(sheetWidth, sheetHeight);
    const sctx = sheet.getContext('2d');
    sctx.fillStyle = BACKGROUND;
    sctx.fillRect(0, 0, sheetWidth, sheetHeight);
    for (let i = 0; i < n; i += 1) {
        const slot = slots[i];
        if (slot === undefined)
            continue;
        const x = (i % actualColumns) * width;
        const y = Math.floor(i / actualColumns) * height;
        sctx.drawImage(slot, 0, 0, width, height, x, y, width, height);
        drawFrameBadge(sctx, x, y, i + 1, width, height);
    }
    writeFileSync(output, sheet.toBuffer('image/png'));
    return { frames: frames.length, picked: n, width, height, columns: actualColumns, rows: actualRows, output };
}
/** 收到 .gif 时按列 × 行拼分帧图（默认 2×3，最大 3×4）；关闭、非 GIF 或任何失败都返回 undefined（绝不挡住消息）。 */
export async function gifFrames(path, options) {
    if (!options.enabled || !/\.gif$/i.test(path))
        return undefined;
    const out = path.replace(/\.gif$/i, '') + '-frames.png';
    try {
        await gifSheet(path, out, { columns: options.columns, rows: options.rows });
        return out;
    }
    catch {
        return undefined;
    }
}
