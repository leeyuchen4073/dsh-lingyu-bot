/** t2i 公共出口。 */
import { describeError } from '../shared/error.js';
import { FontManager, loadCanvasModule } from './fonts.js';
import { paintCard } from './render.js';
export { BODY_FONT_SIZE, CARD_WIDTH } from './render.js';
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
                    return failure('unavailable', 'canvas unavailable: ' + describeError(error));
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
                return failure('render-failed', 'font init failed: ' + describeError(error));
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
                return failure('render-failed', describeError(error));
            }
        },
    };
}
const defaultRenderer = createTextImageRenderer();
/** 渲染 Markdown 文本为 PNG 卡片；不抛异常，失败看返回值的 reason。 */
export function renderTextImage(text, options = {}) {
    return defaultRenderer.render(text, options);
}
