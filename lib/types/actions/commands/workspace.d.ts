import type { ChatId } from '../../chat/index.js';
import type { CommandContext } from '../commands.js';
export declare function workspaceSuffix(ctx: CommandContext, cwd: string): Promise<string>;
export declare function cmdWorkspace(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
export declare function cmdPreset(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
