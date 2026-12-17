type ModelSelection = {
    provider: string;
    model: string;
};
import type { ChatId, ChatSession } from '../../chat/index.js';
import type { CommandContext } from '../commands.js';
export declare function safeModel(getter: () => ModelSelection | undefined, ctx: CommandContext, label: string): ModelSelection | undefined;
export declare const safeDefaultModel: (ctx: CommandContext) => ModelSelection | undefined;
export declare const safeChatModel: (session: ChatSession | undefined, ctx: CommandContext) => ModelSelection | undefined;
export declare const modelLabel: (model: ModelSelection | undefined) => string;
export declare function cmdModel(ctx: CommandContext, chatId: ChatId, arg: string): Promise<void>;
export {};
