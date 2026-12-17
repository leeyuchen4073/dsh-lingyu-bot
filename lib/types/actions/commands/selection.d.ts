import type { ChatId, PendingSelection } from '../../chat/index.js';
import type { CommandContext } from '../commands.js';
export declare function normalizeArg(arg: string): string;
export interface PendingPick {
    payload: string;
    phase?: 'providers' | 'models';
    provider?: string;
}
export declare function setPendingSelection(ctx: CommandContext, chatId: ChatId, value: PendingSelection | undefined): void;
export declare function resolveNumericSelection(ctx: CommandContext, chatId: ChatId, kind: PendingSelection['kind'], arg: string, command: string): Promise<PendingPick | null | undefined>;
