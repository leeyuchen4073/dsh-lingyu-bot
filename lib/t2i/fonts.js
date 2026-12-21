/** t2i 字体环境：惰性加载 canvas，解析 CJK/等宽/emoji 回退链；用户字体 → 本机系统字体（动态验墨）→ 系统扫描 → 内置兜底。 */
import { describeError } from '../shared/error.js';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeFontSize } from './layout.js';
const MAC_MONO_CANDIDATES = ['Menlo', 'SF Mono', 'Courier New'];
const WINDOWS_MONO_CANDIDATES = ['Consolas', 'Cascadia Code', 'Cascadia Mono', 'Courier New'];
const LINUX_MONO_CANDIDATES = ['DejaVu Sans Mono', 'Liberation Mono', 'Nimbus Mono PS', 'Courier New'];
const COMMON_MONO_FALLBACKS = [
    'Consolas', 'Cascadia Code', 'Cascadia Mono', 'Menlo', 'SF Mono',
    'DejaVu Sans Mono', 'Liberation Mono', 'Courier New',
];
const EMOJI_CANDIDATES = ['Apple Color Emoji', 'Noto Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol'];
export const SYSTEM_FONT_DIRS = [
    '/system/fonts', '/product/fonts', '/system_ext/fonts', '/odm/fonts', '/vendor/fonts',
    '/usr/share/fonts', '/usr/local/share/fonts',
];
// 系统里常见日/韩/繁体字面；中文字形优先用显式 SC/Hans/GB/CN 的家族，避免枚举顺序抢到日文或繁体写法。
const SC_FAMILY_RE = /\b(SC|CN|Hans|GB)\b|Simplified/i;
// 裸 Noto CJK TTC 的默认 face 可能不是 SC（历史上专门抽过 SC face）；没有地区后缀就不直接选。
const AMBIGUOUS_CJK_RE = /^(?:Noto\s+(?:Sans|Serif)\s+CJK|Source\s+Han\s+(?:Sans|Serif)(?:\s+HW)?)$/i;
const NON_SC_FAMILY_RE = /\b(?:JP|KR|TC|HK|TW|Japanese|Korean|Traditional|JhengHei|BiauKai|DFKai|DFPMincho|DFMing|DFHei|Yu ?Gothic|Yu ?Mincho|Meiryo|MS ?Gothic|MS ?Mincho|Malgun|Gulim|Klee|Toppan|AR PL|BIZ|IPA|UMing|UKai)\b|Nanum|Myeongjo|Batang|Dotum|UnBatang|UnDotum|LiSong|LiHei|Apple Li|HanaMin|cwTeX|Mplus|M ?PLUS|Gothic|Mincho|MingLiU|Hiragino Sans(?! GB)|Osaka|Kyokasho|Shin Go|Ryumin|リュウミン|教科書|行書|HG正楷|正楷書体|創英角|丸ｺﾞ|ｺﾞｼｯｸ|新細明體|微軟正黑體|微软正黑体|標楷體|游ゴシック|游明朝|メイリオ|ヒラギノ|角ゴ|ゴシック|源ノ|明朝|맑은 고딕|바탕|굴림|돋움|나눔/i;
const SYSTEM_SCAN_LIMIT = 256;
const BUNDLED_CJK_FILE = fileURLToPath(new URL('../../assets/fonts/NotoSansSC-GB2312.otf', import.meta.url));
const BUNDLED_CJK_FAMILY = 'Ling CJK SC';
const SIG_PX = 60;
const TOFU_CP = 0x0378;
/** 首次渲染时才加载原生 canvas（require 自身有缓存）；缺失/坏掉时抛错，由 index 转成 unavailable。 */
export function loadCanvasModule() {
    const mod = createRequire(import.meta.url)('@napi-rs/canvas');
    if (typeof mod.createCanvas !== 'function' || mod.GlobalFonts === undefined)
        throw new Error('@napi-rs/canvas 缺少 createCanvas / GlobalFonts');
    return mod;
}
/** 字符分类只影响选字体：emoji 单独走彩色字体，0x2E80 以下在代码里走等宽，其余按 CJK。 */
export function classifyChar(ch) {
    if (ch === '')
        return 'cjk';
    const cp = ch.codePointAt(0) ?? 0;
    if (cp === 0xFE0F || cp === 0x200D)
        return 'zwj';
    if ((cp >= 0x1F000 && cp <= 0x1FAFF) || (cp >= 0x2600 && cp <= 0x27BF))
        return 'emoji';
    if ((cp >= 0x2B00 && cp <= 0x2BFF) || cp === 0x00A9 || cp === 0x00AE || cp === 0x2122)
        return 'emoji';
    return cp < 0x2E80 ? 'ascii' : 'cjk';
}
// 缺字体时 Skia 会画空心豆腐块：只有 中/国 都真的出墨、且两字不同，才敢用这个家族。
function familyVerdict(canvas, family) {
    const ctx = canvas.createCanvas(SIG_PX, SIG_PX).getContext('2d');
    const inkOf = (ch) => {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, SIG_PX, SIG_PX);
        ctx.font = '40px "' + family + '"';
        ctx.fillStyle = '#000000';
        ctx.fillText(ch, 5, 45);
        const data = ctx.getImageData(0, 0, SIG_PX, SIG_PX).data;
        let ink = 0;
        let hash = 0;
        for (let i = 0; i < data.length; i += 4) {
            if (data[i] < 128) {
                ink += 1;
                hash = (hash * 31 + i) | 0;
            }
        }
        return { ink, hash };
    };
    const tofu = inkOf(String.fromCodePoint(TOFU_CP));
    const zhong = inkOf('中');
    const guo = inkOf('国');
    if (zhong.ink === 0 || guo.ink === 0)
        return 'unknown';
    const floor = Math.max(100, Math.round(tofu.ink * 1.5));
    if (zhong.ink < floor || guo.ink < floor)
        return 'tofu';
    return zhong.ink === guo.ink && zhong.hash === guo.hash ? 'tofu' : 'draws';
}
export class FontManager {
    env;
    cjkFamilies = [];
    issueList = [];
    widths = new Map();
    verdicts = new Map();
    monoFamily;
    emojiFamily;
    measureCtx;
    usableFlag = false;
    constructor(env) {
        this.env = env;
    }
    static create(config = {}, deps) {
        const manager = new FontManager(deps);
        manager.init(config);
        return manager;
    }
    get usable() { return this.usableFlag; }
    /** 解析出的 CJK 回退链（首项即正文实际用到的家族）。 */
    get cjkChain() { return this.cjkFamilies; }
    /** 非致命问题（注册 / 扫描失败）：no-font 时随消息给上层记日志。 */
    get issues() { return this.issueList; }
    familyFor(cls) {
        return cls === 'emoji' ? this.emojiFamily : this.cjkFamilies[0];
    }
    codeFamilyFor(cls) {
        if (cls === 'emoji')
            return this.emojiFamily;
        return cls === 'ascii' ? this.monoFamily ?? this.cjkFamilies[0] : this.cjkFamilies[0];
    }
    ctx() {
        if (this.measureCtx === undefined)
            this.measureCtx = this.env.canvas.createCanvas(4, 4).getContext('2d');
        return this.measureCtx;
    }
    textMetric(key, text, family, size, pick) {
        const cached = this.widths.get(key);
        if (cached !== undefined)
            return cached;
        const ctx = this.ctx();
        ctx.font = size + 'px "' + family + '"';
        const value = pick(ctx.measureText(text));
        this.widths.set(key, value);
        return value;
    }
    charWidth(ch, family, size) {
        return this.textMetric('w|' + family + '|' + size + '|' + ch, ch, family, size, metrics => metrics.width);
    }
    ascent(family, size) {
        return this.textMetric('a|' + family + '|' + size, '中', family, size, metrics => metrics.fontBoundingBoxAscent);
    }
    descent(family, size) {
        return this.textMetric('d|' + family + '|' + size, '中', family, size, metrics => metrics.fontBoundingBoxDescent);
    }
    emojiWidth(size) {
        return this.emojiFamily === undefined ? 0 : this.charWidth('😀', this.emojiFamily, size);
    }
    /** 布局用的单字符宽度；与 render.drawRuns 同一套家族 / 字号 / 回退规则（measure == draw）。 */
    width(ch, size, code) {
        if (ch === '')
            return 0;
        const cls = classifyChar(ch);
        if (cls === 'zwj')
            return 0;
        // 代码上下文里 ASCII 不缩字号，CJK / emoji 缩到 0.85 倍。
        const runSize = code && cls !== 'ascii' ? codeFontSize(size) : size;
        if (cls === 'emoji') {
            const emojiW = this.emojiWidth(runSize);
            if (emojiW > 0)
                return emojiW;
            const cjk = this.familyFor('cjk');
            return cjk !== undefined ? this.charWidth(ch, cjk, runSize) : runSize;
        }
        const family = code ? this.codeFamilyFor(cls) : this.familyFor('cjk');
        return family !== undefined ? this.charWidth(ch, family, runSize) : runSize;
    }
    inkCheck() {
        while (this.cjkFamilies.length > 0) {
            if (this.judge(this.cjkFamilies[0]) === 'draws')
                break;
            this.cjkFamilies.shift();
        }
    }
    judge(family) {
        const cached = this.verdicts.get(family);
        if (cached !== undefined)
            return cached;
        const verdict = familyVerdict(this.env.canvas, family);
        this.verdicts.set(family, verdict);
        return verdict;
    }
    init(config) {
        const { GlobalFonts } = this.env.canvas;
        const registerFile = (path, alias) => {
            try {
                if (GlobalFonts.registerFromPath(path, alias) !== null)
                    return true;
                this.issueList.push('register rejected: ' + path);
            }
            catch (error) {
                this.issueList.push('register failed: ' + path + ' (' + describeError(error) + ')');
            }
            return false;
        };
        for (const file of config.fontFiles ?? []) {
            if (existsSync(file))
                registerFile(file);
            else
                this.issueList.push('font file missing: ' + file);
        }
        let bundledRegistered = false;
        if (existsSync(BUNDLED_CJK_FILE)) {
            if (registerFile(BUNDLED_CJK_FILE, BUNDLED_CJK_FAMILY)) {
                bundledRegistered = true;
                this.verdicts.set(BUNDLED_CJK_FAMILY, 'draws');
            }
        }
        else {
            this.issueList.push('bundled font missing: ' + BUNDLED_CJK_FILE);
        }
        const buildChain = () => {
            const families = GlobalFonts.families.map(info => info.family);
            const pool = new Set(families);
            const preferred = (config.fontFamilies ?? []).filter(name => pool.has(name));
            const system = families.filter(name => name !== BUNDLED_CJK_FAMILY && !NON_SC_FAMILY_RE.test(name) && !AMBIGUOUS_CJK_RE.test(name));
            const scFirst = system.filter(name => SC_FAMILY_RE.test(name));
            const rest = system.filter(name => !SC_FAMILY_RE.test(name));
            return [...new Set([
                    ...preferred,
                    ...scFirst,
                    ...rest,
                    ...(bundledRegistered ? [BUNDLED_CJK_FAMILY] : []),
                ])];
        };
        this.cjkFamilies.push(...buildChain());
        this.inkCheck();
        // 系统家族全部验不过（或 fake/旧 addon 没暴露 bundled alias）时，才扫目录补充一次。
        if ((this.cjkFamilies.length === 0 || this.cjkFamilies[0] === BUNDLED_CJK_FAMILY) && process.platform !== 'darwin') {
            this.scanSystemFonts();
            this.cjkFamilies.length = 0;
            this.cjkFamilies.push(...buildChain());
            this.inkCheck();
        }
        const available = new Set(GlobalFonts.families.map(info => info.family));
        const preferred = config.fontFamilies ?? [];
        const firstAvailable = (names) => names.find(name => available.has(name));
        const platformMono = process.platform === 'darwin' ? MAC_MONO_CANDIDATES : process.platform === 'win32' ? WINDOWS_MONO_CANDIDATES : LINUX_MONO_CANDIDATES;
        this.monoFamily = firstAvailable([
            ...(config.monoFamilies ?? []), ...platformMono, ...preferred, ...COMMON_MONO_FALLBACKS,
        ]);
        this.emojiFamily = firstAvailable([...EMOJI_CANDIDATES, ...preferred]);
        this.usableFlag = this.cjkFamilies.length > 0;
    }
    scanSystemFonts() {
        const dirs = this.env.systemFontDirs ?? SYSTEM_FONT_DIRS;
        let attempts = 0;
        let found = false;
        // 不靠文件名白名单：逐个注册候选字体，看新暴露的家族里有没有能画中文且不是日/韩/繁体的。
        const visit = (dir, depth) => {
            if (found || attempts >= SYSTEM_SCAN_LIMIT || depth > 2)
                return;
            let entries;
            try {
                entries = readdirSync(dir, { withFileTypes: true });
            }
            catch {
                return;
            }
            for (const entry of entries) {
                if (found || attempts >= SYSTEM_SCAN_LIMIT)
                    return;
                const file = join(dir, entry.name);
                if (entry.isDirectory()) {
                    visit(file, depth + 1);
                    if (found)
                        return;
                    continue;
                }
                if (!entry.isFile() && !entry.isSymbolicLink())
                    continue;
                if (!/\.(ttf|otf|ttc)$/i.test(entry.name))
                    continue;
                try {
                    if (!statSync(file).isFile())
                        continue;
                    const before = new Set(this.env.canvas.GlobalFonts.families.map(info => info.family));
                    attempts += 1;
                    this.env.canvas.GlobalFonts.registerFromPath(file);
                    for (const info of this.env.canvas.GlobalFonts.families) {
                        if (before.has(info.family) || info.family === BUNDLED_CJK_FAMILY)
                            continue;
                        if (NON_SC_FAMILY_RE.test(info.family) || AMBIGUOUS_CJK_RE.test(info.family))
                            continue;
                        if (this.judge(info.family) === 'draws') {
                            found = true;
                            return;
                        }
                    }
                }
                catch (error) {
                    this.issueList.push('scan register failed: ' + file + ' (' + describeError(error) + ')');
                }
            }
        };
        for (const dir of dirs) {
            visit(dir, 0);
            if (found)
                return;
        }
    }
}
