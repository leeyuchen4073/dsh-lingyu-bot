/**
 * t2i 对外入口：Markdown 文本 → PNG 卡片（纯渲染，不读配置、不碰媒体 / 出站）。
 * 使用方：chat 出站（超阈值正文走卡片，失败按 reason 回退文本并记日志）与 turn 的中间消息小结卡；
 * 配置由调用方传入：title、footerBrand←cardFooter、fontFiles、fontFamilies、monoFamilies。
 */
import { FontManager, loadCanvasModule } from './fonts.js';
import { paintCard } from './render.js';
export { BODY_FONT_SIZE, CARD_WIDTH } from './render.js';
const errorText = (error) => (error instanceof Error ? error.message : String(error));
const failure = (reason, message) => ({ ok: false, reason, message });
export function createTextImageRenderer(deps = {}) {
    const loadCanvas = deps.loadCanvas ?? loadCanvasModule;
    let canvas;
    let manager;
    return {
        render(text, options = {}) {
            if (typeof text !== 'string' || text.trim() === '')
                return failure('render-failed', 'empty text');
            if (canvas === undefined) {
                try {
                    canvas = loadCanvas();
                }
                catch (error) {
                    return failure('unavailable', 'canvas unavailable: ' + errorText(error));
                }
            }
            let font;
            try {
                const key = JSON.stringify([options.fontFiles ?? [], options.fontFamilies ?? [], options.monoFamilies ?? []]);
                if (manager !== undefined && manager.key === key) {
                    font = manager.font;
                }
                else {
                    font = FontManager.create(options, { ...deps.fontEnv, canvas });
                    manager = { key, font };
                }
            }
            catch (error) {
                return failure('render-failed', 'font init failed: ' + errorText(error));
            }
            if (!font.usable) {
                const detail = font.issues.length > 0 ? ': ' + font.issues.join('; ') : '';
                return failure('no-font', 'no usable CJK font family (set fontFiles/fontFamilies or restore bundled font)' + detail);
            }
            try {
                const painted = paintCard(text, options, font, canvas);
                return { ok: true, png: painted.png, width: painted.width, height: painted.height };
            }
            catch (error) {
                return failure('render-failed', errorText(error));
            }
        },
    };
}
const defaultRenderer = createTextImageRenderer();
/** 渲染 Markdown 文本为 PNG 卡片；不抛异常，失败看返回值的 reason。 */
export function renderTextImage(text, options = {}) {
    return defaultRenderer.render(text, options);
}
