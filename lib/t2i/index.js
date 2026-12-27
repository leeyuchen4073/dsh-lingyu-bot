import { describeError } from '../shared/error.js';
import { FontManager, loadCanvasModule } from './fonts.js';
import { paintCard, paintCardPages, T2I_SPLIT_CHARS_DEFAULT, T2I_SPLIT_TOLERANCE_DEFAULT } from './render.js';
export { BODY_FONT_SIZE, CARD_LAYOUT_WIDTH, CARD_WIDTH } from './render.js';
const failure = (reason, message) => ({ ok: false, reason, message });
export function createTextImageRenderer() {
    let canvas;
    let manager;
    const execute = (text, options, work) => {
        if (typeof text !== 'string' || text.trim() === '')
            return failure('render-failed', 'empty text');
        if (canvas === undefined) {
            try {
                canvas = loadCanvasModule();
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
                font = FontManager.create(options, { canvas });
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
            return work(font, canvas);
        }
        catch (error) {
            return failure('render-failed', describeError(error));
        }
    };
    return {
        render(text, options = {}) {
            return execute(text, options, (font, canvas) => {
                const painted = paintCard(text, options, font, canvas);
                return { ok: true, png: painted.png, width: painted.width, height: painted.height };
            });
        },
        renderPages(text, options = {}, maxChars = T2I_SPLIT_CHARS_DEFAULT, tolerance = T2I_SPLIT_TOLERANCE_DEFAULT / 100) {
            return execute(text, options, (font, canvas) => {
                const pages = paintCardPages(text, options, font, canvas, maxChars, tolerance);
                return pages.length === 0 ? failure('render-failed', 'empty text') : { ok: true, pages: pages.map(page => ({ png: page.png, width: page.width, height: page.height })) };
            });
        },
    };
}
const defaultRenderer = createTextImageRenderer();
export function renderTextImage(text, options = {}) {
    return defaultRenderer.render(text, options);
}
export function renderTextImagePages(text, options = {}, maxChars = T2I_SPLIT_CHARS_DEFAULT, tolerance = T2I_SPLIT_TOLERANCE_DEFAULT / 100) {
    return defaultRenderer.renderPages(text, options, maxChars, tolerance);
}
