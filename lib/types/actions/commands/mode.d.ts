import type { ChatId } from '../../chat/index.js';
import type { CommandContext } from '../commands.js';
export declare const modeLabel: (interimOverride: boolean | undefined, globalInterim: boolean) => string;
export declare function cmdMode(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
