import { defineTool } from '@deepseek-ai/dsh-tools';
import { TiebaClient, addPost, consume, getComments, getPosts, getThreads, initClient } from 'tieba.js';
import { readTiebaCredential } from './login.js';
const jsonSchema = { type: 'json' };
const textRender = (render) => ({
    schema: jsonSchema,
    render: (_args, value) => [{ type: 'text', text: render(value) }],
});
const jsonOut = JSON.stringify;
const HTML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function cleanHtml(raw) {
    return String(raw ?? '')
        .replace(/<[^>]*>/g, '')
        .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, entity) => {
        if (entity[0] === '#') {
            const hex = entity[1] === 'x' || entity[1] === 'X';
            const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
            return Number.isFinite(code) ? String.fromCodePoint(code) : all;
        }
        return HTML_ENTITIES[entity.toLowerCase()] ?? all;
    })
        .replace(/\u200b/g, '')
        .trim();
}
/** 把贴吧 PbContent 分段数组转成纯文本，不保留标签和图片地址。 */
function contentText(items) {
    if (!Array.isArray(items))
        return '';
    let out = '';
    for (const raw of items) {
        const item = raw;
        const type = Number(item.type);
        if (type === 0 || type === 9 || type === 18 || type === 27 || type === 40)
            out += String(item.text ?? '');
        else if (type === 1)
            out += String(item.text ?? item.link ?? '');
        else if (type === 2 || type === 11)
            out += '[' + String(item.c ?? '表情') + ']';
        else if (type === 3 || type === 20)
            out += '[图片]';
        else if (type === 4)
            out += String(item.text ?? '');
        else if (type === 5)
            out += '[视频]';
        else if (type === 10)
            out += '[语音]';
    }
    return cleanHtml(out);
}
function userName(user, fallbackId) {
    return cleanHtml(user?.nameShow || user?.name || (fallbackId === undefined || fallbackId === '' ? '匿名' : String(fallbackId)));
}
function formatTime(sec) {
    const n = Number(sec);
    if (!Number.isFinite(n) || n <= 0)
        return undefined;
    try {
        return new Intl.DateTimeFormat('zh-CN', {
            timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
        }).format(new Date(n * 1000));
    }
    catch {
        return new Date(n * 1000).toISOString();
    }
}
function pageOf(page) {
    if (page == null)
        return undefined;
    return {
        current: page.currentPage,
        total_pages: page.totalPage,
        total_count: page.totalCount,
        has_more: page.hasMore === 1 || page.hasMore === true,
    };
}
function clientOf(deps) {
    const cred = readTiebaCredential(deps.stateDir());
    if (cred === undefined)
        throw new Error('还没登录贴吧：在设置页「通用 → 贴吧」导入 Cookie');
    initClient(new TiebaClient({ bduss: cred.bduss }));
}
function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}
function compact(value) {
    if (Array.isArray(value))
        return value.map(compact);
    if (value !== null && typeof value === 'object') {
        const out = {};
        for (const [key, item] of Object.entries(value))
            if (item !== undefined)
                out[key] = compact(item);
        return out;
    }
    return value;
}
async function mobileGet(deps, path, params) {
    const cred = readTiebaCredential(deps.stateDir());
    if (cred === undefined)
        throw new Error('还没登录贴吧：在设置页「通用 → 贴吧」导入 Cookie');
    const cookie = 'BDUSS=' + cred.bduss + (cred.stoken !== '' ? '; STOKEN=' + cred.stoken : '');
    const res = await fetch('https://tieba.baidu.com' + path + '?' + new URLSearchParams(params).toString(), {
        headers: { cookie, 'user-agent': 'Mozilla/5.0 (Linux; Android 12)', referer: 'https://tieba.baidu.com/' },
        signal: AbortSignal.timeout(15000),
    });
    if (!res.ok)
        throw new Error('贴吧接口返回 HTTP ' + res.status);
    const text = await res.text();
    let json;
    try {
        json = JSON.parse(text);
    }
    catch {
        throw new Error('贴吧返回的不是 JSON（可能被风控）');
    }
    if (json?.no !== undefined && json.no !== 0)
        throw new Error(String(json.error ?? ('错误码 ' + json.no)));
    return json?.data;
}
async function forumSearchOf(deps, query, page) {
    return mobileGet(deps, '/mo/q/search/forum', { word: query, pn: String(page) });
}
async function forumIdOf(deps, fname) {
    const res = await forumSearchOf(deps, fname, 1);
    const all = [res?.exactMatch, ...(Array.isArray(res?.fuzzyMatch) ? res.fuzzyMatch : [])].filter(Boolean);
    const match = all.find((item) => item.forum_name === fname || item.forum_name_show === fname) ?? res?.exactMatch ?? all[0];
    if (match === undefined)
        throw new Error('没找到贴吧「' + fname + '」');
    return Number(match.forum_id);
}
export function registerTiebaTools(ctx, deps) {
    const disposers = [];
    const register = (tool) => {
        if (deps.enabled !== undefined && !deps.enabled(String(tool?.name ?? '')))
            return;
        const wrapped = { ...tool, execute: async (...args) => compact(await tool.execute(...args)) };
        try {
            disposers.push(ctx.tools.register(defineTool(wrapped)));
        }
        catch (error) {
            deps.log?.('warn', '贴吧工具注册失败（' + String(tool?.name) + '）：' + errorMessage(error));
        }
    };
    const tidArg = { type: 'number', required: true, description: '主题帖 id（tid）' };
    register({
        name: 'tieba_search_forum',
        description: '搜索百度贴吧；返回贴吧 id、名称、展示名',
        parameters: {
            query: { type: 'string', required: true, description: '关键词或吧名' },
            page: { type: 'number', description: '页码，默认 1' },
        },
        output: textRender(jsonOut),
        isConcurrencySafe: () => true,
        execute: async (args) => {
            try {
                const res = await forumSearchOf(deps, String(args.query ?? ''), Number(args.page ?? 1) || 1);
                const pack = (item) => ({
                    id: String(item.forum_id), name: cleanHtml(item.forum_name), display_name: cleanHtml(item.forum_name_show),
                    members: item.concern_num_ori, posts: item.post_num_ori,
                    intro: cleanHtml(item.intro).slice(0, 100) || undefined,
                });
                return {
                    query: String(args.query ?? ''),
                    exact: res?.exactMatch ? pack(res.exactMatch) : undefined,
                    matches: Array.isArray(res?.fuzzyMatch) ? res.fuzzyMatch.map(pack) : [],
                    has_more: res?.has_more === 1 || res?.has_more === true,
                };
            }
            catch (error) {
                throw new Error('搜索贴吧失败：' + errorMessage(error));
            }
        },
    });
    register({
        name: 'tieba_search_post',
        description: '在指定贴吧内搜索帖子；返回标题、摘要、链接、作者、时间（分页）',
        parameters: {
            fname: { type: 'string', required: true, description: '贴吧名' },
            query: { type: 'string', required: true, description: '搜索关键词' },
            page: { type: 'number', description: '页码，默认 1' },
            size: { type: 'number', description: '每页条数，默认 20，最多 50' },
        },
        output: textRender(jsonOut),
        isConcurrencySafe: () => true,
        execute: async (args) => {
            try {
                const fname = String(args.fname ?? '').trim();
                const query = String(args.query ?? '');
                const page = Number(args.page ?? 1) || 1;
                const size = Math.min(Math.max(Number(args.size ?? 20) || 20, 1), 50);
                const load = (forum) => mobileGet(deps, '/mo/q/search/thread', { word: query, fname: forum, pn: String(page), rn: String(size) });
                let res = await load(fname);
                if ((res?.post_list ?? []).length === 0 && fname.endsWith('吧') && fname.length > 1)
                    res = await load(fname.slice(0, -1));
                return {
                    forum: fname,
                    query,
                    page: Number(res?.current_page ?? page) || page,
                    has_more: res?.has_more === 1 || res?.has_more === true,
                    posts: (Array.isArray(res?.post_list) ? res.post_list : []).map((item) => ({
                        tid: String(item.tid ?? ''), pid: String(item.pid ?? ''),
                        title: cleanHtml(item.title).slice(0, 120),
                        content: cleanHtml(item.content).slice(0, 200),
                        forum: cleanHtml(item.forum_name ?? fname),
                        author: cleanHtml(item.user?.show_nickname || item.user?.user_name || ''),
                        time: formatTime(item.time), reply_count: item.post_num, like_count: item.like_num,
                        link: item.tid ? 'https://tieba.baidu.com/p/' + String(item.tid) + (item.pid ? '?pid=' + String(item.pid) : '') : undefined,
                    })),
                };
            }
            catch (error) {
                throw new Error('搜索帖子失败：' + errorMessage(error));
            }
        },
    });
    register({
        name: 'tieba_threads',
        description: '看某个贴吧的帖子列表；支持排序、只看精华、翻页',
        parameters: {
            fname: { type: 'string', required: true, description: '贴吧名' },
            page: { type: 'number', description: '页码，默认 1' },
            size: { type: 'number', description: '每页条数，默认 30，范围 30–100' },
            sort: { type: 'number', description: '排序：0 热门（无热门分区时为回复时间）、1 发帖时间、2 关注的人、5 回复时间' },
            only_good: { type: 'boolean', description: '只看精华帖' },
        },
        output: textRender(jsonOut),
        isConcurrencySafe: () => true,
        execute: async (args) => {
            try {
                clientOf(deps);
                const res = await consume(getThreads({
                    fname: String(args.fname ?? ''), page: args.page ?? 1,
                    rn: args.size ?? 30, sort: args.sort, onlyGood: args.only_good === true,
                }));
                const forum = res?.forum;
                return {
                    forum: forum ? { id: String(forum.id), name: cleanHtml(forum.name), members: forum.memberNum, threads: forum.threadNum, posts: forum.postNum } : undefined,
                    page: pageOf(res?.page),
                    threads: (Array.isArray(res?.threadList) ? res.threadList : []).map((thread) => ({
                        tid: String(thread.id ?? ''), fid: String(thread.fid ?? ''),
                        title: cleanHtml(thread.title), author: userName(thread.author, thread.authorId),
                        reply_count: thread.replyNum, view_count: thread.viewNum,
                        created_at: formatTime(thread.createTime), last_reply_at: formatTime(thread.lastTimeInt),
                        is_top: thread.isTop === 1, is_good: thread.isGood === 1,
                        excerpt: contentText(thread.firstPostContent).slice(0, 200),
                        link: thread.id ? 'https://tieba.baidu.com/p/' + String(thread.id) : undefined,
                    })),
                };
            }
            catch (error) {
                throw new Error('获取贴吧帖子列表失败：' + errorMessage(error));
            }
        },
    });
    register({
        name: 'tieba_posts',
        description: '看主题帖内容和楼层回复；支持排序、只看楼主、翻页',
        parameters: {
            tid: tidArg,
            page: { type: 'number', description: '页码，默认 1' },
            size: { type: 'number', description: '每页楼层数，默认 20，范围 1–30' },
            sort: { type: 'number', description: '排序：1 时间倒序、2 热门、3 时间正序（默认 3）' },
            only_thread_author: { type: 'boolean', description: '只看楼主' },
        },
        output: textRender(jsonOut),
        isConcurrencySafe: () => true,
        execute: async (args) => {
            try {
                clientOf(deps);
                const res = await consume(getPosts(Number(args.tid), args.page ?? 1, {
                    rn: args.size ?? 20, sort: args.sort, onlyThreadAuthor: args.only_thread_author === true,
                }));
                const users = new Map();
                for (const user of Array.isArray(res?.userList) ? res.userList : [])
                    if (user?.id != null)
                        users.set(String(user.id), user);
                const thread = res?.thread;
                return {
                    forum: res?.forum ? { id: String(res.forum.id), name: cleanHtml(res.forum.name) } : undefined,
                    thread: thread ? {
                        tid: String(thread.id ?? ''), fid: String(thread.fid ?? ''),
                        title: cleanHtml(thread.title), author: userName(thread.author, thread.authorId),
                        reply_count: thread.replyNum, view_count: thread.viewNum,
                        created_at: formatTime(thread.createTime),
                        content: contentText(thread.firstPostContent),
                        link: thread.id ? 'https://tieba.baidu.com/p/' + String(thread.id) : undefined,
                    } : undefined,
                    page: pageOf(res?.page),
                    posts: (Array.isArray(res?.postList) ? res.postList : []).map((post) => ({
                        pid: String(post.id ?? ''), floor: post.floor,
                        author: userName(post.author ?? users.get(String(post.authorId)), post.authorId),
                        time: formatTime(post.time), content: contentText(post.content),
                        agree: Number(post.agree?.agreeNum ?? 0) || 0, sub_post_count: post.subPostNumber ?? 0,
                        link: post.id ? 'https://tieba.baidu.com/p/' + String(args.tid) + '?pid=' + String(post.id) : undefined,
                    })),
                };
            }
            catch (error) {
                throw new Error('获取主题帖失败：' + errorMessage(error));
            }
        },
    });
    register({
        name: 'tieba_comments',
        description: '看某一楼的楼中楼评论；支持翻页',
        parameters: {
            tid: tidArg,
            pid: { type: 'number', required: true, description: '楼层回复 id（pid）' },
            page: { type: 'number', description: '页码，默认 1' },
        },
        output: textRender(jsonOut),
        isConcurrencySafe: () => true,
        execute: async (args) => {
            try {
                clientOf(deps);
                const res = await consume(getComments({ tid: Number(args.tid), pid: Number(args.pid), pn: args.page ?? 1 }));
                return {
                    forum: res?.forum ? { id: String(res.forum.id), name: cleanHtml(res.forum.name) } : undefined,
                    thread_title: cleanHtml(res?.thread?.title ?? ''),
                    tid: String(args.tid), pid: String(args.pid),
                    page: pageOf(res?.page),
                    comments: (Array.isArray(res?.subpostList) ? res.subpostList : []).map((item) => ({
                        pid: String(item.id ?? ''), floor: item.floor,
                        author: userName(item.author, item.authorId),
                        time: formatTime(item.time), content: contentText(item.content),
                        agree: Number(item.agree?.agreeNum ?? 0) || 0,
                    })),
                };
            }
            catch (error) {
                throw new Error('获取楼中楼失败：' + errorMessage(error));
            }
        },
    });
    register({
        name: 'tieba_add_post',
        description: '回复贴吧主题帖（以当前登录账号公开发布）；需已登录贴吧',
        parameters: {
            fname: { type: 'string', required: true, description: '贴吧名' },
            tid: tidArg,
            content: { type: 'string', required: true, description: '回复正文（纯文本）' },
            fid: { type: 'number', description: '贴吧 id；不填会自动按吧名查询' },
        },
        output: textRender(jsonOut),
        isConcurrencySafe: () => false,
        execute: async (args) => {
            try {
                clientOf(deps);
                const fname = String(args.fname ?? '');
                const fid = args.fid ?? await forumIdOf(deps, fname);
                const res = await consume(addPost({ fname, fid: Number(fid), tid: Number(args.tid), content: String(args.content ?? '') }));
                const message = cleanHtml(res?.msg || res?.preMsg || '');
                return {
                    ok: true, forum: fname, fid: Number(fid), tid: String(args.tid),
                    message: message || '回复成功',
                    link: 'https://tieba.baidu.com/p/' + String(args.tid),
                };
            }
            catch (error) {
                throw new Error('回帖失败：' + errorMessage(error));
            }
        },
    });
    return () => {
        for (const dispose of disposers.splice(0)) {
            try {
                dispose();
            }
            catch { /* 已释放 */ }
        }
    };
}
