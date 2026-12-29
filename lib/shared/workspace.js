export function workspaceDirectory(registry, workspace) {
    if (workspace === undefined || workspace === null)
        return undefined;
    const environmentId = workspace.defaultEnvironmentId;
    const environments = registry?.environments;
    if (typeof environmentId === 'string' && environmentId !== '' && environments !== undefined && typeof environments.mainDirectory === 'function') {
        try {
            const directory = environments.mainDirectory(environmentId);
            if (typeof directory === 'string' && directory !== '')
                return directory;
        }
        catch { /* 环境记录缺失时回退旧路径 */ }
    }
    return typeof workspace.path === 'string' && workspace.path !== '' ? workspace.path : undefined;
}
