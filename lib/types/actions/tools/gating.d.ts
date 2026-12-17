export declare const MEMBER_ALLOWED_TOOLS: ReadonlySet<string>;
export declare const MEMBER_ALLOWED_NAPCAT_ACTIONS: ReadonlySet<string>;
export declare function assertToolAllowed(toolName: string, access: {
    role?: string;
    admin: boolean;
    allTools: boolean;
}): void;
export declare function assertNapcatAllowed(action: string, memberTier: boolean): void;
