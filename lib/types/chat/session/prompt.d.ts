/** chat 平台提示词 + 提示词/记忆文件加载。 */
import type { ChatId, SessionLog } from '../types.js';
export declare const PROMPT_SECTION_NAME = "channel:bot";
export declare const PROMPT_SECTION_ORDER = 90;
/** 记忆文件大小保险丝（字节）：超过按大小跳过，正常文件原样拼接、不按字符截断。 */
export declare const PROMPT_FILE_MAX_BYTES: number;
export interface PromptFilesConfig {
    dmPromptMode?: 'scan' | 'paths';
    dmPromptFile?: readonly string[];
    dmPromptDirs?: readonly string[];
    groupPromptMode?: 'scan' | 'paths';
    groupPromptFile?: readonly string[];
    groupPromptDirs?: readonly string[];
}
export interface PlatformPromptConfig {
    promptStyle: 'tag' | 'plain';
}
export type PromptConfig = PromptFilesConfig & PlatformPromptConfig;
export interface PlatformPromptOptions {
    promptStyle?: 'tag' | 'plain';
    extra?: string;
}
export interface PromptSection {
    name: string;
    order: number;
    text: string;
}
export interface PromptBuildResult {
    kind: 'group' | 'dm';
    extra: string;
}
export declare function stripPromptIndent(raw: string): string;
export declare function expandHome(file: string): string;
/** 提示词/记忆文件读取：绝对路径只认文件；自动扫描只读目录第一层文件（跳过隐藏项和软链接）。>512KB 跳过，正常文件剥每行首尾空白后拼接。 */
export declare function readPromptFiles(files: readonly string[], mode?: 'scan' | 'paths', log?: SessionLog): string;
/** 提示词文件按 mtime 缓存（文件编辑后下次 build 即读到新内容）；读取失败清缓存、warn、返回空串。 */
export declare class PromptLoader {
    private readonly log;
    private readonly cache;
    constructor(options: {
        log: SessionLog;
    });
    private readCached;
    /** chatId 前缀 group: 选群提示词与记忆文件列表，其余按私聊；模式各自跟随 scan/paths。 */
    build(chatId: ChatId, config: PromptFilesConfig): PromptBuildResult;
}
/** 平台说明（tag/plain 两种格式；按需注入附加设定与记忆；成员/受限段见 memberLines）。 */
export declare function buildPlatformPrompt(options?: PlatformPromptOptions): string;
export declare function buildMinimalPromptSection(): PromptSection;
export declare function buildPromptSection(chatId: ChatId, config: PromptConfig, loader: PromptLoader): PromptSection;
