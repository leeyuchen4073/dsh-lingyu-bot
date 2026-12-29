/** 宿主工作区目录：0.4.0-alpha.1+ 走 defaultEnvironmentId + environments.mainDirectory，旧宿主回退 workspace.path。 */
export interface WorkspaceDirectorySource {
    path?: string;
    defaultEnvironmentId?: string;
}
export declare function workspaceDirectory(registry: {
    environments?: {
        mainDirectory(id: string): string;
    };
} | undefined, workspace: WorkspaceDirectorySource | undefined): string | undefined;
