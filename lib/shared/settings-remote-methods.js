/**
 * 设置页 remote 服务的公开方法清单。
 * 宿主用它注册 @Remote；测试用它核对客户端 descriptor。
 * 客户端运行在 __ModuleLoader__ 环境、无法 require 本文件，因此 client.ts 仍需单独列 descriptor 的方法名和结果类型。
 */
export const SETTINGS_REMOTE_METHODS = [
    'getSettings',
    'getActiveTurns',
    'updateSettings',
    'getAccessibilityState',
    'listWorkspaces',
    'restartHost',
    'reloadPlugin',
    'openQqGroup',
    'getQqLoginState',
    'refreshQqLoginQrcode',
    'getNotice',
    'getBiliState',
    'saveBiliCookie',
    'refreshBiliQrcode',
    'logoutBili',
    'getTiebaState',
    'saveTiebaCookie',
    'logoutTieba',
];
