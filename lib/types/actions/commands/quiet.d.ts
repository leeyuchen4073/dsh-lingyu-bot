import type { ChatId } from '../../chat/index.js';
import type { CommandContext } from '../commands.js';
export declare const SILENT_DEFAULT_MINUTES = 30;
export declare const SILENT_MAX_MINUTES: number;
export declare function cmdSilent(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
export declare function cmdInitiative(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
