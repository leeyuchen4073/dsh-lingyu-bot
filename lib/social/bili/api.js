import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readSocialCredential } from '../credentials.js';
import { biliCredentialFile } from './login.js';
const require = createRequire(import.meta.url);
const canvas = require('@napi-rs/canvas');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const API = 'https://api.bilibili.com';
const TIMEOUT_MS = 20_000;
const WBI_TAB = [46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52];
const FRAME_MAX = 6;
let wbi;
export function readBiliCredential(stateDir) {
    const data = readSocialCredential(biliCredentialFile(stateDir));
    if (data === undefined)
        return undefined;
    const cred = {
        sessdata: String(data.sessdata ?? ''), bili_jct: String(data.bili_jct ?? ''),
        buvid3: String(data.buvid3 ?? ''), dedeuserid: String(data.dedeuserid ?? ''),
    };
    return cred.sessdata === '' ? undefined : cred;
}
function cookieOf(cred) {
    if (cred === undefined)
        return '';
    return 'SESSDATA=' + cred.sessdata + '; bili_jct=' + cred.bili_jct + '; buvid3=' + cred.buvid3 + '; DedeUserID=' + cred.dedeuserid;
}
function needCred(stateDir) {
    const cred = readBiliCredential(stateDir);
    if (cred === undefined)
        throw new Error('还没登录 B站：在设置页「媒体 → B站」扫码登录');
    return cred;
}
function headersOf(cred) {
    const cookie = cookieOf(cred);
    return { 'user-agent': UA, referer: 'https://www.bilibili.com/', ...(cookie === '' ? {} : { cookie }) };
}
async function rawJson(url, cred) {
    const res = await fetch(url, { headers: headersOf(cred), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok)
        throw new Error('B站接口返回 HTTP ' + res.status);
    return await res.json();
}
async function getJson(url, cred) {
    const body = await rawJson(url, cred);
    if (body?.code !== 0)
        throw new Error('B站接口报错（code ' + String(body?.code) + '）：' + String(body?.message ?? ''));
    return body.data;
}
async function postForm(path, params, cred) {
    const res = await fetch(API + path, {
        method: 'POST',
        headers: { ...headersOf(cred), 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(params).toString(),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok)
        throw new Error('B站接口返回 HTTP ' + res.status);
    const body = await res.json();
    if (body?.code !== 0)
        throw new Error('B站接口报错（code ' + String(body?.code) + '）：' + String(body?.message ?? ''));
    return body.data;
}
async function getBytes(url, cred) {
    const res = await fetch(url, { headers: headersOf(cred), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok)
        throw new Error('下载失败 HTTP ' + res.status);
    const mime = (res.headers.get('content-type') ?? '').split(';')[0].trim();
    return { data: Buffer.from(await res.arrayBuffer()), mime };
}
function httpsUrl(url) {
    const u = String(url ?? '');
    if (u.startsWith('//'))
        return 'https:' + u;
    if (u.startsWith('http://'))
        return 'https://' + u.slice(7);
    return u;
}
function baseName(url) {
    return String(url ?? '').split('/').pop()?.split('.')[0] ?? '';
}
async function mixinKey(cred) {
    if (wbi !== undefined && Date.now() - wbi.at < 3_600_000)
        return wbi.mixin;
    const nav = await rawJson(API + '/x/web-interface/nav', cred);
    const img = baseName(nav?.data?.wbi_img?.img_url);
    const sub = baseName(nav?.data?.wbi_img?.sub_url);
    if (img === '' || sub === '')
        throw new Error('拿不到 B站 WBI 签名密钥');
    const mixin = WBI_TAB.map(i => (img + sub)[i] ?? '').join('').slice(0, 32);
    wbi = { mixin, at: Date.now() };
    return mixin;
}
async function wbiGet(path, params, cred) {
    const url = new URL(API + path);
    for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '')
            url.searchParams.set(k, String(v));
    }
    const mixin = await mixinKey(cred);
    url.searchParams.set('wts', String(Math.round(Date.now() / 1000)));
    const sorted = [...url.searchParams.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const query = sorted.map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v.replace(/[!'()*]/g, ''))).join('&');
    const rid = createHash('md5').update(query + mixin).digest('hex');
    return await getJson(url.toString() + '&w_rid=' + rid, cred);
}
function parseDuration(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw))
        return Math.max(0, Math.floor(raw));
    if (typeof raw !== 'string' || raw.trim() === '')
        return undefined;
    const parts = raw.trim().split(':').map(Number);
    if (parts.some(n => !Number.isFinite(n) || n < 0))
        return undefined;
    return parts.reduce((acc, n) => acc * 60 + Math.floor(n), 0);
}
/** 列表项统一成同一套字段：有就给，没有就不塞空值。时长统一用秒。 */
function brief(item) {
    const stat = item?.stat ?? {};
    const out = {
        bvid: item?.bvid ?? '', title: String(item?.title ?? '').replace(/<em class="keyword">/g, '').replace(/<\/em>/g, ''),
        author: item?.owner?.name ?? item?.author ?? '', play: stat.view ?? item?.play ?? 0,
    };
    const like = item?.like ?? stat.like;
    if (typeof like === 'number')
        out.like = like;
    const danmaku = item?.danmaku ?? stat.danmaku ?? item?.video_review;
    if (typeof danmaku === 'number')
        out.danmaku = danmaku;
    const reply = item?.review ?? stat.reply;
    if (typeof reply === 'number')
        out.reply = reply;
    const duration = parseDuration(item?.duration);
    if (duration !== undefined)
        out.duration = duration;
    if (typeof item?.pubdate === 'number')
        out.pubdate = item.pubdate;
    const tname = String(item?.tname ?? item?.typename ?? '');
    if (tname !== '')
        out.tname = tname;
    const desc = String(item?.desc || item?.description || '').slice(0, 160);
    if (desc !== '')
        out.desc = desc;
    return out;
}
function clampInt(raw, def, min, max) {
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.floor(n))) : def;
}
export async function biliVerifyCredential(cred) {
    try {
        const nav = await rawJson(API + '/x/web-interface/nav', cred);
        const data = nav?.data ?? {};
        if (data.isLogin === true)
            return { ok: true, message: String(data.uname ?? '') };
        return { ok: false, message: String(nav?.message ?? '未登录') };
    }
    catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : String(e) };
    }
}
export async function biliWhoami(stateDir) {
    const cred = readBiliCredential(stateDir);
    if (cred === undefined)
        return { logged_in: false, message: '未登录' };
    const nav = await rawJson(API + '/x/web-interface/nav', cred);
    const data = nav?.data ?? {};
    if (data.isLogin === true)
        return { logged_in: true, uid: String(data.mid ?? cred.dedeuserid), username: String(data.uname ?? '') };
    return { logged_in: false, message: '凭证可能已过期：' + String(nav?.message ?? '未登录') };
}
export async function biliSearch(stateDir, args) {
    const cred = readBiliCredential(stateDir);
    const keyword = String(args.keyword ?? '').trim();
    if (keyword === '')
        throw new Error('keyword 不能为空');
    const num = clampInt(args.num, 10, 1, 50);
    const order = ['totalrank', 'click', 'pubdate', 'dm'].includes(String(args.order)) ? String(args.order) : 'totalrank';
    const page = clampInt(args.page, 1, 1, 100);
    const data = await wbiGet('/x/web-interface/wbi/search/type', {
        search_type: 'video', keyword, order, page, page_size: num,
    }, cred);
    const videos = (Array.isArray(data?.result) ? data.result : []).slice(0, num).map(brief);
    return { keyword, count: videos.length, videos };
}
export async function biliRecommend(stateDir, args) {
    const cred = readBiliCredential(stateDir);
    const ps = clampInt(args.ps, 20, 1, 40);
    const data = await wbiGet('/x/web-interface/wbi/index/top/feed/rcmd', { ps, fresh_type: 4 }, cred);
    const items = Array.isArray(data?.item) ? data.item : [];
    const videos = [];
    for (const it of items) {
        if (it?.goto !== undefined && it.goto !== 'av')
            continue;
        if (it?.bvid === undefined || it.bvid === '')
            continue;
        const dur = it.duration;
        const row = {
            bvid: it.bvid, title: String(it.title ?? '').trim(), author: it.owner?.name ?? '',
            play: it.stat?.view ?? 0, danmaku: it.stat?.danmaku ?? 0, like: it.stat?.like ?? 0,
        };
        const durSec = parseDuration(dur);
        if (durSec !== undefined)
            row.duration = durSec;
        if (typeof it.pubdate === 'number')
            row.pubdate = it.pubdate;
        if (typeof it.stat?.reply === 'number')
            row.reply = it.stat.reply;
        const tname = String(it.tname ?? '');
        if (tname !== '')
            row.tname = tname;
        const desc = String(it.desc ?? '').slice(0, 160);
        if (desc !== '')
            row.desc = desc;
        const reason = it.rcmd_reason?.content;
        if (typeof reason === 'string' && reason !== '')
            row.reason = reason;
        videos.push(row);
        if (videos.length >= ps)
            break;
    }
    return { source: 'recommend', count: videos.length, videos };
}
export async function biliHot(stateDir, args) {
    const page = clampInt(args.page, 1, 1, 100);
    const size = clampInt(args.size, 20, 1, 50);
    const data = await getJson(API + '/x/web-interface/popular?pn=' + page + '&ps=' + size);
    const list = Array.isArray(data?.list) ? data.list : [];
    return { page, count: list.length, videos: list.map(brief) };
}
const RANK_TYPES = {
    all: [0, 'all'], original: [0, 'origin'], rookie: [0, 'rookie'],
    douga: [1, 'all'], music: [3, 'all'], dance: [129, 'all'], game: [4, 'all'],
    knowledge: [36, 'all'], technology: [188, 'all'], sports: [234, 'all'], car: [223, 'all'],
    life: [160, 'all'], food: [211, 'all'], animal: [217, 'all'], fashion: [155, 'all'],
    ent: [5, 'all'], cinephile: [181, 'all'],
};
export async function biliRank(stateDir, args) {
    const category = String(args.category ?? 'all').toLowerCase();
    const [rid, type] = RANK_TYPES[category] ?? RANK_TYPES.all;
    const day = Number(args.day) === 7 ? 7 : 3;
    const data = await getJson(API + '/x/web-interface/ranking/v2?rid=' + rid + '&type=' + type);
    const list = Array.isArray(data?.list) ? data.list : [];
    const videos = list.map((it) => {
        const row = brief(it);
        if (typeof it.stat?.coin === 'number')
            row.coin = it.stat.coin;
        return row;
    });
    return { category, day, count: videos.length, videos };
}
async function viewInfo(bvid, cred) {
    if (bvid === '')
        throw new Error('bvid 不能为空');
    return await getJson(API + '/x/web-interface/view?bvid=' + encodeURIComponent(bvid), cred);
}
export async function biliVideoInfo(stateDir, args) {
    const cred = readBiliCredential(stateDir);
    const info = await viewInfo(String(args.bvid ?? '').trim(), cred);
    const stat = info?.stat ?? {};
    const out = {
        bvid: info?.bvid, aid: info?.aid, title: info?.title, description: info?.desc,
        author: info?.owner?.name, duration: info?.duration, pages: (info?.pages ?? []).length, tags: [],
        stat: { view: stat.view ?? 0, danmaku: stat.danmaku ?? 0, reply: stat.reply ?? 0, favorite: stat.favorite ?? 0, coin: stat.coin ?? 0, like: stat.like ?? 0, share: stat.share ?? 0 },
    };
    try {
        const detail = await getJson(API + '/x/web-interface/view/detail?bvid=' + encodeURIComponent(String(info?.bvid ?? args.bvid)), cred);
        const tags = Array.isArray(detail?.Tags) ? detail.Tags.map((t) => t?.tag_name).filter(Boolean) : [];
        out.tags = tags;
    }
    catch { /* 标签拿不到不影响详情 */ }
    return out;
}
export async function biliSubtitle(stateDir, args) {
    const cred = needCred(stateDir);
    const bvid = String(args.bvid ?? '').trim();
    const info = await viewInfo(bvid, cred);
    const cid = info?.cid ?? info?.pages?.[0]?.cid ?? 0;
    if (!cid)
        throw new Error('拿不到 cid');
    const data = await wbiGet('/x/player/wbi/v2', { bvid: info.bvid ?? bvid, cid }, cred);
    const subs = Array.isArray(data?.subtitle?.subtitles) ? data.subtitle.subtitles : [];
    if (subs.length === 0)
        return { bvid, title: info?.title ?? '', message: '该视频没有字幕' };
    const target = subs.find(s => ['ai-zh', 'zh-CN', 'zh'].includes(String(s?.lan))) ?? subs[0];
    const url = httpsUrl(target?.subtitle_url);
    if (url === '')
        throw new Error('字幕地址为空');
    const body = await rawJson(url);
    const texts = (Array.isArray(body?.body) ? body.body : []).map((item) => String(item?.content ?? ''));
    return { bvid, title: info?.title ?? '', language: target?.lan_doc ?? '', segments: texts.length, text: texts.join('\n') };
}
async function resolveCommentTarget(input, cred) {
    let url = input.trim();
    if (url === '')
        throw new Error('缺少 BV 号或视频/动态链接');
    if (/^https?:\/\//i.test(url)) {
        const res = await fetch(url, { headers: headersOf(cred), redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
        try {
            await res.body?.cancel();
        }
        catch { /* 忽略取消响应体的错误 */ }
        url = res.url || url;
    }
    const bv = url.match(/BV[0-9A-Za-z]+/)?.[0];
    if (bv !== undefined) {
        const info = await viewInfo(bv, cred);
        const aid = Number(info?.aid);
        if (!Number.isFinite(aid) || aid <= 0)
            throw new Error('拿不到 aid');
        return { kind: 'video', bvid: String(info?.bvid ?? bv), type: 1, oid: String(aid) };
    }
    const dynMatch = url.match(/(?:opus|dynamic)\/(\d+)/) ?? url.match(/^(\d+)$/);
    if (dynMatch === null)
        throw new Error('无法识别链接，请提供 BV 号、视频链接或动态链接');
    const id = dynMatch[1];
    const data = await getJson(API + '/x/polymer/web-dynamic/v1/detail?id=' + encodeURIComponent(id), cred);
    const basic = data?.item?.basic ?? {};
    const type = Number(basic.comment_type);
    const oid = String(basic.comment_id_str ?? '').trim();
    if (!Number.isFinite(type) || type <= 0 || oid === '')
        throw new Error('这条动态没有可用的评论区');
    return { kind: 'dynamic', dynamic: id, type, oid };
}
function targetOutput(target) {
    return target.kind === 'video' ? { bvid: target.bvid } : { dynamic: target.dynamic };
}
function targetLink(target, linkId) {
    if (!Number.isFinite(linkId) || linkId <= 0)
        return undefined;
    if (target.kind === 'video')
        return 'https://www.bilibili.com/video/' + String(target.bvid ?? '') + '#reply' + String(linkId);
    return 'https://www.bilibili.com/opus/' + String(target.dynamic ?? '');
}
async function listBiliComments(stateDir, args) {
    const cred = readBiliCredential(stateDir);
    const target = await resolveCommentTarget(String(args.bvid ?? ''), cred);
    const num = clampInt(args.num, 20, 1, 50);
    const startPage = clampInt(args.page, 1, 1, 10000);
    const sort = String(args.sort ?? 'hot').trim() === 'latest' ? 'latest' : 'hot';
    const mode = sort === 'latest' ? 2 : 3;
    const comments = [];
    let cursor = 0;
    let page = 1;
    let fetchError;
    while (comments.length < num) {
        try {
            const data = await getJson(API + '/x/v2/reply/main?type=' + target.type + '&oid=' + encodeURIComponent(target.oid) + '&mode=' + mode + '&next=' + cursor + '&ps=20', cred);
            const replies = Array.isArray(data?.replies) ? data.replies : [];
            if (replies.length === 0)
                break;
            if (page >= startPage) {
                for (const r of replies) {
                    if (comments.length >= num)
                        break;
                    const c = {
                        rpid: r.rpid ?? 0, user: r.member?.uname ?? '', content: r.content?.message ?? '',
                        like: r.like ?? 0, reply_count: r.rcount ?? 0, time: r.ctime ?? 0,
                    };
                    const subs = (Array.isArray(r.replies) ? r.replies : []).slice(0, 2).map((sub) => ({
                        user: sub.member?.uname ?? '', content: sub.content?.message ?? '', like: sub.like ?? 0,
                    }));
                    if (subs.length > 0)
                        c.top_replies = subs;
                    comments.push(c);
                }
            }
            const nextCursor = Number(data?.cursor?.next);
            if (data?.cursor?.is_end === true || !Number.isFinite(nextCursor) || nextCursor === cursor)
                break;
            cursor = nextCursor;
            page += 1;
        }
        catch (e) {
            fetchError = e instanceof Error ? e.message : String(e);
            break;
        }
    }
    return { ...targetOutput(target), sort, count: comments.length, comments, ...(fetchError !== undefined ? { error: fetchError } : {}) };
}
async function postBiliComment(stateDir, args, action) {
    const message = String(args.message ?? '').trim();
    if (message === '')
        throw new Error('评论内容不能为空');
    const rawRoot = Number(args.root ?? 0);
    const rawParent = Number(args.parent ?? 0);
    const root = Number.isFinite(rawRoot) && rawRoot > 0 ? rawRoot : 0;
    const parent = Number.isFinite(rawParent) && rawParent > 0 ? rawParent : 0;
    if (action === 'reply' && root === 0)
        throw new Error('回复评论需要 root（一级评论 rpid）');
    const cred = needCred(stateDir);
    if (cred.bili_jct === '')
        throw new Error('B站登录凭证缺少 bili_jct，无法发评论，请重新登录');
    const target = await resolveCommentTarget(String(args.bvid ?? ''), cred);
    const params = {
        type: String(target.type), oid: target.oid, message, plat: '1', csrf: cred.bili_jct,
    };
    if (root > 0) {
        params.root = String(root);
        params.parent = String(action === 'add' || parent === 0 ? root : parent);
    }
    const data = await postForm('/x/v2/reply/add', params, cred);
    const rpid = String(data?.rpid ?? data?.rpid_str ?? '');
    const linkId = root > 0 ? root : Number(rpid);
    const out = { ok: true, action, ...targetOutput(target), rpid, message: '已发布' };
    const link = targetLink(target, linkId);
    if (link !== undefined)
        out.link = link;
    if (root > 0) {
        out.root = String(root);
        out.parent = params.parent;
    }
    return out;
}
async function deleteBiliComment(stateDir, args) {
    const rawRpid = Number(args.rpid ?? 0);
    const rpid = Number.isFinite(rawRpid) && rawRpid > 0 ? rawRpid : 0;
    if (rpid === 0)
        throw new Error('删除评论需要 rpid');
    const cred = needCred(stateDir);
    if (cred.bili_jct === '')
        throw new Error('B站登录凭证缺少 bili_jct，无法删除评论，请重新登录');
    const target = await resolveCommentTarget(String(args.bvid ?? ''), cred);
    await postForm('/x/v2/reply/del', {
        type: String(target.type), oid: target.oid, rpid: String(rpid), csrf: cred.bili_jct,
    }, cred);
    return { ok: true, action: 'delete', ...targetOutput(target), rpid: String(rpid), message: '已删除' };
}
export async function biliComments(stateDir, args) {
    const action = String(args.action ?? 'list').trim() || 'list';
    if (action === 'list')
        return await listBiliComments(stateDir, args);
    if (action === 'add' || action === 'reply')
        return await postBiliComment(stateDir, args, action);
    if (action === 'delete')
        return await deleteBiliComment(stateDir, args);
    throw new Error('action 只能是 list、add、reply、delete');
}
export async function biliDanmaku(stateDir, args) {
    const cred = readBiliCredential(stateDir);
    const bvid = String(args.bvid ?? '').trim();
    const num = clampInt(args.num, 100, 1, 300);
    const info = await viewInfo(bvid, cred);
    const cid = info?.cid ?? info?.pages?.[0]?.cid ?? 0;
    if (!cid)
        throw new Error('拿不到 cid');
    const res = await fetch(API + '/x/v1/dm/list.so?oid=' + cid, { headers: headersOf(cred), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok)
        throw new Error('弹幕接口返回 HTTP ' + res.status);
    const xml = await res.text();
    const out = [];
    const re = /<d p="([^"]+)">([^<]*)<\/d>/g;
    let m;
    while ((m = re.exec(xml)) !== null && out.length < num) {
        const time = Number(m[1].split(',')[0]);
        const text = m[2].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
        if (Number.isFinite(time))
            out.push({ text, time });
    }
    return { bvid, count: out.length, danmakus: out };
}
export async function biliCover(stateDir, args) {
    const cred = readBiliCredential(stateDir);
    const bvid = String(args.bvid ?? '').trim();
    const info = await viewInfo(bvid, cred);
    const pic = String(info?.pic ?? '');
    if (pic === '')
        throw new Error('这个视频没有封面地址');
    const url = httpsUrl(pic.split('@')[0]) + '@512w.jpg';
    const { data, mime } = await getBytes(url, undefined);
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mime))
        throw new Error('封面不是可用的图片类型：' + mime);
    if (data.length > 8 * 1024 * 1024)
        throw new Error('封面太大（' + Math.round(data.length / 1024) + 'KB）');
    return { bvid, title: info?.title, duration: info?.duration, mime: mime || 'image/jpeg', kb: Math.round(data.length / 1024 * 10) / 10, data };
}
function snapshotEntries(data, duration) {
    const raws = [];
    const list = Array.isArray(data?.index) ? data.index : [];
    list.forEach((item, i) => {
        const ts = item !== null && typeof item === 'object' ? item.timestamp : item;
        const v = Number(ts);
        if (Number.isFinite(v))
            raws.push([v, i]);
    });
    if (raws.length === 0)
        return [];
    const biggest = Math.max(...raws.map(r => r[0]));
    const scale = duration > 0 && biggest > duration * 1.5 ? 1000 : 1;
    return raws.map(([v, i]) => [v / scale, i]);
}
async function entriesFromPvdata(data) {
    const url = httpsUrl(data?.pvdata);
    if (url === '')
        return [];
    try {
        const { data: raw } = await getBytes(url, undefined);
        if (raw.length === 0 || raw.length % 2 !== 0 || raw.length / 2 > 20000)
            return [];
        const out = [];
        for (let i = 0; i < raw.length / 2; i += 1)
            out.push([raw.readUInt16BE(i * 2), i]);
        return out;
    }
    catch {
        return [];
    }
}
export async function biliFrames(stateDir, args) {
    const cred = readBiliCredential(stateDir);
    const bvid = String(args.bvid ?? '').trim();
    const info = await viewInfo(bvid, cred);
    const duration = Number(info?.duration ?? 0);
    const pages = Array.isArray(info?.pages) ? info.pages : [];
    const cid = info?.cid ?? pages[0]?.cid ?? 0;
    if (!cid)
        throw new Error('拿不到 cid');
    let covered = pages.length > 0 ? Number(pages[0]?.duration ?? duration) : duration;
    if (!covered)
        covered = duration;
    let snap = {};
    let entries = [];
    let lastErr;
    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            snap = await getJson(API + '/x/player/videoshot?bvid=' + encodeURIComponent(String(info?.bvid ?? bvid)) + '&cid=' + cid + '&index=1', cred) ?? {};
            lastErr = undefined;
        }
        catch (e) {
            snap = {};
            lastErr = e;
        }
        entries = snapshotEntries(snap, covered);
        if (entries.length === 0)
            entries = await entriesFromPvdata(snap);
        if (entries.length > 0 && Array.isArray(snap.image) && snap.image.length > 0)
            break;
        if (attempt < 1)
            await new Promise(r => setTimeout(r, 1000));
    }
    const sheets = Array.isArray(snap?.image) ? snap.image : [];
    if (entries.length === 0 || sheets.length === 0) {
        throw new Error('取不到画面快照（试了 2 次）' + (lastErr !== undefined ? '：' + (lastErr instanceof Error ? lastErr.message : String(lastErr)) : ''));
    }
    const storyMax = Math.max(...entries.map(e => e[0]));
    if (storyMax > 0)
        covered = Math.min(covered, storyMax);
    const atRaw = Array.isArray(args.at) ? args.at : [];
    const targets = atRaw.length > 0
        ? atRaw.slice(0, FRAME_MAX).map(t => Math.min(Math.max(0, Number(t)), Math.max(0, covered - 0.1))).filter(t => Number.isFinite(t))
        : (() => {
            const n = clampInt(args.num, 3, 1, FRAME_MAX);
            return Array.from({ length: n }, (_, i) => covered * (i + 1) / (n + 1));
        })();
    const picked = targets.map(t => {
        let best = entries[0];
        for (const e of entries)
            if (Math.abs(e[0] - t) < Math.abs(best[0] - t))
                best = e;
        return { want: Math.round(t * 10) / 10, got: Math.round(best[0] * 10) / 10, tile: best[1] };
    });
    const tw = Number(snap.img_x_size ?? 480);
    const th = Number(snap.img_y_size ?? 270);
    const cache = new Map();
    const getSheet = async (no) => {
        if (!cache.has(no)) {
            if (no >= sheets.length)
                throw new Error('拼图 ' + no + ' 不存在（共 ' + sheets.length + ' 张）');
            const { data } = await getBytes(httpsUrl(sheets[no]), undefined);
            cache.set(no, await canvas.loadImage(data));
        }
        return cache.get(no);
    };
    let cap;
    const frames = [];
    const failed = [];
    for (let i = 0; i < picked.length; i += 1) {
        const { want, got, tile } = picked[i];
        try {
            const img = await getSheet(0);
            if (cap === undefined)
                cap = Math.max(1, Math.floor(img.width / tw) * Math.floor(img.height / th));
            const sheetNo = Math.floor(tile / cap);
            const pos = tile % cap;
            const sheetImg = await getSheet(sheetNo);
            const cols = Math.max(1, Math.floor(sheetImg.width / tw));
            const rows = Math.max(1, Math.floor(sheetImg.height / th));
            if (pos >= cols * rows)
                throw new Error('第 ' + pos + ' 块超出拼图（只有 ' + cols + '×' + rows + '）');
            const col = pos % cols;
            const row = Math.floor(pos / cols);
            const out = canvas.createCanvas(tw, th);
            const ctx = out.getContext('2d');
            ctx.drawImage(sheetImg, col * tw, row * th, tw, th, 0, 0, tw, th);
            const jpeg = Buffer.from(out.toBuffer('image/jpeg', 85));
            frames.push({ index: i, want_sec: want, got_sec: got, mime: 'image/jpeg', kb: Math.round(jpeg.length / 1024 * 10) / 10, data: jpeg });
        }
        catch (e) {
            failed.push({ index: i, want_sec: want, got_sec: got, reason: e instanceof Error ? e.message : String(e) });
        }
    }
    if (frames.length === 0)
        throw new Error('一帧都没取到');
    return {
        bvid, title: info?.title, duration, covered_sec: Math.round(covered * 10) / 10,
        pages: Math.max(1, pages.length), tile: tw + 'x' + th, frames, failed,
    };
}
