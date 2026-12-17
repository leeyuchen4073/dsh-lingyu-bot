/** chat 平台提示词 + 提示词/记忆文件加载。 */
import type { ChatId, SessionLog } from '../types.js';
export declare const PROMPT_SECTION_NAME = "channel:bot";
export declare const PROMPT_SECTION_ORDER = 90;
/** 记忆文件大小保险丝（字节）：超过按大小跳过，正常文件原样拼接、不按字符截断。 */
export declare const MEMORY_FILE_MAX_BYTES: number;
export interface PromptFilesConfig {
    dmPromptFile?: string;
    groupPromptFile?: string;
    memoryFilesEnabled?: boolean;
    memoryFiles?: readonly string[];
}
export interface PlatformPromptConfig {
    memberTools: 'none' | 'all';
    promptStyle: 'tag' | 'plain';
}
export type PromptConfig = PromptFilesConfig & PlatformPromptConfig;
export interface PlatformPromptOptions {
    memberTools?: 'none' | 'all';
    promptStyle?: 'tag' | 'plain';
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
export declare function buildPromptSection(chatId: ChatId, config: PromptConfig, loader: PromptLoader): PromptSection;
