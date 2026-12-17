import type { ChatId, SessionLog } from '../chat/index.js';
export declare const QUESTION_TIMEOUT_SECONDS = 300;
export declare const QUESTION_TIMEOUT_MAX_SECONDS = 2147483;
export interface RelayQuestion {
    id: string;
    question: string;
    header: string;
    options: string[];
    multiSelect: boolean;
}
export interface RelayQuestionCall {
    callId: string;
    questions: RelayQuestion[];
    timeoutMs?: number;
}
export declare function normalizeTimeoutSeconds(raw: unknown): number | undefined;
export declare function parseQuestionCall(rawArguments: string | undefined, callId: string | undefined): RelayQuestionCall | undefined;
export declare function renderQuestionCard(call: RelayQuestionCall): string;
export interface AskAnswer {
    id: string;
    selected: string[];
    custom?: string;
}
export declare function parseQuestionAnswer(text: string, questions: readonly RelayQuestion[]): AskAnswer[] | undefined;
export declare function renderPlanCard(rawArguments: string | undefined): string | undefined;
export interface CardRelayContext {
    sendText(chatId: ChatId, text: string): Promise<unknown>;
    log: SessionLog;
    questionRelayEnabled?: boolean;
    onQuestionCall?(chatId: ChatId, call: RelayQuestionCall): void;
}
export declare function relayHostCards(ctx: CardRelayContext, chatId: ChatId, content: readonly unknown[]): void;
