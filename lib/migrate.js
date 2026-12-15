/**
 * 旧目录迁移：旧状态目录/媒体目录 → 新目录（已存在不覆盖）；旧提示词目录 → 插件提示词目录。
 * 只在启动时跑一次；失败只告警，不阻断启动。
 */
import { mkdir, readdir, rename, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { dshHome } from './config.js';
import { mediaSubdirForExt } from './media/index.js';
function isStateFile(name) {
    return name.endsWith('.json')
        || name.endsWith('.jsonl')
        || name.endsWith('.jsonl.1') || name.endsWith('.jsonl.2')
        || name.endsWith('.log')
        || name.endsWith('.log.1') || name.endsWith('.log.2')
        || (name.startsWith('qq-diagnostics-') && name.endsWith('.zip'));
}
async function exists(path) {
    try {
        await stat(path);
        return true;
    }
    catch {
        return false;
    }
}
async function moveDir(from, toDir, logger) {
    let names;
    try {
        names = await readdir(from);
    }
    catch {
        return 0;
    }
    let moved = 0;
    for (const name of names) {
        const source = join(from, name);
        const target = join(toDir, name);
        try {
            if (await exists(target)) {
                logger('老目录里的 ' + name + ' 新位置已经有了，留着老的那份不动');
                continue;
            }
            await mkdir(toDir, { recursive: true });
            await rename(source, target);
            moved += 1;
        }
        catch (error) {
            logger('搬家失败 ' + source + ' → ' + target + '：' + String(error));
        }
    }
    return moved;
}
export async function migrateLegacyDirs(options) {
    const home = dshHome();
    const legacyMedia = join(home, 'media', 'onebot');
    const legacyPrompts = join(home, 'onebot', 'prompts');
    const pluginRoot = join(home, 'lingyu-bot');
    const warn = (message) => options.log('warn', message);
    let mediaNames = [];
    try {
        mediaNames = await readdir(legacyMedia);
    }
    catch {
        mediaNames = [];
    }
    if (mediaNames.length > 0) {
        let movedMedia = 0;
        let movedState = 0;
        for (const name of mediaNames) {
            const source = join(legacyMedia, name);
            const isMedia = name.startsWith('media_') || name.startsWith('stt_');
            if (!isMedia && !isStateFile(name))
                continue;
            const target = isMedia
                ? join(options.mediaDir, mediaSubdirForExt(extname(name)), name)
                : join(options.stateDir, name);
            try {
                if (await exists(target)) {
                    warn('老目录里的 ' + name + ' 新位置已经有了，留着老的那份不动');
                    continue;
                }
                await mkdir(join(target, '..'), { recursive: true });
                await rename(source, target);
                if (isMedia)
                    movedMedia += 1;
                else
                    movedState += 1;
            }
            catch (error) {
                warn('搬家失败 ' + source + ' → ' + target + '：' + String(error));
            }
        }
        if (movedMedia + movedState > 0) {
            options.log('info', '旧目录搬家完成：媒体 ' + movedMedia + ' 个 → ' + options.mediaDir
                + '，状态文件 ' + movedState + ' 个 → ' + options.stateDir);
        }
    }
    const movedPrompts = await moveDir(legacyPrompts, join(pluginRoot, 'prompts'), warn);
    if (movedPrompts > 0) {
        options.log('info', '旧提示词搬家完成：' + movedPrompts + ' 个 → ' + join(pluginRoot, 'prompts'));
    }
}
