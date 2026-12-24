import type { ChatId } from '../../chat/index.js';
import type { CommandContext } from '../commands.js';
export declare function cmdId(ctx: CommandContext, chatId: ChatId): Promise<void>;
export declare function cmdVer(ctx: CommandContext, chatId: ChatId): Promise<void>;
export declare function cmdStatus(ctx: CommandContext, chatId: ChatId): Promise<void>;
export declare function cmdDoctor(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
