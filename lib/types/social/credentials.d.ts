export declare function socialPath(stateDir: string, ...parts: string[]): string;
export declare function socialCredentialFile(stateDir: string, fileName: string): string;
export declare function saveSocialCredential(file: string, data: unknown): string;
export declare function readSocialCredential(file: string): Record<string, unknown> | undefined;
export declare function removeSocialCredential(file: string): void;
