import type { ImageAttachmentStoreLike } from '../../chat/index.js';
export interface BiliToolDeps {
    stateDir(): string;
    getAttachments?: () => ImageAttachmentStoreLike | undefined;
    log?: (level: any, message: string) => void;
    enabled?: (tool: string) => boolean;
}
export declare function registerBiliTools(ctx: any, deps: BiliToolDeps): () => void;
