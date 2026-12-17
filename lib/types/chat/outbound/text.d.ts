/**
 * 出站文本处理（纯函数，不读配置、不碰网络）：清洗（模型标签/ACP/Time sampled/复读/信封与用户原话/旁白）、
 * 约定（[[qq_forward]]/[[at:]]/[[face:]]/[[不回]]/歪写标记）、Markdown→QQ、敏感词软审计、空行分条与气泡间隔。
 */
import type { OutboundSegment } from '../types.js';
export interface OutboundCleanOptions {
    promptStyle?: 'tag' | 'plain';
}
export interface BubbleGapConfig {
    bubbleGapBaseMs?: number;
    bubbleGapJitter?: number;
    bubbleGapMinMs?: number;
    bubbleGapMaxMs?: number;
}
export interface ForwardBlockNode {
    name: string;
    content: string;
}
/** QQ 不渲染 Markdown：代码/强调/标题/链接/表格/引用/分隔线全部压平；`[[qq_forward]]` 块由调用方先抽走。 */
export declare function stripMarkdown(text: string): string;
/** `[[qq_forward]] … [[/qq_forward]]`：首行 ≤24 字且无冒号时当节点名，否则整块算内容。 */
export declare const FORWARD_BLOCK_RE: RegExp;
export declare function extractForwardBlocks(text: string, defaultName: string): {
    body: string;
    nodes: ForwardBlockNode[];
};
/** 敏感词软审计：命中只返回模式（调用方 warn+trace，不拦截）；配置留空用内置模式。入参正则由配置边界保证合法。 */
export declare function scanSensitive(text: string, patterns: readonly string[]): string[];
export declare const SILENCE_TOKEN = "[[\u4E0D\u56DE]]";
/** silence 只认整段：全角方括号先转半角，再去空白/引号/反引号后必须恰好是 [[不回]]；夹带正文不算。 */
export declare function isSilenceText(text: string): boolean;
/** `[[at:QQ]]`/`[[face:id]]` → 真段（1–12 位数字）；无命中返回单个 text 段。 */
export declare function splitAtSegments(text: string): OutboundSegment[];
export declare function stripAcpNoise(text: string): string;
export declare function sanitizeAcpSegments(segments: OutboundSegment[]): OutboundSegment[];
export declare function filterBlankTextSegments(segments: OutboundSegment[]): OutboundSegment[];
/** 刷屏复读（只对 ≥300 字长文）：短段连续 ≥8 次压成 1 次；连续 ≥5 行同文只留第一行（可夹空行）。 */
export declare function collapseRepeats(raw: string): string;
/** 模型复读的用户信封（`<msg>` / `<user_message>`）：成对段删、残缺段从行首截到结尾；整条只剩复读 → ''。 */
export declare function cutLeakedEnvelope(raw: string): string;
/** plain 抬头行（`私聊你：`/`群聊：`/`群聊@你：`）；与 chat-tails 的 plain 识别同格式，格式要改两处一起改。 */
export declare function isPlainHeader(line: string): boolean;
/** 切掉模型复读的 plain 用户原话（抬头 + 缩进块）：前面有正文只留正文；整条复读 drop → ''，keep → 只留原话。 */
export declare function cutPlainEcho(text: string, whole: 'drop' | 'keep'): string;
/** 模型正文主清洗（防御开关内走这里；工具文本复用同一入口）。 */
export declare function cleanOutboundText(raw: string, options?: OutboundCleanOptions): string;
/** 歪写标记：只删行首残标记与整行孤标记；`[[at:…]]`/`[[face:…]]` 行不删；句中提及保留。 */
export declare function scrubLeftoverMarkers(raw: string): string;
export declare function isAsideOnly(text: string): boolean;
/**
 * 剥宿主边界泄漏：Time sampled 噪音、`</user>`、system-reminder/skill_content 块、`</input>`；plain 先切用户原话复读；
 * `<msg>`/`<user_message>` 整块包住只留内文、正文后的整块复读丢弃、孤立标签删掉。无信封标签时原样返回。
 */
export declare function stripBoundaryLeakage(text: string, options?: OutboundCleanOptions): string;
/** 按空行分条；冒号引导句 + 后续列表/缩进块（含列表项之间夹空行）合并同一气泡。空输入返回 [text]。 */
export declare function splitBubbles(text: string): string[];
/** 下一条气泡等待：字数 × 基数 × 随机抖动，钳制 [min, max]（默认 150/±25%/400/6000）。 */
export declare function bubbleGapMs(next: string, config?: BubbleGapConfig): number;
export declare const SEGMENTS_INTERVAL_MAX_MS = 3000;
export declare function clampSegmentsInterval(ms: number): number;
