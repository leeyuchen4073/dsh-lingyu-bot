import type { ChatId } from '../../chat/index.js';
import type { CommandContext } from '../commands.js';
export declare function cmdPlan(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
export declare function cmdGoal(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
export declare function cmdCompact(ctx: CommandContext, chatId: ChatId): Promise<void>;
export declare function cmdPermission(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
