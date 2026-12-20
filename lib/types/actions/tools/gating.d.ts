export declare function assertToolAllowed(toolName: string, access: {
    role?: string;
    admin: boolean;
    allowedTools: ReadonlySet<string>;
}, bypassMember?: boolean): void;
export declare function assertNapcatAllowed(action: string, memberTier: boolean, allowed: readonly string[]): void;
