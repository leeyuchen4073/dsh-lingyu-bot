/**
 * chat 平台提示词 + 提示词/记忆文件加载：bridge 用 buildPromptSection 在 agent scope 装 prompt section；
 * 配置由调用方传入、不读全局 config；成员/受限权限原则集中在 PRINCIPLE + memberLines()。宿主工具不归插件（不包装/不 shadow），
 * 这里只做提示词软限制；插件自己的 qq_* 工具硬门与抓 URL 的内网过滤由 actions/media 落。
 */
import type { ChatId, SessionLog } from '../types.js';
export declare const PROMPT_SECTION_NAME = "channel:bot";
export declare const PROMPT_SECTION_ORDER = 90;
/** 记忆文件大小保险丝（字节）：超过按大小跳过，正常文件原样拼接、不按字符截断。 */
export declare const MEMORY_FILE_MAX_BYTES: number;
/** 斜杠命令默认清单（20 个）；actions 命令表落地后由调用方传实际清单，避免两处漂移。 */
export declare const DEFAULT_SLASH_COMMANDS: readonly ["/new", "/stop", "/steer", "/model", "/workspace", "/preset", "/session", "/status", "/doctor", "/retry", "/id", "/ver", "/ocr", "/silent", "/initiative", "/mode", "/plan", "/permission", "/goal", "/help"];
export interface PromptFilesConfig {
    dmPromptFile?: string;
    groupPromptFile?: string;
    memoryFilesEnabled?: boolean;
    memoryFiles?: readonly string[];
}
export interface PlatformPromptConfig {
    restrictedMemberPrefix: boolean;
    memberTools: 'none' | 'all';
    promptStyle: 'tag' | 'plain';
    askCardRelayEnabled?: boolean;
    approvalRelayEnabled?: boolean;
}
export type PromptConfig = PromptFilesConfig & PlatformPromptConfig;
export interface PlatformPromptOptions {
    restrictedMembers?: boolean;
    memberTools?: 'none' | 'all';
    promptStyle?: 'tag' | 'plain';
    askCardOnQq?: boolean;
    approvalOnQq?: boolean;
    commands?: readonly string[];
    extra?: string;
    memoryText?: string;
}
export interface PromptSection {
    name: string;
    order: number;
    text: string;
}
export interface PromptBuildResult {
    kind: 'group' | 'dm';
    extra: string;
    memoryText: string;
}
export declare function stripPromptIndent(raw: string): string;
export declare function expandHome(file: string): string;
/** 记忆文件读取（仅私聊注入）：同步首读；>512KB 按大小跳过；正常文件 trim 后原样拼接，不再截断；失败 warn 跳过。 */
export declare function readMemoryFiles(files: readonly string[], log?: SessionLog): string;
/** 提示词文件按 mtime 缓存（文件编辑后下次 build 即读到新内容）；读取失败清缓存、warn、返回空串。 */
export declare class PromptLoader {
    private readonly log;
    private readonly cache;
    constructor(options: {
        log: SessionLog;
    });
    private readCached;
    /** chatId 前缀 group: 选群提示词文件，其余按私聊；记忆只喂私聊且开关为 true。 */
    build(chatId: ChatId, config: PromptFilesConfig): PromptBuildResult;
}
/** 平台说明（tag/plain 两种格式；按需注入附加设定与记忆；成员/受限段见 memberLines）。 */
export declare function buildPlatformPrompt(options?: PlatformPromptOptions): string;
/** bridge 在 agent scope 装 prompt section 用：按 chat 读提示词/记忆文件 + 组平台说明。 */
export declare function buildPromptSection(chatId: ChatId, config: PromptConfig, loader: PromptLoader, options?: {
    commands?: readonly string[];
}): PromptSection;
