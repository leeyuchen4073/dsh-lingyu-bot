export interface TiebaToolDeps {
    stateDir(): string;
    log?: (level: any, message: string) => void;
    enabled?: (tool: string) => boolean;
}
export declare function registerTiebaTools(ctx: any, deps: TiebaToolDeps): () => void;
