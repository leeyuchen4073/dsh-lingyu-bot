/**
 * t2i 的字体环境：惰性加载 @napi-rs/canvas / fontkit，解析平台 CJK / 等宽 / emoji 回退链并作宽度源。
 * 来源顺序：用户 fontFiles → 平台/Android 系统字体与 /system/fonts 扫描 → 内置 assets/fonts → Noto TTC 抽 SC face。
 */
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeFontSize } from './layout.js';
const MAC_CJK_CANDIDATES = ['Hiragino Sans GB', 'Songti SC', 'STHeiti', 'Arial Unicode MS'];
const WINDOWS_CJK_CANDIDATES = ['Microsoft YaHei', 'Microsoft YaHei UI', 'SimSun', 'SimHei', 'DengXian', 'KaiTi', 'FangSong'];
const LINUX_CJK_FAMILIES = ['Noto Sans CJK SC', 'Noto Sans SC', 'WenQuanYi Zen Hei', 'WenQuanYi Micro Hei', 'Unifont'];
const KNOWN_CJK_FALLBACKS = ['Microsoft YaHei', 'PingFang SC', 'Source Han Sans SC', 'Noto Sans SC', 'Microsoft JhengHei'];
// 国产 ROM 自带字体（小米等）与 Android 常见家族：优先于通用 Noto，避免同一卡片混用两套拉丁字形。
const CN_CJK_CANDIDATES = ['MiSans VF', 'MI Lan Pro VF', 'MiSans L3', 'Misans TC VF'];
const ANDROID_CJK_CANDIDATES = [
    'HarmonyOS Sans SC', 'HarmonyOS Sans', 'Noto Sans SC', 'Source Han Sans SC',
    'OPPOSans', 'OPPOSans B', 'vivo Sans', 'Noto Serif SC', 'Source Han Serif SC',
];
const MAC_MONO_CANDIDATES = ['Menlo', 'SF Mono', 'Courier New'];
const WINDOWS_MONO_CANDIDATES = ['Consolas', 'Cascadia Code', 'Cascadia Mono', 'Courier New'];
const LINUX_MONO_CANDIDATES = ['DejaVu Sans Mono', 'Liberation Mono', 'Nimbus Mono PS', 'Courier New'];
const COMMON_MONO_FALLBACKS = [
    'Consolas', 'Cascadia Code', 'Cascadia Mono', 'Menlo', 'SF Mono',
    'DejaVu Sans Mono', 'Liberation Mono', 'Courier New',
];
const EMOJI_CANDIDATES = ['Apple Color Emoji', 'Noto Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol'];
// Linux / Android 上 addon 不一定自动加载系统字体，这些路径存在就显式注册。
const LINUX_CJK_FILES = [
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
    '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
    '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',
    '/usr/share/fonts/opentype/unifont/unifont.otf',
    '/usr/share/fonts/opentype/unifont/unifont_upper.otf',
];
const LINUX_MONO_FILES = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
    '/usr/share/fonts/opentype/urw-base35/NimbusMonoPS-Regular.otf',
];
const LINUX_EMOJI_FILES = ['/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'];
export const SYSTEM_FONT_DIRS = [
    '/system/fonts', '/product/fonts', '/system_ext/fonts', '/odm/fonts', '/vendor/fonts',
    '/usr/share/fonts', '/usr/local/share/fonts',
];
export const NOTO_SC_TTC_FILES = [
    '/system/fonts/NotoSansCJK-Regular.ttc',
    '/product/fonts/NotoSansCJK-Regular.ttc',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
];
const SYSTEM_CJK_FILE_RE = /(cjk|han|misans|mipro|harmony|sourcehan|noto[-_]?sans|noto[-_]?serif|wqy|droid.*fallback)/i;
const SYSTEM_SCAN_LIMIT = 8;
const BUNDLED_CJK_FILE = fileURLToPath(new URL('../../assets/fonts/NotoSansSC-GB2312.otf', import.meta.url));
const BUNDLED_CJK_FAMILY = 'Bailing CJK SC';
const EXTRACTED_SC_FAMILY = 'Noto Sans CJK SC';
const TEMP_FONT_PREFIX = 'dsh-t2i-';
const SIG_PX = 60;
const TOFU_CP = 0x0378;
const errorText = (error) => (error instanceof Error ? error.message : String(error));
/** 首次渲染时才加载原生 canvas（require 自身有缓存）；缺失/坏掉时抛错，由 index 转成 unavailable。 */
export function loadCanvasModule() {
    const mod = createRequire(import.meta.url)('@napi-rs/canvas');
    if (typeof mod.createCanvas !== 'function' || mod.GlobalFonts === undefined) {
        throw new Error('@napi-rs/canvas 缺少 createCanvas / GlobalFonts');
    }
    return mod;
}
/** fontkit 只在抽 Noto SC face 时加载；失败不致命（记进 issues，最终可能 no-font）。 */
function loadFontkitModule() {
    try {
        return createRequire(import.meta.url)('fontkit');
    }
    catch {
        return undefined;
    }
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
    /** 非致命问题（注册 / 扫描 / 抽 face 失败、fontkit 缺失）：no-font 时随消息给上层记日志。 */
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
                this.issueList.push('register failed: ' + path + ' (' + errorText(error) + ')');
            }
            return false;
        };
        for (const file of config.fontFiles ?? []) {
            if (existsSync(file))
                registerFile(file);
            else
                this.issueList.push('font file missing: ' + file);
        }
        if (process.platform !== 'darwin') {
            for (const file of [...LINUX_CJK_FILES, ...LINUX_MONO_FILES, ...LINUX_EMOJI_FILES]) {
                if (existsSync(file))
                    registerFile(file);
            }
        }
        if (existsSync(BUNDLED_CJK_FILE)) {
            if (registerFile(BUNDLED_CJK_FILE, BUNDLED_CJK_FAMILY))
                this.verdicts.set(BUNDLED_CJK_FAMILY, 'draws');
        }
        else {
            this.issueList.push('bundled font missing: ' + BUNDLED_CJK_FILE);
        }
        let available = new Set(GlobalFonts.families.map(info => info.family));
        const preferred = config.fontFamilies ?? [];
        // Noto Sans/Serif CJK 的 TTC 默认 face 可能是 JP/Mono：先让 Android 候选试，再由下方抽 SC face 兜底。
        const ambiguousTtc = (name) => /^noto\s*(sans|serif)\s*cjk/i.test(name);
        const buildChain = (pool) => [...new Set([
                ...preferred.filter(name => !ambiguousTtc(name)),
                ...CN_CJK_CANDIDATES,
                ...ANDROID_CJK_CANDIDATES,
                ...preferred.filter(ambiguousTtc),
                ...MAC_CJK_CANDIDATES,
                ...WINDOWS_CJK_CANDIDATES,
                ...LINUX_CJK_FAMILIES,
                ...KNOWN_CJK_FALLBACKS,
                BUNDLED_CJK_FAMILY,
            ].filter(name => pool.has(name)))];
        let chain = buildChain(available);
        if (chain.length === 0 && process.platform !== 'darwin') {
            this.scanSystemFonts();
            available = new Set(GlobalFonts.families.map(info => info.family));
            chain = buildChain(available);
        }
        this.cjkFamilies.push(...chain);
        if (this.cjkFamilies.length === 0 && process.platform !== 'darwin')
            this.extractNotoScFace();
        const firstAvailable = (names) => names.find(name => available.has(name));
        const platformMono = process.platform === 'darwin' ? MAC_MONO_CANDIDATES : process.platform === 'win32' ? WINDOWS_MONO_CANDIDATES : LINUX_MONO_CANDIDATES;
        this.monoFamily = firstAvailable([
            ...(config.monoFamilies ?? []), ...platformMono, ...preferred, ...COMMON_MONO_FALLBACKS,
        ]);
        this.emojiFamily = firstAvailable([...EMOJI_CANDIDATES, ...preferred]);
        if (this.env.verifyInk !== false)
            this.inkCheck();
        this.usableFlag = this.cjkFamilies.length > 0;
    }
    scanSystemFonts() {
        const dirs = this.env.systemFontDirs ?? SYSTEM_FONT_DIRS;
        let registered = 0;
        for (const dir of dirs) {
            if (registered >= SYSTEM_SCAN_LIMIT)
                return;
            let entries;
            try {
                entries = readdirSync(dir);
            }
            catch {
                continue;
            }
            for (const name of entries) {
                if (registered >= SYSTEM_SCAN_LIMIT)
                    return;
                if (!/\.(ttf|otf|ttc)$/i.test(name) || !SYSTEM_CJK_FILE_RE.test(name))
                    continue;
                const file = join(dir, name);
                try {
                    if (!statSync(file).isFile())
                        continue;
                    this.env.canvas.GlobalFonts.registerFromPath(file);
                    registered += 1;
                }
                catch (error) {
                    this.issueList.push('scan register failed: ' + file + ' (' + errorText(error) + ')');
                }
            }
        }
    }
    /**
     * 兜底：从 Noto TTC 抽 SC face 再注册。优先内存注册（GlobalFonts.register(Buffer)）；旧版 addon
     * 没有它时落临时文件，注册后立刻删除——不缓存临时字体，也不交给 media 的 TTL 清理。
     */
    extractNotoScFace() {
        const file = (this.env.notoFiles ?? NOTO_SC_TTC_FILES).find(existsSync);
        if (file === undefined)
            return;
        const fontkit = (this.env.loadFontkit ?? loadFontkitModule)();
        if (fontkit === undefined) {
            this.issueList.push('fontkit unavailable for Noto SC extraction');
            return;
        }
        try {
            const faces = fontkit.openSync(file).fonts;
            if (!Array.isArray(faces))
                return;
            // PostScript 区域码是小写（NotoSansCJKsc-Regular），且 notosanscjk 里也有 "sc" 字母相邻：
            // 只认紧贴 cjk/sans/serif/han 的 sc（并排除 Mono 面）。
            const face = faces.find(item => {
                const name = item.postscriptName ?? '';
                return /(?:cjk|sans|serif|han)sc(?:[-.]|$)/i.test(name) && !/mono/i.test(name);
            });
            if (face === undefined)
                return;
            const subset = face.createSubset();
            for (const cp of face.characterSet)
                subset.includeGlyph(face.glyphForCodePoint(cp));
            if (!this.registerExtractedFace(subset.encode())) {
                this.issueList.push('extracted SC face register failed');
                return;
            }
            this.cjkFamilies.push(EXTRACTED_SC_FAMILY);
        }
        catch (error) {
            this.issueList.push('Noto SC extraction failed: ' + errorText(error));
        }
    }
    registerExtractedFace(data) {
        const globalFonts = this.env.canvas.GlobalFonts;
        // register(Buffer) 是较新 addon 才有的接口；旧版走临时文件，注册后立刻删（不缓存、不共用 TTL）。
        const register = globalFonts.register;
        if (typeof register === 'function') {
            try {
                if (register.call(globalFonts, data, EXTRACTED_SC_FAMILY) != null)
                    return true;
            }
            catch { /* 掉到临时文件方案 */ }
        }
        const dir = mkdtempSync(join(tmpdir(), TEMP_FONT_PREFIX));
        try {
            const path = join(dir, 'sc-face.ttf');
            writeFileSync(path, data);
            return globalFonts.registerFromPath(path, EXTRACTED_SC_FAMILY) !== null;
        }
        finally {
            try {
                rmSync(dir, { recursive: true, force: true });
            }
            catch { /* 清理失败不覆盖注册结果 */ }
        }
    }
}
