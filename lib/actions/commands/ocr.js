import { describeError } from '../../chat/index.js';
import { fileToBase64 } from '../../media/index.js';
export async function cmdOcr(ctx, chatId) {
    const settings = ctx.registry.getSettings(chatId);
    const pending = settings.pendingImageRef;
    if (pending !== undefined) {
        let resolved;
        try {
            resolved = await ctx.media.resolve(pending, async (kind, file) => {
                if (kind !== 'image')
                    return undefined;
                const got = await ctx.connection.callApi('get_image', { file });
                return { url: got?.url, file: got?.file };
            });
        }
        catch (error) {
            ctx.log('debug', 'pending image resolve failed: ' + describeError(error));
        }
        if (resolved === undefined || resolved.kind !== 'image' || resolved.path === '') {
            await ctx.send(chatId, '💥 图片还没处理完，稍等再 /ocr，或重发一张。');
            return;
        }
        settings.lastImagePath = resolved.path;
        delete settings.pendingImageRef;
    }
    const path = settings.lastImagePath;
    if (path === undefined || path === '') {
        await ctx.send(chatId, '💡 先发一张图片再 /ocr');
        return;
    }
    let image;
    try {
        image = await fileToBase64(path, { maxBytes: ctx.config.outboundImageMaxBytes ?? 8 * 1024 * 1024, allowedRoots: [ctx.media.dir] });
    }
    catch (error) {
        ctx.log('warn', 'ocr image read failed: ' + describeError(error));
        await ctx.send(chatId, `💥 读取图片失败：${describeError(error)}，重发图片后再 /ocr。`);
        return;
    }
    let lines;
    try {
        const data = await ctx.connection.callApi('ocr_image', { image });
        lines = (Array.isArray(data?.texts) ? data.texts.map(item => item.text ?? '').filter(text => text !== '') : []).join('\n');
    }
    catch (error) {
        ctx.log('warn', 'ocr_image failed: ' + describeError(error));
        await ctx.send(chatId, `💥 OCR 失败：${describeError(error)}，稍后重试或重发图片。`);
        return;
    }
    if (lines.trim() === '') {
        await ctx.send(chatId, '📝 OCR 未识别到文本。');
        return;
    }
    await ctx.send(chatId, '📝 OCR 结果：\n\n' + lines);
}
