import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { socialPath } from '../credentials.js';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { setBiliToolConflict } from './conflict.js';
import { biliComments, biliCover, biliDanmaku, biliFrames, biliHot, biliRank, biliRecommend, biliSearch, biliSubtitle, biliVideoInfo, biliWhoami } from './api.js';
const jsonSchema = { type: 'json' };
function textRender(render) {
    return {
        schema: jsonSchema,
        render: (_args, value) => [{ type: 'text', text: render(value) }],
    };
}
function parseRef(raw) {
    if (raw === null || typeof raw !== 'object')
        return undefined;
    const r = raw;
    if (typeof r.attachmentId !== 'string' || typeof r.mediaType !== 'string')
        return undefined;
    return raw;
}
async function saveImage(deps, name, mime, data) {
    try {
        const store = deps.getAttachments?.();
        if (store !== undefined && typeof store.saveImages === 'function') {
            const refs = await store.saveImages([{ data: data, mediaType: mime, name }]);
            const ref = refs[0];
            if (ref !== undefined)
                return { ref };
        }
    }
    catch (e) {
        deps.log?.('debug', 'B站图片存附件失败，改存文件：' + (e instanceof Error ? e.message : String(e)));
    }
    const dir = socialPath(deps.stateDir(), 'tmp', 'bili');
    mkdirSync(dir, { recursive: true });
    const path = join(dir, name);
    writeFileSync(path, data);
    return { path };
}
function imageBlocks(refs) {
    const blocks = [];
    for (const raw of refs) {
        const ref = parseRef(raw);
        if (ref !== undefined)
            blocks.push({ type: 'image', attachment: ref });
    }
    return blocks;
}
export function registerBiliTools(ctx, deps) {
    setBiliToolConflict(false);
    const disposers = [];
    const define = (tool) => defineTool(tool);
    const register = (tool) => {
        var toolName = String(tool?.name ?? '');
        if (deps.enabled !== undefined && !deps.enabled(toolName))
            return;
        try {
            disposers.push(ctx.tools.register(tool));
        }
        catch (e) {
            setBiliToolConflict(true);
            deps.log?.('warn', 'B站工具注册失败（' + String(tool?.name) + '）：' + (e instanceof Error ? e.message : String(e)));
        }
    };
    const bvidArg = { type: 'string', required: true, description: 'BV 号，如 BV1uNk1YxEJQ' };
    register(define({
        name: 'bili_whoami',
        description: '查询当前 B 站登录状态与账号信息',
        parameters: {},
        output: textRender(v => JSON.stringify(v)),
        isConcurrencySafe: () => true,
        execute: async () => biliWhoami(deps.stateDir()),
    }));
    register(define({
        name: 'bili_search',
        description: '搜 B站视频；返回 BV、标题、UP、播放、点赞、弹幕、评论、时长（秒）',
        parameters: {
            keyword: { type: 'string', required: true, description: '关键词' },
            num: { type: 'number', description: '条数 1–50，默认 10' },
            order: { type: 'string', description: 'totalrank 综合（默认）/ click 播放 / pubdate 最新 / dm 弹幕' },
            page: { type: 'number', description: '页码，默认 1' },
        },
        output: textRender(v => JSON.stringify(v)),
        isConcurrencySafe: () => true,
        execute: async (args) => biliSearch(deps.stateDir(), args),
    }));
    register(define({
        name: 'bili_recommend',
        description: 'B站首页推荐流（按当前账号）；返回 BV、标题、UP、播放、时长、推荐理由',
        parameters: { ps: { type: 'number', description: '条数 1–40，默认 20' } },
        output: textRender(v => JSON.stringify(v)),
        isConcurrencySafe: () => true,
        execute: async (args) => biliRecommend(deps.stateDir(), args),
    }));
    register(define({
        name: 'bili_hot',
        description: 'B站热门视频榜',
        parameters: {
            page: { type: 'number', description: '页码，默认 1' },
            size: { type: 'number', description: '每页 1–50，默认 20' },
        },
        output: textRender(v => JSON.stringify(v)),
        isConcurrencySafe: () => true,
        execute: async (args) => biliHot(deps.stateDir(), args),
    }));
    register(define({
        name: 'bili_rank',
        description: 'B站分区排行（3 日 / 7 日）',
        parameters: {
            category: { type: 'string', description: 'all、original、rookie、douga、music、dance、game、knowledge、technology、sports、car、life、food、animal、fashion、ent、cinephile；默认 all' },
            day: { type: 'number', description: '3=三日（默认），7=七日' },
        },
        output: textRender(v => JSON.stringify(v)),
        isConcurrencySafe: () => true,
        execute: async (args) => biliRank(deps.stateDir(), args),
    }));
    register(define({
        name: 'bili_video_info',
        description: 'B站视频详情：标题、简介、UP、时长、分P、标签、播放/弹幕/评论/点赞/投币/收藏/分享',
        parameters: { bvid: bvidArg },
        output: textRender(v => JSON.stringify(v)),
        isConcurrencySafe: () => true,
        execute: async (args) => biliVideoInfo(deps.stateDir(), args),
    }));
    register(define({
        name: 'bili_subtitle',
        description: 'B站视频字幕全文（优先 AI 中文；无字幕时返回说明）',
        parameters: { bvid: bvidArg },
        output: textRender(v => JSON.stringify(v)),
        isConcurrencySafe: () => true,
        execute: async (args) => biliSubtitle(deps.stateDir(), args),
    }));
    register(define({
        name: 'bili_comments',
        description: 'B站视频/动态评论：action=list 查看评论（支持热度/最新、翻页）；action=add 发布一级评论或回复一级评论（root）；action=reply 回复楼中楼（root、parent）；action=delete 删除自己的评论（rpid）。add/reply/delete 作用于当前登录账号',
        parameters: {
            action: { type: 'string', description: 'list 看评论（默认）、add 发评论、reply 回复楼中楼、delete 删除自己的评论' },
            bvid: { type: 'string', required: true, description: 'BV 号，或 B 站视频/动态链接（支持 b23.tv、opus 链接）' },
            num: { type: 'number', description: 'action=list 时条数 1–50，默认 20' },
            page: { type: 'number', description: 'action=list 时的起始页（每页 20 条），默认 1' },
            sort: { type: 'string', description: 'action=list 时排序：hot 热度（默认）、latest 最新' },
            message: { type: 'string', description: 'action=add/reply 时评论正文' },
            root: { type: 'number', description: 'add 时可填，表示回复该一级评论；reply 时必填，为一级评论 rpid' },
            parent: { type: 'number', description: 'reply 时楼中楼里要回复的评论 rpid，不填默认等于 root' },
            rpid: { type: 'number', description: 'action=delete 时要删除的评论 rpid' },
        },
        output: textRender(v => JSON.stringify(v)),
        isConcurrencySafe: () => false,
        execute: async (args) => biliComments(deps.stateDir(), args),
    }));
    register(define({
        name: 'bili_danmaku',
        description: 'B站视频弹幕（文本 + 出现秒数）',
        parameters: {
            bvid: bvidArg,
            num: { type: 'number', description: '条数 1–300，默认 100' },
        },
        output: textRender(v => JSON.stringify(v)),
        isConcurrencySafe: () => true,
        execute: async (args) => biliDanmaku(deps.stateDir(), args),
    }));
    register(define({
        name: 'bili_cover',
        description: 'B站视频封面（约 512px 宽），返回图片和标题/时长',
        parameters: { bvid: bvidArg },
        output: {
            schema: jsonSchema,
            render: (_args, value) => {
                const text = JSON.stringify({ bvid: value?.bvid, title: value?.title, duration: value?.duration, kb: value?.kb, ...(value?.path ? { path: value.path } : {}) });
                return [{ type: 'text', text }, ...imageBlocks([value?.ref])];
            },
        },
        isConcurrencySafe: () => true,
        execute: async (args) => {
            const data = await biliCover(deps.stateDir(), args);
            const saved = await saveImage(deps, 'bili-cover-' + String(data.bvid) + '.jpg', String(data.mime || 'image/jpeg'), data.data);
            return { bvid: data.bvid, title: data.title, duration: data.duration, kb: data.kb, ...saved };
        },
    }));
    register(define({
        name: 'bili_frames',
        description: 'B站视频画面帧（故事板裁 1–6 张），默认按时长均分取 3 张；多P 只覆盖第 1P',
        parameters: {
            bvid: bvidArg,
            num: { type: 'number', description: '帧数 1–6，默认 3；传了 at 就不用它' },
            at: { type: 'array', items: { type: 'number' }, description: '指定时刻（秒）列表' },
        },
        output: {
            schema: jsonSchema,
            render: (_args, value) => {
                const meta = {
                    bvid: value?.bvid, title: value?.title, duration: value?.duration,
                    covered_sec: value?.covered_sec, pages: value?.pages,
                    frames: (value?.frames || []).map((f) => ({ index: f.index, want_sec: f.want_sec, got_sec: f.got_sec, kb: f.kb, ...(f.path ? { path: f.path } : {}) })),
                    failed: value?.failed || [],
                };
                const refs = [];
                for (const f of value?.frames || [])
                    refs.push(f.ref);
                return [{ type: 'text', text: JSON.stringify(meta) }, ...imageBlocks(refs)];
            },
        },
        isConcurrencySafe: () => true,
        execute: async (args) => {
            const data = await biliFrames(deps.stateDir(), args);
            const frames = [];
            for (const f of data.frames || []) {
                const saved = await saveImage(deps, 'bili-frame-' + String(data.bvid) + '-' + String(f.index) + '.jpg', String(f.mime || 'image/jpeg'), f.data);
                frames.push({ index: f.index, want_sec: f.want_sec, got_sec: f.got_sec, kb: f.kb, ...saved });
            }
            return {
                bvid: data.bvid, title: data.title, duration: data.duration,
                covered_sec: data.covered_sec, pages: data.pages, tile: data.tile, frames, failed: data.failed || [],
            };
        },
    }));
    return () => {
        setBiliToolConflict(false);
        for (const dispose of disposers.splice(0)) {
            try {
                dispose();
            }
            catch { /* 已释放 */ }
        }
    };
}
