import type { ChatId } from '../../chat/index.js';
import type { CommandContext, CommandSender } from '../commands.js';
export declare const NEW_SESSION_NOTICE: "💘 已开启新会话。";
export declare function resetSession(ctx: CommandContext, chatId: ChatId, withTail: boolean): Promise<void>;
export declare function cmdSession(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
export declare function cmdNew(ctx: CommandContext, chatId: ChatId): Promise<void>;
export declare function cmdStop(ctx: CommandContext, chatId: ChatId): Promise<void>;
export declare function cmdSteer(ctx: CommandContext, chatId: ChatId, arg: string, sender: CommandSender): Promise<void>;
export declare function cmdRetry(ctx: CommandContext, chatId: ChatId): Promise<void>;
