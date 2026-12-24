import type { ChatId, ChatRegistry } from '../../chat/index.js';
export type ToolRegistrar = (tool: any) => void;
export type ToolDefiner = (options: any) => any;
export interface ToolRunContextLike {
    agent?: {
        session?: {
            id?: unknown;
        };
    };
}
export declare const CHAT_ID: {
    readonly type: "string";
    readonly description: "目标会话；省略时默认当前会话";
};
export declare const CHAT_ID_FORMAT: {
    readonly type: "string";
    readonly description: "目标会话 private:<QQ号> 或 group:<群号>；省略=当前";
};
export declare const IMAGE_MAX: number;
export declare const textOutput: (schema: Record<string, unknown>, render: (value: any) => string) => {
    schema: Record<string, unknown>;
    render: (_args: unknown, value: unknown) => {
        type: "text";
        text: string;
    }[];
};
export declare const sessionIdOf: (exec: ToolRunContextLike | undefined) => string | undefined;
export declare function resolveChat(deps: {
    registry: Pick<ChatRegistry, 'chatForSession' | 'toolAccessForSession'>;
}, exec: ToolRunContextLike, chatIdArg: unknown): ChatId;
export declare function fencedMediaFile(path: string, maxBytes: number, allowedRoots: string[]): Promise<string>;
export declare function imageFileBase64(path: string, maxBytes: number, roots: string[]): Promise<string>;
