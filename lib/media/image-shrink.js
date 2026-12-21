/** 出站图片压缩。 */
import { readFile, writeFile } from 'node:fs/promises';
const JPEG_QUALITY = 85;
export const MAX_DECODE_EDGE = 8192;
function isGif(data) {
    return data.length >= 6 && (data.toString('latin1', 0, 6) === 'GIF87a' || data.toString('latin1', 0, 6) === 'GIF89a');
}
function pngDeclaredSize(data) {
    if (data.length < 24 || data.toString('latin1', 0, 8) !== '\x89PNG\r\n\x1a\n' || data.toString('latin1', 12, 16) !== 'IHDR')
        return undefined;
    return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}
function jpegDeclaredSize(data) {
    if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8)
        return undefined;
    let pos = 2;
    while (pos + 2 <= data.length) {
        if (data[pos] !== 0xff)
            return undefined;
        let cursor = pos + 1;
        while (cursor < data.length && data[cursor] === 0xff)
            cursor++;
        if (cursor >= data.length)
            return undefined;
        const marker = data[cursor];
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9))
            return undefined;
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
            if (cursor + 6 > data.length)
                return undefined;
            return { height: data.readUInt16BE(cursor + 2), width: data.readUInt16BE(cursor + 4) };
        }
        if (cursor + 3 > data.length)
            return undefined;
        const length = data.readUInt16BE(cursor + 1);
        if (length < 2)
            return undefined;
        pos = cursor + 1 + length;
    }
    return undefined;
}
export async function webpToPngBase64(src, maxBytes) {
    let data;
    try {
        data = await readFile(src);
    }
    catch {
        return undefined;
    }
    if (data.length < 21 || data.toString('latin1', 0, 4) !== 'RIFF' || data.toString('latin1', 8, 12) !== 'WEBP')
        return undefined;
    if (data.toString('latin1', 12, 16) === 'VP8X' && (data[20] & 0x02) !== 0)
        return undefined;
    let canvas;
    try {
        canvas = await import('@napi-rs/canvas');
    }
    catch {
        return undefined;
    }
    let img;
    try {
        img = await canvas.loadImage(data);
    }
    catch {
        return undefined;
    }
    try {
        const out = canvas.createCanvas(img.width, img.height);
        out.getContext('2d').drawImage(img, 0, 0);
        const png = out.toBuffer('image/png');
        if (png.length > maxBytes)
            return undefined;
        return 'base64://' + png.toString('base64');
    }
    catch {
        return undefined;
    }
}
export async function shrinkImage(src, maxSize) {
    if (maxSize <= 0)
        return undefined;
    let data;
    try {
        data = await readFile(src);
    }
    catch {
        return undefined;
    }
    const size = pngDeclaredSize(data) ?? jpegDeclaredSize(data);
    if (isGif(data) || (size !== undefined && (size.width > MAX_DECODE_EDGE || size.height > MAX_DECODE_EDGE)))
        return undefined;
    let canvas;
    try {
        canvas = await import('@napi-rs/canvas');
    }
    catch {
        return undefined;
    }
    let img;
    try {
        img = await canvas.loadImage(data);
    }
    catch {
        return undefined;
    }
    if (Math.max(img.width, img.height) <= maxSize)
        return undefined;
    const scale = maxSize / Math.max(img.width, img.height);
    const outW = Math.max(1, Math.round(img.width * scale));
    const outH = Math.max(1, Math.round(img.height * scale));
    // JPEG 无 alpha：非 PNG 先铺白底，透明区域不至于变黑。
    const png = /\.png$/i.test(src);
    const out = src.replace(/\.[^.]+$/, '') + '-c' + maxSize + (png ? '.png' : '.jpg');
    const canvasOut = canvas.createCanvas(outW, outH);
    const ctx = canvasOut.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (!png) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);
    }
    ctx.drawImage(img, 0, 0, outW, outH);
    try {
        await writeFile(out, png ? canvasOut.toBuffer('image/png') : canvasOut.toBuffer('image/jpeg', JPEG_QUALITY));
        return out;
    }
    catch {
        return undefined;
    }
}
