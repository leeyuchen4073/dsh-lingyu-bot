"use strict";
window.__ModuleLoader__.load({
    id: 'dsh-lingyu-bot',
    factory: (require) => {
        var module = { exports: {} };
        var exports = module.exports;
        var reactModule = require('react');
        var React = reactModule != null && typeof reactModule.createElement === 'function' ? reactModule : reactModule != null ? reactModule.default : null;
        if (React == null || typeof React.createElement !== 'function')
            throw new Error('dsh-lingyu-bot client: react 不可用');
        var HOST_PRIMITIVES_ID = '@deepseek-ai/dsh-client-ui-primitives';
        var primitiveModule = null;
        try {
            primitiveModule = require(HOST_PRIMITIVES_ID);
        }
        catch {
            throw new Error('dsh-lingyu-bot client: host UI primitives 不可用');
        }
        var hostPrimitives = primitiveModule != null && primitiveModule.Switch != null
            ? primitiveModule
            : primitiveModule != null && primitiveModule.default != null && primitiveModule.default.Switch != null
                ? primitiveModule.default
                : null;
        if (hostPrimitives == null || hostPrimitives.Switch == null || hostPrimitives.Tag == null || hostPrimitives.Button == null || hostPrimitives.Toast == null)
            throw new Error('dsh-lingyu-bot client: host UI primitives 不可用');
        var PLUGIN_ID = 'dsh-lingyu-bot';
        var REMOTE_NAMESPACE = 'lingyuSettings';
        var NS = 'bot';
        var SIDEBAR_PANEL_ID = 'lingyu-bot';
        var SIDEBAR_PANEL_ORDER = 20;
        var REPOSITORY_URL = 'https://github.com/leeyuchen4073/dsh-lingyu-bot';
        var QQ_GROUP_SCHEME = 'mqqapi://card/show_pslcard?src_type=internal&version=1&uin=1101635930&card_type=group&source=qrcode';
        var QQ_GROUP_FALLBACK_URL = 'https://qm.qq.com/q/nO0PKepSY';
        var WORKSPACE_RETRY_COOLDOWN_MS = 10_000;
        var TOAST_AUTO_DISMISS_MS = 3000;
        var EMPTY_META = { groups: [], notices: [], numberRange: {}, defaults: {}, resetKeepKeys: [] };
        var LOCALE_ZH = {
            'section.title': '灵雨机器人',
            'settings.title': '灵雨机器人',
            'settings.loading': '正在加载设置',
            'session.none': '暂无会话',
            'session.copyAction': '复制',
            'session.copied': '已复制 session id',
            'session.copyFailed': '复制失败',
            'settings.reload': '重读设置',
            'settings.reloadPlugin': '刷新插件',
            'settings.reset': '恢复默认',
            'settings.restartEngine': '重启引擎',
            'settings.restartConfirm': '确认重启',
            'settings.groupsLabel': '设置分组',
            'settings.busy': '有 {count} 个会话正在运行中，保存会立即生效但不打断当前回合（可继续）',
            'restart.sent': '引擎重启中',
            'reload.sent': '插件重载中',
            'restart.warn': '环境不支持自动重启，确认后请手动启动DSH',
            'update.checking': '正在检查更新',
            'update.latest': '当前已是最新 v{version}',
            'update.noCompatible': '当前环境暂无可用版本',
            'update.availableTitle': '发现新版本',
            'update.currentInline': '当前 v{version} → ',
            'update.latestInline': '最新 v{version}',
            'update.availableTag': '可用更新',
            'notice.title': '版本公告',
            'notice.empty': '暂无公告',
            'notice.failed': '公告加载失败',
            'notice.retry': '重试',
            'notice.close': '关闭',
            'notice.githubFeedback': 'GitHub 反馈',
            'notice.qqGroup': '反馈群：{group}',
            'update.failed': '检查更新失败',
            'update.updateFailed': '更新失败',
            'update.recheck': '重新检查',
            'update.retry': '重试',
            'update.action': '更新',
            'update.close': '关闭',
            'update.done': '更新完成',
            'update.doneRestart': '更新完成，点击标题重载',
            'update.restartPending': '点击标题重载',
            'update.step.checking': '检查更新',
            'update.step.removing': '移除旧版',
            'update.step.installing': '安装新版',
            'update.step.restoring': '安装失败，正在恢复旧版',
            'update.unavailable': '更新服务不可用',
            'save.submit': '保存设置',
            'save.done': '设置已保存',
            'save.accessibilityUnconfirmed': '无障碍系统状态未确认',
            'save.badNumber': '数字字段不合法：{keys}',
            'save.dirtyBadge': '{count} 项未保存',
            'effect.entryInactive': 'dsh-lingyu-bot 条目当前未激活，保存后可能无法生效，请检查插件加载状态。',
            'secret.set': '已配置（脱敏）',
            'secret.unset': '未配置',
            'secret.clear': '清除',
            'field.accessToken.placeholder': '填写 OneBot AccessToken',
            'conflict.title': '( Revision 不一致 ) 设置可能被其他来源修改，请稍后再试',
            'conflict.kept': '( Revision 不一致 ) 设置可能被其他来源修改，已保留 {count} 项未冲突修改，请稍后再试',
            'status.error': '出错',
            'common.retry': '重试',
            'confirm.resetDefaults': '将恢复默认值并保存到配置（QQ 号、管理员/白名单、唤醒词、记忆/提示词文件、工作区路径、连接配置与资源目录保留），确定继续吗？',
            'confirm.resetCount': '将改动 {count} 项',
            'confirm.cancel': '取消',
            'confirm.ok': '确定',
            'field.numberInvalid': '必须是 {range} 的有限数字',
            'field.remoteOverwritten': '可能已被其他来源修改，当前修改未保存',
            'field.newSessionEffect': '新会话生效',
            'field.androidAccessibilityEnabled.state.on': '系统状态：已开启',
            'field.androidAccessibilityEnabled.state.off': '系统状态：已关闭',
            'field.androidAccessibilityEnabled.state.unknown': '系统状态：无 Root 权限',
            'field.androidAccessibilityService.none': '未探测到',
            'field.androidAccessibilityService.source.enabled': '来源：已启用列表',
            'field.androidAccessibilityService.source.pmdump': '来源：pm dump',
            'field.androidAccessibilityService.source.config': '来源：手动配置',
            'field.bubblesEnabled.sample': '以3条为例：间隔约 {gaps}（当前）',
            'field.stringArray.placeholder.default': '分割方式：逗号、顿号、分号、换行',
            'tools.restricted': '受限用户',
            'tools.restrictedHint': '控制受限用户能调用哪些工具；管理员不受开关限制。',
            'tools.globalHint': '工具总开关；关掉后模型看不到该工具，也不可调用。',
            'tools.global': '工具开关',
            'workspace.fetchFailed': '本次拉取 workspace 列表失败，可直接输入路径。',
            'workspace.pick': '选择 workspace',
            'workspace.emptyAvailable': '暂无 workspace 记录，可直接输入路径。',
            'workspace.emptyUnavailable': '无法获取 workspace 列表（宿主未提供 workspace 注册表），可直接输入路径。',
            'notice.textAria': '{label}文案',
            'notices.title': '通知提示',
            'notices.summary': '{count} 项',
            'remote.unavailable': '设置服务不可用（lingyuSettings 未挂载），请检查 settings-remote 插件行。',
            'login.on': 'QQ 已登录',
            'login.off': 'QQ 未登录',
            'login.unconfigured': 'QQ 未配置',
            'login.checking': 'QQ 查询中',
            'login.open': '打开',
            'login.refreshQr': '刷新二维码',
            'login.scanHint': '请使用 QQ 或 TIM 扫描上方二维码',
            'login.qrMissing': '二维码还没出来，稍等一下',
            'login.scanned': '二维码已扫描，等待手机确认',
            'login.initializing': 'QQ 登录成功，正在启动 NapCat',
            'login.reconnecting': '正在重新连接 QQ 登录服务',
            'login.qrAria': 'QQ 登录二维码',
            'login.onebotOn': 'OneBot 已连接',
            'login.onebotOff': 'OneBot 未连接',
            'login.onebotChecking': 'OneBot 查询中',
            'login.refresh': '刷新',
            'login.refreshInfo': 'OneBot 运行：entryActive={entryActive}\nOneBot 连接：connected={connected}\nNapCat 查询：ok={ok}\nWebUI 配置：configured={configured}\nQQ 登录状态：isLogin={isLogin}',
            'bili.title': 'B站',
            'bili.badge.loggedIn': 'B站 已登录',
            'bili.badge.notLoggedIn': 'B站 未登录',
            'bili.checking': '查询中',
            'bili.waiting': '用 B站 App 扫码登录',
            'bili.scanned': '已扫描，在手机上确认',
            'bili.expired': '二维码过期了，正在换一张',
            'bili.qrAria': 'B站登录二维码',
            'bili.unknown': '登录状态未知',
            'bili.toolConflict': 'B站工具冲突',
            'bili.toolConflictHint': 'B站工具冲突，请停用其他B站插件吧',
            'bili.cookie.open': 'Cookie 导入',
            'bili.cookie.placeholder': '粘贴 B站浏览器 Cookie（含 SESSDATA=...; bili_jct=...; DedeUserID=...）',
            'bili.cookie.save': '保存',
            'bili.cookie.saving': '保存中',
            'bili.cookie.back': '返回',
            'bili.refresh': '刷新二维码',
            'bili.logout': '退出登录',
            'bili.logoutConfirm': '确认退出登录',
            'bili.loggingOut': '退出中',
            'tieba.badge.loggedIn': '贴吧 已登录',
            'tieba.badge.notLoggedIn': '贴吧 未登录',
            'tieba.checking': '查询中',
            'tieba.cookie.placeholder': '粘贴贴吧浏览器 Cookie（含 BDUSS=...; STOKEN=...）',
            'tieba.cookie.save': '保存',
            'tieba.cookie.saving': '保存中',
            'tieba.logout': '退出登录',
            'tieba.logoutConfirm': '确认退出登录',
            'tieba.loggingOut': '退出中',
            'group.session.desc': '新会话与工作区',
            'group.behavior.desc': '回复、限流与消息处理',
            'group.media.desc': '语音、图片与媒体限额',
            'group.diagnostics.desc': '界面入口与调试开关',
        };
        var LOCALE_EN = {
            'section.title': 'LingYu Bot',
            'settings.title': 'LingYu Bot',
            'settings.loading': 'Loading settings',
            'session.none': 'No session yet',
            'session.copyAction': 'Copy',
            'session.copied': 'Session id copied',
            'session.copyFailed': 'Copy failed',
            'settings.reload': 'Reload settings',
            'settings.reloadPlugin': 'Reload plugin',
            'settings.reset': 'Reset to defaults',
            'settings.restartEngine': 'Restart engine',
            'settings.restartConfirm': 'Confirm restart',
            'settings.groupsLabel': 'Setting groups',
            'settings.busy': '{count} conversation(s) are running; saving applies immediately without interrupting the current conversation (you can continue)',
            'restart.sent': 'Engine is restarting',
            'reload.sent': 'Reloading plugin',
            'restart.warn': 'Auto-restart is not supported here; start DSH manually after confirming',
            'update.checking': 'Checking for updates',
            'update.latest': 'Up to date: v{version}',
            'update.noCompatible': 'No compatible version for this environment',
            'update.availableTitle': 'Update available',
            'update.currentInline': 'Current v{version} → ',
            'update.latestInline': 'Latest v{version}',
            'update.availableTag': 'Update available',
            'notice.title': 'Release notes',
            'notice.empty': 'No announcements',
            'notice.failed': 'Failed to load release notes',
            'notice.retry': 'Retry',
            'notice.close': 'Close',
            'notice.githubFeedback': 'GitHub issues',
            'notice.qqGroup': 'Feedback group: {group}',
            'update.failed': 'Update check failed',
            'update.updateFailed': 'Update failed',
            'update.recheck': 'Check again',
            'update.retry': 'Retry',
            'update.action': 'Update',
            'update.close': 'Close',
            'update.done': 'Update complete',
            'update.doneRestart': 'Update complete; click the title to reload',
            'update.restartPending': 'Click title to reload',
            'update.step.checking': 'Checking update',
            'update.step.removing': 'Removing old version',
            'update.step.installing': 'Installing new version',
            'update.step.restoring': 'Update failed; restoring old version',
            'update.unavailable': 'Update service unavailable',
            'save.submit': 'Save settings',
            'save.done': 'Settings saved',
            'save.accessibilityUnconfirmed': 'Accessibility system state unconfirmed',
            'save.badNumber': 'Invalid number field(s): {keys}',
            'save.dirtyBadge': '{count} unsaved',
            'effect.entryInactive': 'The dsh-lingyu-bot entry is inactive; saving may not take effect. Check the plugin load state.',
            'secret.set': 'Configured (redacted)',
            'secret.unset': 'Not configured',
            'secret.clear': 'Clear',
            'field.accessToken.placeholder': 'Enter the OneBot AccessToken',
            'conflict.title': '( Revision mismatch ) Settings may have been changed elsewhere, please try again later',
            'conflict.kept': '( Revision mismatch ) Settings may have been changed elsewhere; {count} non-conflicting edit(s) kept, please try again later',
            'status.error': 'Error',
            'common.retry': 'Retry',
            'confirm.resetDefaults': 'Reset to defaults and save them? QQ id, admins/allowlists, wake names, memory/prompt files, workspace paths, connection settings and resource folders are kept.',
            'confirm.resetCount': '{count} item(s) will change',
            'confirm.cancel': 'Cancel',
            'confirm.ok': 'OK',
            'field.numberInvalid': 'Must be a finite number {range}',
            'field.remoteOverwritten': 'Possibly changed elsewhere; current edit was not saved',
            'field.newSessionEffect': 'New sessions',
            'field.androidAccessibilityEnabled.state.on': 'System status: enabled',
            'field.androidAccessibilityEnabled.state.off': 'System status: disabled',
            'field.androidAccessibilityEnabled.state.unknown': 'System status: No root permission',
            'field.androidAccessibilityService.none': 'Not detected',
            'field.androidAccessibilityService.source.enabled': 'Source: enabled list',
            'field.androidAccessibilityService.source.pmdump': 'Source: pm dump',
            'field.androidAccessibilityService.source.config': 'Source: manual config',
            'field.bubblesEnabled.sample': '3-message example: gaps about {gaps} (live)',
            'field.stringArray.placeholder.default': 'Split by comma, enumeration comma, semicolon, or newline',
            'tools.restricted': 'Restricted users',
            'tools.restrictedHint': 'Controls which tools restricted users may call; admins are not limited by these switches.',
            'tools.globalHint': 'Global tool switches; turning one off hides the tool from the model and disables it.',
            'tools.global': 'Tool switches',
            'workspace.fetchFailed': 'Failed to fetch the workspace list; type the path directly.',
            'workspace.pick': 'Pick a workspace',
            'workspace.emptyAvailable': 'No workspaces yet; type the path directly.',
            'workspace.emptyUnavailable': 'Workspace list unavailable (no workspace registry on this host); type the path directly.',
            'notice.textAria': '{label} text',
            'notices.title': 'Notification prompts',
            'notices.summary': '{count} items',
            'remote.unavailable': 'Settings service unavailable (lingyuSettings not mounted); check the settings-remote row.',
            'login.on': 'QQ logged in',
            'login.off': 'QQ not logged in',
            'login.unconfigured': 'QQ not configured',
            'login.checking': 'QQ checking',
            'login.open': 'Open',
            'login.refreshQr': 'Refresh QR code',
            'login.scanHint': 'Scan the QR code above with QQ or TIM',
            'login.qrMissing': 'Waiting for the QR code',
            'login.scanned': 'QR scanned; confirm on your phone',
            'login.initializing': 'QQ logged in; starting NapCat',
            'login.reconnecting': 'Reconnecting to QQ login service',
            'login.qrAria': 'QQ login QR code',
            'login.onebotOn': 'OneBot connected',
            'login.onebotOff': 'OneBot disconnected',
            'login.onebotChecking': 'OneBot checking',
            'login.refresh': 'Refresh',
            'login.refreshInfo': 'OneBot run: entryActive={entryActive}\nOneBot connected: connected={connected}\nNapCat query: ok={ok}\nWebUI configured: configured={configured}\nQQ login: isLogin={isLogin}',
            'bili.title': 'Bilibili',
            'bili.badge.loggedIn': 'Bilibili logged in',
            'bili.badge.notLoggedIn': 'Bilibili not logged in',
            'bili.checking': 'Checking',
            'bili.waiting': 'Scan the QR code with the Bilibili app',
            'bili.scanned': 'Scanned; confirm on your phone',
            'bili.expired': 'QR expired; fetching a new one',
            'bili.qrAria': 'Bilibili login QR code',
            'bili.unknown': 'Login state unknown',
            'bili.toolConflict': 'Bilibili tool conflict',
            'bili.toolConflictHint': 'Bilibili tool conflict: please disable the other Bilibili plugin',
            'bili.cookie.open': 'Cookie import',
            'bili.cookie.placeholder': 'Paste the Bilibili browser cookie (with SESSDATA=...; bili_jct=...; DedeUserID=...)',
            'bili.cookie.save': 'Save',
            'bili.cookie.saving': 'Saving',
            'bili.cookie.back': 'Back',
            'bili.refresh': 'Refresh QR code',
            'bili.logout': 'Log out',
            'bili.logoutConfirm': 'Confirm logout',
            'bili.loggingOut': 'Logging out',
            'tieba.badge.loggedIn': 'Tieba logged in',
            'tieba.badge.notLoggedIn': 'Tieba not logged in',
            'tieba.checking': 'Checking',
            'tieba.cookie.placeholder': 'Paste the Tieba browser cookie (with BDUSS=...; STOKEN=...)',
            'tieba.cookie.save': 'Save',
            'tieba.cookie.saving': 'Saving',
            'tieba.logout': 'Log out',
            'tieba.logoutConfirm': 'Confirm logout',
            'tieba.loggingOut': 'Logging out',
            'group.session.desc': 'New sessions and workspaces',
            'group.behavior.desc': 'Replies, rate limits, and message handling',
            'group.media.desc': 'Voice, images, and media limits',
            'group.diagnostics.desc': 'Entry placement and debug switches',
        };
        function h(tag, props, ...children) {
            return React.createElement(tag, props ?? null, ...children);
        }
        function spinNode() {
            return h('span', { className: 'lyb-spin' });
        }
        function format(template, params) {
            return String(template).replace(/\{(\w+)\}/g, (_m, key) => (params[key] === undefined ? '{' + key + '}' : String(params[key])));
        }
        function describeError(cause) {
            if (cause == null)
                return 'unknown error';
            return typeof cause.message === 'string' && cause.message !== '' ? cause.message : String(cause);
        }
        function unwrap(result) {
            if (result != null && result.ok === true)
                return result.value;
            var detail = result != null && result.error != null ? result.error.message : 'unknown remote error';
            var error = new Error(detail);
            if (result != null && result.error != null && result.error.code != null)
                error.code = result.error.code;
            throw error;
        }
        function isConflictError(cause) {
            if (cause == null)
                return false;
            return cause.code === 'lingyu-settings/conflict' || /lingyu-settings\/conflict/.test(String(cause.message || ''));
        }
        function hasLocalStorage() {
            try {
                return typeof window !== 'undefined' && window != null && window.localStorage != null;
            }
            catch {
                return false;
            }
        }
        function storageGet(key) {
            try {
                if (hasLocalStorage()) {
                    var value = window.localStorage.getItem(key);
                    return typeof value === 'string' ? value : '';
                }
            }
            catch { }
            return '';
        }
        function storageSet(key, value) {
            try {
                if (hasLocalStorage())
                    window.localStorage.setItem(key, value);
            }
            catch { }
        }
        function storageRemove(key) {
            try {
                if (hasLocalStorage())
                    window.localStorage.removeItem(key);
            }
            catch { }
        }
        var UPDATE_DISMISSED_KEY = 'dsh-lingyu-bot:update-dismissed';
        function readDismissedUpdate() { return storageGet(UPDATE_DISMISSED_KEY); }
        function rememberDismissedUpdate(version) { if (version !== '')
            storageSet(UPDATE_DISMISSED_KEY, version); }
        var ANNOUNCEMENT_SEEN_KEY = 'dsh-lingyu-bot:announcement-seen';
        function hasAnnouncementStorage() {
            if (!hasLocalStorage())
                return false;
            var key = 'dsh-lingyu-bot:storage-probe';
            try {
                var previous = window.localStorage.getItem(key);
                window.localStorage.setItem(key, '1');
                var ok = window.localStorage.getItem(key) === '1';
                if (previous == null)
                    window.localStorage.removeItem(key);
                else
                    window.localStorage.setItem(key, previous);
                return ok;
            }
            catch {
                return false;
            }
        }
        function readSeenAnnouncement() { return storageGet(ANNOUNCEMENT_SEEN_KEY); }
        function rememberSeenAnnouncement(version) { if (version !== '')
            storageSet(ANNOUNCEMENT_SEEN_KEY, version); }
        var ANNOUNCEMENT_CACHE_KEY = 'dsh-lingyu-bot:notice-cache';
        var NOTICE_CACHE_TTL_MS = 5 * 60 * 1000;
        var AUTO_NOTICE_RETRY_MS = 5000;
        function readNoticeCache() {
            var raw = storageGet(ANNOUNCEMENT_CACHE_KEY);
            if (raw === '')
                return { items: [], fetchedAt: 0 };
            try {
                var data = JSON.parse(raw);
                if (data != null && typeof data === 'object' && Array.isArray(data.announcements)) {
                    var fetchedAt = typeof data.fetchedAt === 'number' && Number.isFinite(data.fetchedAt) && data.fetchedAt > 0 ? data.fetchedAt : 0;
                    return { items: data.announcements, fetchedAt: fetchedAt };
                }
            }
            catch { }
            return { items: [], fetchedAt: 0 };
        }
        function writeNoticeCache(items, fetchedAt) { storageSet(ANNOUNCEMENT_CACHE_KEY, JSON.stringify({ announcements: items, fetchedAt: fetchedAt })); }
        var UPDATE_CACHE_KEY = 'dsh-lingyu-bot:update-cache';
        function readUpdateCache(installed) {
            if (installed === '')
                return null;
            var raw = storageGet(UPDATE_CACHE_KEY);
            if (raw === '')
                return null;
            try {
                var data = JSON.parse(raw);
                if (data != null && typeof data === 'object' && data.installed === installed && typeof data.latest === 'string' && data.latest !== '' && data.latest !== installed)
                    return data;
            }
            catch { }
            return null;
        }
        function rememberUpdateCache(installed, latest, registry) {
            if (latest === '')
                storageRemove(UPDATE_CACHE_KEY);
            else
                storageSet(UPDATE_CACHE_KEY, JSON.stringify({ installed: installed, latest: latest, registry: registry }));
        }
        function renderModal(options) {
            var onMaskClick = function (event) {
                if (options.closeDisabled === true || typeof options.onClose !== 'function')
                    return;
                if (event != null && event.target === event.currentTarget)
                    options.onClose();
            };
            var actions = options.actions ?? [];
            return h('div', { className: 'lyb-modal-mask', role: 'dialog', 'aria-modal': 'true', onClick: onMaskClick }, h('div', { className: 'lyb-modal' + (options.modalClass != null ? ' ' + options.modalClass : '') }, ...(options.children ?? []), actions.length > 0 ? h('div', { className: 'lyb-actions lyb-modal-actions' + (options.danger === true ? ' lyb-actions--danger' : '') }, actions) : null));
        }
        /* ── 纯函数（draft ↔ config / 元数据） ── */
        function objectAt(source, key) {
            var value = source != null ? source[key] : undefined;
            return value != null && typeof value === 'object' ? value : {};
        }
        function segmentsIntervalField(meta) {
            var range = meta.numberRange != null && meta.numberRange['segments.intervalMs'] != null ? meta.numberRange['segments.intervalMs'] : [0, 3000];
            return { key: 'segments.intervalMs', type: 'number', label: '', range: range };
        }
        function segmentDefaultInterval(segDefaults) {
            return typeof segDefaults.intervalMs === 'number' ? segDefaults.intervalMs : 0;
        }
        function allFields(meta) {
            var out = [];
            for (var group of meta.groups)
                for (var field of group.fields)
                    out.push(field);
            return out;
        }
        function renderedFields(meta) {
            return allFields(meta).filter(function (field) { return field.standalone !== true; });
        }
        function fieldMap(meta) {
            var map = {};
            for (var field of allFields(meta))
                map[field.key] = field;
            return map;
        }
        function snapshotValueToDraft(field, value) {
            if (field.type === 'stringArray')
                return Array.isArray(value) ? value.join(field.split === 'line' ? '\n' : ', ') : '';
            if (field.type === 'number')
                return value === undefined || value === null ? '' : String(value);
            if (field.type === 'boolean')
                return value === true;
            return value === undefined || value === null ? '' : String(value);
        }
        function coerceValue(field, raw) {
            if (field.type === 'number') {
                if (typeof raw === 'number')
                    return Number.isFinite(raw) ? raw : NaN;
                var numberText = String(raw == null ? '' : raw).trim();
                if (numberText === '')
                    return NaN;
                var n = Number(numberText);
                return Number.isFinite(n) ? n : NaN;
            }
            if (field.type === 'boolean')
                return raw === true;
            if (field.type === 'stringArray') {
                if (field.split === 'line')
                    return String(raw == null ? '' : raw).split(/[\r\n]+/).map(function (item) { return item.trim(); }).filter(function (item) { return item !== ''; });
                return String(raw == null ? '' : raw).split(/[,\uFF0C;\uFF1B\u3001\uFF64\r\n]+/).map(function (item) { return item.trim(); }).filter(function (item) { return item !== ''; });
            }
            return String(raw == null ? '' : raw);
        }
        function valueEquals(a, b) {
            return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
        }
        function noticeToDraft(value, def) {
            if (value === false || value === '')
                return { on: false, text: def };
            if (typeof value === 'string')
                return { on: true, text: value };
            return { on: true, text: def };
        }
        function draftToNotice(state, def) {
            if (state == null || state.on !== true)
                return false;
            var text = typeof state.text === 'string' ? state.text : def;
            return text === def ? true : text;
        }
        function normalizeNotice(value, def) {
            return draftToNotice(noticeToDraft(value, def), def);
        }
        function noticeValueOf(config, defaults, notice) {
            var raw = objectAt(config, 'notices')[notice.key];
            if (raw === undefined || raw === null)
                raw = objectAt(defaults, 'notices')[notice.key];
            return normalizeNotice(raw === undefined ? true : raw, notice.def);
        }
        function draftFromSnapshot(snapshot) {
            var config = snapshot?.config ?? {};
            var meta = snapshot.meta;
            var draft = {};
            for (var field of renderedFields(meta))
                draft[field.key] = snapshotValueToDraft(field, config[field.key]);
            for (var nk of meta.notices)
                draft['notices.' + nk.key] = noticeToDraft(noticeValueOf(config, meta.defaults, nk), nk.def);
            var segCfg = objectAt(config, 'segments');
            var segDefaults = objectAt(meta.defaults, 'segments');
            draft['segments.enabled'] = segCfg.enabled === undefined ? segDefaults.enabled === true : segCfg.enabled === true;
            var segIntervalRaw = segCfg.intervalMs === undefined || segCfg.intervalMs === null ? segDefaults.intervalMs : segCfg.intervalMs;
            draft['segments.intervalMs'] = segIntervalRaw === undefined || segIntervalRaw === null ? '' : String(segIntervalRaw);
            return draft;
        }
        function draftFromDefaults(meta) {
            return draftFromSnapshot({ config: meta.defaults ?? {}, meta: meta });
        }
        function isFieldVisible(field, draft, byKey, depth) {
            if (field == null)
                return true;
            var level = depth == null ? 0 : depth;
            if (level > 8)
                return true;
            if (field.showIf == null)
                return true;
            var want = field.showIf.value;
            if (Array.isArray(want) ? want.indexOf(draft[field.showIf.key]) < 0 : draft[field.showIf.key] !== want)
                return false;
            return isFieldVisible(byKey[field.showIf.key], draft, byKey, level + 1);
        }
        function numberRangeInvalid(field, raw) {
            if (field == null || field.type !== 'number')
                return null;
            var range = field.range != null ? field.range : [0, null];
            var n = coerceValue(field, raw);
            if (Number.isFinite(n) && n >= range[0] && (range[1] === null || range[1] === undefined || n <= range[1]))
                return null;
            var text = range[1] === null || range[1] === undefined ? '≥' + range[0] : range[0] + '–' + range[1];
            return format(LOCALE_ZH['field.numberInvalid'], { range: text });
        }
        function fieldTextInvalid(field, raw) {
            if (field == null)
                return null;
            if (field.key === 'androidAccessibilityService') {
                var service = typeof raw === 'string' ? raw.trim() : '';
                return service !== '' && !/^[A-Za-z0-9._]+\/[A-Za-z0-9._$]+$/.test(service) ? '须为 包名/类名（如 com.example/.MyService）或留空' : null;
            }
            if (field.key === 'sensitivePatterns') {
                var patterns = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[\r\n]+/).map(function (item) { return item.trim(); }).filter(function (item) { return item !== ''; }) : [];
                for (var item of patterns) {
                    if (typeof item !== 'string')
                        continue;
                    try {
                        new RegExp(item, 'i');
                    }
                    catch {
                        return '有非法正则：' + item;
                    }
                }
                return null;
            }
            if (field.key !== 'url' && field.key !== 'reverseUrl')
                return null;
            var text = typeof raw === 'string' ? raw.trim() : '';
            var reverse = field.key === 'reverseUrl';
            if (text === '')
                return reverse ? '须为 ws://host:port 地址（如 ws://127.0.0.1:8643）' : '须为 ws:// 或 wss:// 地址（如 ws://127.0.0.1:3001）';
            var parsed;
            try {
                parsed = new URL(text);
            }
            catch {
                return reverse ? '须为 ws://host:port 地址（IPv6 请用方括号，如 ws://[::1]:8643）' : '须为 ws:// 或 wss:// 地址（如 ws://127.0.0.1:3001）';
            }
            if (reverse ? parsed.protocol !== 'ws:' : (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:'))
                return reverse ? '只支持 ws:// 协议' : '只支持 ws:// 或 wss:// 协议';
            if (parsed.hostname === '')
                return '缺少主机地址';
            if (parsed.username !== '' || parsed.password !== '')
                return '不支持用户名/密码';
            if (reverse && parsed.port === '')
                return '必须带端口';
            return null;
        }
        function invalidFieldMap(draft, meta) {
            var out = {};
            var byKey = fieldMap(meta);
            for (var field of allFields(meta)) {
                if (!isFieldVisible(field, draft, byKey))
                    continue;
                var message = field.type === 'number' ? numberRangeInvalid(field, draft[field.key]) : fieldTextInvalid(field, draft[field.key]);
                if (message !== null)
                    out[field.key] = message;
            }
            if (bubbleGapRangeInvalid(draft, byKey))
                out.bubbleGapMinMs = '不能大于最长等待';
            return out;
        }
        function bubbleGapRangeInvalid(draft, byKey) {
            if (draft == null)
                return false;
            var minField = byKey.bubbleGapMinMs;
            var maxField = byKey.bubbleGapMaxMs;
            if (minField == null || maxField == null || !isFieldVisible(minField, draft, byKey))
                return false;
            var minValue = coerceValue(minField, draft.bubbleGapMinMs);
            var maxValue = coerceValue(maxField, draft.bubbleGapMaxMs);
            return Number.isFinite(minValue) && Number.isFinite(maxValue) && minValue > maxValue;
        }
        function deriveEffectKeys(draft, config, meta) {
            var keys = [];
            if (draft == null)
                return keys;
            for (var field of renderedFields(meta)) {
                if (field.readOnly === true)
                    continue;
                if (field.appliesOn !== 'newSession')
                    continue;
                var draftValue = coerceValue(field, draft[field.key]);
                if (typeof draftValue === 'number' && Number.isNaN(draftValue))
                    continue;
                if (valueEquals(draftValue, config[field.key]) === false)
                    keys.push(field.key);
            }
            return keys;
        }
        function applyAccessibilityServiceAutoFill(draft, state) {
            var component = state != null && typeof state.component === 'string' ? state.component : '';
            if (component === '' || draft == null)
                return draft;
            var current = draft.androidAccessibilityService == null ? '' : String(draft.androidAccessibilityService);
            if (current !== '')
                return draft;
            var next = Object.assign({}, draft);
            next.androidAccessibilityService = component;
            return next;
        }
        function accessibilitySoftDefaultsOf(state) {
            var component = state != null && typeof state.component === 'string' ? state.component : '';
            return component === '' ? undefined : { androidAccessibilityService: component };
        }
        function computePatch(draft, config, meta, opts) {
            var options = opts ?? {};
            var cfg = config ?? {};
            var patch = {};
            var invalidKeys = [];
            var byKey = fieldMap(meta);
            for (var field of renderedFields(meta)) {
                if (field.readOnly === true)
                    continue;
                if (!isFieldVisible(field, draft, byKey))
                    continue;
                var next = coerceValue(field, draft[field.key]);
                if (field.type === 'number' && Number.isNaN(next)) {
                    invalidKeys.push(field.key);
                    continue;
                }
                if (options.softDefaults != null && options.softDefaults[field.key] !== undefined && valueEquals(next, options.softDefaults[field.key]))
                    continue;
                if (!valueEquals(next, cfg[field.key]))
                    patch[field.key] = next;
            }
            if (bubbleGapRangeInvalid(draft, byKey))
                invalidKeys.push('bubbleGapMinMs');
            var noticesCfg = objectAt(cfg, 'notices');
            var noticesPatch = {};
            var noticesDirty = false;
            for (var nk of meta.notices) {
                var nState = draft['notices.' + nk.key];
                if (nState == null)
                    continue;
                var nNext = normalizeNotice(draftToNotice(nState, nk.def), nk.def);
                var nCur = noticeValueOf(cfg, meta.defaults, nk);
                if (!valueEquals(nNext, nCur)) {
                    noticesPatch[nk.key] = nNext;
                    noticesDirty = true;
                }
            }
            if (noticesDirty)
                patch.notices = Object.assign({}, noticesCfg, noticesPatch);
            var segmentsCfg = objectAt(cfg, 'segments');
            var segDefaults = objectAt(meta.defaults, 'segments');
            var segEnabled = draft['segments.enabled'] === true;
            var segField = segmentsIntervalField(meta);
            var segCurEnabled = segmentsCfg.enabled === undefined ? segDefaults.enabled === true : segmentsCfg.enabled === true;
            var segDefaultInterval = segmentDefaultInterval(segDefaults);
            var segCurInterval = typeof segmentsCfg.intervalMs === 'number' ? segmentsCfg.intervalMs : segDefaultInterval;
            if (!segEnabled) {
                if (segEnabled !== segCurEnabled)
                    patch.segments = { enabled: false, intervalMs: segCurInterval };
            }
            else {
                var segInterval = coerceValue(segField, draft['segments.intervalMs']);
                if (typeof segInterval !== 'number' || !Number.isFinite(segInterval) || segInterval < segField.range[0] || (segField.range[1] !== null && segField.range[1] !== undefined && segInterval > segField.range[1])) {
                    invalidKeys.push('segments.intervalMs');
                }
                else if (segEnabled !== segCurEnabled || segInterval !== segCurInterval) {
                    patch.segments = { enabled: true, intervalMs: segInterval };
                }
            }
            return { patch: patch, invalidKeys: invalidKeys };
        }
        function mergeOnConflict(draft, oldCfg, nextCfg, meta) {
            var sourceDraft = draft == null ? {} : draft;
            var oldConfig = oldCfg == null ? {} : oldCfg;
            var nextConfig = nextCfg == null ? {} : nextCfg;
            var merged = {};
            var conflictKeys = [];
            var dirtyCount = 0;
            for (var field of renderedFields(meta)) {
                if (field.readOnly === true) {
                    merged[field.key] = snapshotValueToDraft(field, nextConfig[field.key]);
                    continue;
                }
                var remoteChanged = !valueEquals(oldConfig[field.key], nextConfig[field.key]);
                var dirty = Object.prototype.hasOwnProperty.call(sourceDraft, field.key) && !valueEquals(coerceValue(field, sourceDraft[field.key]), oldConfig[field.key]);
                if (dirty)
                    dirtyCount += 1;
                if (remoteChanged) {
                    merged[field.key] = snapshotValueToDraft(field, nextConfig[field.key]);
                    if (dirty)
                        conflictKeys.push(field.key);
                }
                else {
                    merged[field.key] = Object.prototype.hasOwnProperty.call(sourceDraft, field.key) ? sourceDraft[field.key] : snapshotValueToDraft(field, nextConfig[field.key]);
                }
            }
            for (var nk of meta.notices) {
                var stateKey = 'notices.' + nk.key;
                var oldNotice = noticeValueOf(oldConfig, meta.defaults, nk);
                var nextNotice = noticeValueOf(nextConfig, meta.defaults, nk);
                var hasNotice = Object.prototype.hasOwnProperty.call(sourceDraft, stateKey);
                var localNotice = hasNotice ? normalizeNotice(draftToNotice(sourceDraft[stateKey], nk.def), nk.def) : oldNotice;
                var noticeDirty = hasNotice && !valueEquals(localNotice, oldNotice);
                if (noticeDirty)
                    dirtyCount += 1;
                if (!valueEquals(oldNotice, nextNotice)) {
                    merged[stateKey] = noticeToDraft(nextNotice, nk.def);
                    if (noticeDirty)
                        conflictKeys.push(stateKey);
                }
                else {
                    merged[stateKey] = hasNotice ? sourceDraft[stateKey] : noticeToDraft(nextNotice, nk.def);
                }
            }
            var oldSeg = objectAt(oldConfig, 'segments');
            var nextSeg = objectAt(nextConfig, 'segments');
            var segDefaults = objectAt(meta.defaults, 'segments');
            var segField = segmentsIntervalField(meta);
            var oldEnabled = oldSeg.enabled === undefined ? segDefaults.enabled === true : oldSeg.enabled === true;
            var nextEnabled = nextSeg.enabled === undefined ? segDefaults.enabled === true : nextSeg.enabled === true;
            var hasEnabled = Object.prototype.hasOwnProperty.call(sourceDraft, 'segments.enabled');
            var enabledDirty = hasEnabled && (sourceDraft['segments.enabled'] === true) !== oldEnabled;
            if (enabledDirty)
                dirtyCount += 1;
            if (oldEnabled !== nextEnabled) {
                merged['segments.enabled'] = nextEnabled;
                if (enabledDirty)
                    conflictKeys.push('segments.enabled');
            }
            else {
                merged['segments.enabled'] = hasEnabled ? sourceDraft['segments.enabled'] : nextEnabled;
            }
            var segDefaultInterval = segmentDefaultInterval(segDefaults);
            var oldInterval = typeof oldSeg.intervalMs === 'number' ? oldSeg.intervalMs : segDefaultInterval;
            var nextInterval = typeof nextSeg.intervalMs === 'number' ? nextSeg.intervalMs : segDefaultInterval;
            var hasInterval = Object.prototype.hasOwnProperty.call(sourceDraft, 'segments.intervalMs');
            var localInterval = hasInterval ? coerceValue(segField, sourceDraft['segments.intervalMs']) : oldInterval;
            var intervalDirty = hasInterval && !valueEquals(localInterval, oldInterval);
            if (intervalDirty)
                dirtyCount += 1;
            if (!valueEquals(oldInterval, nextInterval)) {
                merged['segments.intervalMs'] = String(nextInterval);
                if (intervalDirty)
                    conflictKeys.push('segments.intervalMs');
            }
            else {
                merged['segments.intervalMs'] = hasInterval ? sourceDraft['segments.intervalMs'] : String(nextInterval);
            }
            for (var key of Object.keys(sourceDraft)) {
                if (key.indexOf('notices.') !== 0 && key.indexOf('segments.') !== 0)
                    continue;
                if (!Object.prototype.hasOwnProperty.call(merged, key))
                    merged[key] = sourceDraft[key];
            }
            return { draft: merged, conflictKeys: conflictKeys, keptCount: dirtyCount - conflictKeys.length };
        }
        var UI = { Switch: hostPrimitives.Switch, Tag: hostPrimitives.Tag, Button: hostPrimitives.Button, Toast: hostPrimitives.Toast };
        var CSS = [
            '.lyb-panel{--lyb-fg:var(--dsw-alias-label-primary,#17181a);--lyb-fg-secondary:var(--dsw-alias-label-secondary,#4b4f58);--lyb-fg-tertiary:var(--dsw-alias-label-tertiary,#7f8287);--lyb-hairline:var(--dsw-alias-border-l2,rgba(0,0,0,.1));--lyb-input-border:var(--dsw-alias-border-l4,rgba(0,0,0,.16));--lyb-input-bg:var(--dsw-alias-bg-layer-1,#fff);--lyb-well-bg:var(--dsw-alias-bg-module-platform,#f5f6f7);--lyb-focus:var(--dsw-alias-state-business-primary,#4176e6);--lyb-error:var(--dsw-alias-state-error-primary,#ec1313);--lyb-warn:var(--dsw-alias-state-warn-label,#dd8629);--lyb-radius-md:var(--dsw-radius-md,12px);--lyb-radius-sm:var(--dsw-radius-sm,8px);box-sizing:border-box;width:100%;max-width:960px;margin-inline:auto;height:100%;min-height:0;display:flex;flex-direction:column;color:var(--lyb-fg);font-size:13px;line-height:1.5;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}',
            '.lyb-panel input,.lyb-panel textarea,.lyb-panel select,.lyb-panel [contenteditable="true"]{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}',
            'body[data-ds-dark-theme] .lyb-panel{background:#000}',
            '.lyb-head{position:relative;flex:none;display:flex;flex-direction:column;gap:12px;padding:16px 24px 0}',
            '.lyb-head-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}',
            '.lyb-title-row{display:flex;align-items:center;gap:8px;min-width:0}',
            '.lyb-title-icon{display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .1s ease;-webkit-tap-highlight-color:transparent}',
            '.lyb-title{margin:0;font-size:20px;font-weight:500;line-height:28px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.lyb-title--click{cursor:pointer;transition:transform .1s ease;-webkit-tap-highlight-color:transparent}',
            '.lyb-title--click:active{transform:scale(.9)}',
            '.lyb-status-warn{color:var(--lyb-warn);font-size:12px;line-height:18px;white-space:nowrap}',
            '.lyb-runtime-warn{margin:0;color:var(--lyb-warn);font-size:12px;line-height:18px;white-space:normal}',
            '.lyb-body>.lyb-runtime-warn{margin:-6px 0 -12px}',
            '.lyb-badges{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-left:auto}',
            '.lyb-tabs-row{display:flex;min-width:0}',
            '.lyb-tabs{position:relative;display:flex;flex:1 1 auto;gap:2px;min-width:0;max-width:100%;padding:3px;border:.5px solid var(--lyb-hairline);border-radius:999px;corner-shape:round;background:color-mix(in srgb,var(--lyb-input-bg) 68%,transparent);box-shadow:0 1px 2px rgba(0,0,0,.08);box-sizing:border-box}',
            '.lyb-tabs-indicator{position:absolute;top:4px;bottom:4px;left:0;border-radius:999px;corner-shape:round;background:var(--lyb-input-bg);box-shadow:0 1px 3px rgba(0,0,0,.16),0 0 0 .5px rgba(0,0,0,.12);opacity:0;pointer-events:none;transition:transform .22s cubic-bezier(.2,.8,.2,1),width .22s cubic-bezier(.2,.8,.2,1);z-index:0}',
            '.lyb-tab{position:relative;z-index:1;flex:1 1 0;min-width:0;box-sizing:border-box;height:28px;padding:0 10px;border:0;border-radius:999px;corner-shape:round;background:transparent;color:var(--lyb-fg-secondary);font:inherit;font-size:13px;font-weight:400;line-height:20px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:color .16s ease}',
            '.lyb-tab:hover,.lyb-ws-toggle:hover{color:var(--lyb-fg)}',
            '.lyb-tab[aria-selected=true],.lyb-s1-tab[aria-selected=true]{color:var(--lyb-fg);font-weight:600}',
            '.lyb-tab:focus-visible{outline:none;box-shadow:0 0 0 2px color-mix(in srgb,var(--lyb-focus) 35%,transparent)}',
            '.lyb-body{position:relative;flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:16px;padding:20px 24px 32px;-webkit-overflow-scrolling:touch}',
            '.lyb-panel--embedded{width:auto;max-width:none;margin-inline:-24px}',
            '.lyb-error{margin:0;color:var(--lyb-error);font-size:12px;line-height:18px;white-space:pre-wrap}',
            '.lyb-group{display:flex;flex-direction:column}',
            '.lyb-group-head{display:flex;align-items:baseline;gap:8px;padding-bottom:4px;flex-wrap:wrap}',
            '.lyb-group-title{margin:0;font-size:14px;font-weight:600;line-height:20px;color:var(--lyb-fg)}',
            '.lyb-group-desc{margin:0;color:var(--lyb-fg-secondary);font-size:12px;line-height:18px}',
            '.lyb-subgroup-title{margin:0;padding:14px 0;font-size:13px;font-weight:600;line-height:20px;color:var(--lyb-fg);border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-subgroup-row{display:flex;align-items:center;gap:8px;margin:0;padding:14px 0;font-size:13px;font-weight:600;line-height:20px;color:var(--lyb-fg);border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-subgroup-row>.lyb-subgroup-title{margin:0;padding:0;border:0;flex:1;min-width:0}',
            '.lyb-session-main{display:flex;align-items:center;gap:8px;min-width:0;flex:1}',
            '.lyb-session-pill{flex:0 1 auto;min-width:0;height:22px;box-sizing:border-box}',
            '.lyb-session-none{flex:none;color:var(--lyb-fg-secondary);font-size:12px;line-height:1.5}',
            '.lyb-copy-btn{flex:none;height:22px;padding:0 8px;border:.5px solid var(--lyb-input-border);border-radius:999px;corner-shape:round;background:var(--lyb-input-bg);color:var(--lyb-fg-secondary);font:inherit;font-size:11px;line-height:20px;cursor:pointer;transition:transform .1s ease;-webkit-tap-highlight-color:transparent}',
            '.lyb-group--headerless>:first-child{border-top:none;padding-top:0;margin-top:0}',
            '.lyb-toolperm-head{padding:0 0 12px}',
            '.lyb-toolperm-head>.lyb-s1,.lyb-field-head--mode>.lyb-s1{margin-left:auto}',
            '.lyb-group--headerless>.lyb-sec:first-child>.lyb-toolperm-head{padding-top:0;border-top:none}',
            '.lyb-sec{border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-group--headerless>.lyb-sec:first-child>.lyb-sec-head{min-height:0;padding-top:0}',
            '.lyb-sec-head{display:flex;align-items:center;gap:8px;width:100%;min-height:48px;padding:12px 0;border:0;background:none;color:inherit;text-align:left;cursor:pointer;font:inherit;-webkit-tap-highlight-color:transparent}',
            '.lyb-sec-head-row{display:flex;align-items:center;gap:8px;width:100%}',
            '.lyb-sec-head-row>.lyb-sec-head{flex:1;min-width:0;width:auto}',
            '.lyb-sec-title{flex:none;font-size:13.5px;font-weight:600;line-height:20px;color:var(--lyb-fg)}',
            '.lyb-sec-sum{flex:1;min-width:0;color:var(--lyb-fg-tertiary);font-size:11px;line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.lyb-chev{flex:none;width:15px;height:15px;color:var(--lyb-fg-tertiary);transition:transform .18s ease}',
            '.lyb-sec.open>.lyb-sec-head .lyb-chev{transform:rotate(90deg)}',
            '.lyb-sec-body{display:none;padding-bottom:4px}',
            '.lyb-sec.open>.lyb-sec-body{display:block}',
            '.lyb-qbadge{display:inline-flex;align-items:center;gap:5px;min-width:0;padding:1px 6px;border:.5px solid var(--lyb-input-border);border-radius:999px;corner-shape:round;color:var(--lyb-fg-secondary);font-size:11px;line-height:17px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.lyb-qbadge i{flex:none;width:6px;height:6px;border-radius:50%;corner-shape:round;background:var(--lyb-fg-tertiary);box-shadow:0 0 0 2px color-mix(in srgb,var(--lyb-fg) 8%,transparent)}',
            '.lyb-qbadge.on{color:color-mix(in srgb,#2bb673 78%,var(--lyb-fg));border-color:color-mix(in srgb,#2bb673 38%,transparent);background:color-mix(in srgb,#2bb673 10%,transparent)}',
            '.lyb-qbadge.on i{background:#4fd69c;box-shadow:0 0 0 2px color-mix(in srgb,#2bb673 20%,transparent)}',
            '.lyb-qbadge.lyb-qbadge--update{color:color-mix(in srgb,#f59e0b 78%,var(--lyb-fg));border-color:color-mix(in srgb,#f59e0b 38%,transparent);background:color-mix(in srgb,#f59e0b 10%,transparent)}',
            '.lyb-qbadge.lyb-qbadge--notice{color:color-mix(in srgb,#9bb4ff 78%,var(--lyb-fg));border-color:color-mix(in srgb,#9bb4ff 38%,transparent);background:color-mix(in srgb,#9bb4ff 10%,transparent)}',
            '.lyb-modal .lyb-qbadge.lyb-qbadge--notice{color:color-mix(in srgb,#9bb4ff 78%,var(--lyb-input-bg))}',
            '.lyb-update-notice-top{position:absolute;top:18px;right:14px;z-index:1}',
            '.lyb-qbadge--click{cursor:pointer;transition:transform .1s ease;-webkit-tap-highlight-color:transparent}',
            '.lyb-spin{display:inline-block;box-sizing:border-box;width:12px;height:12px;border:2px solid currentColor;border-top-color:transparent;border-radius:50%;corner-shape:round;color:var(--dsw-alias-state-business-primary);animation:lyb-spin .8s linear infinite}',
            '.lyb-modal-text .lyb-spin{margin-right:6px;vertical-align:-1px}',
            '.lyb-qr-status .lyb-spin{margin-right:6px;vertical-align:-2px}',
            '.lyb-platform-cookie{display:flex;flex-direction:column;gap:8px;padding:2px 0}',
            '.lyb-platform-cookie-btns{display:flex;justify-content:flex-end;gap:8px}',
            '.lyb-platform-btns{display:flex;justify-content:center;gap:8px;padding-top:2px;margin-bottom:12px}',
            ':is(.lyb-panel .lyb-head .lyb-head-actions,.lyb-platform-btns) button.lyb-restart-btn{height:24px;padding:0 8px;border-radius:12px;corner-shape:round;box-shadow:0 1px 2px rgba(0,0,0,.08)}',
            '.lyb-modal-text--center{text-align:center}',
            '.lyb-update-head{display:flex;align-items:center;justify-content:space-between;gap:12px}',
            '.lyb-update-head--center{justify-content:center}',
            '.lyb-update-heading{display:flex;align-items:center;gap:10px}',
            '.lyb-modal--version{position:relative;box-sizing:border-box;min-height:132px;padding:14px;gap:10px}',
            '.lyb-modal--version .lyb-modal-actions{margin-top:auto}',
            '.lyb-modal--version.lyb-modal--centered .lyb-modal-actions{position:absolute;right:14px;bottom:14px;margin:0}',
            '.lyb-modal--version.lyb-modal--center-actions .lyb-modal-actions{right:auto;left:50%;transform:translateX(-50%);justify-content:center}',
            '.lyb-update-ico{display:inline-flex;align-items:center;justify-content:center;flex:none;box-sizing:border-box;width:28px;height:28px;border-radius:50%;corner-shape:round;background:rgba(62,163,140,.18);color:#5bc7ae;line-height:1}',
            '.lyb-update-title{font-size:18px;line-height:1.3;font-weight:600;color:var(--lyb-input-bg)}',
            '.lyb-update-latest{color:#5bc7ae}',
            '.lyb-update-progress{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:100%;flex:1}',
            '.lyb-update-progress--top{justify-content:flex-start;padding-top:19px;box-sizing:border-box}',
            '.lyb-modal-text.lyb-update-progress-line{position:absolute;left:0;right:0;top:calc(50% + 14px);margin:0;font-size:13.5px;text-align:center}',
            '.lyb-modal.lyb-modal--notice{box-sizing:border-box;height:min(55vh,450px);padding:10px 14px 14px;gap:5px}',
            '.lyb-modal--notice .lyb-update-head{margin-bottom:5px}',
            '.lyb-notice-list{display:flex;flex-direction:column;gap:14px;flex:1;min-height:0;overflow-y:auto}',
            '.lyb-notice-item{display:flex;flex-direction:column;gap:4px}',
            '.lyb-notice-item-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
            '.lyb-notice-item-title{margin:0;font-size:14px;line-height:1.4;font-weight:600;color:var(--lyb-input-bg)}',
            '.lyb-notice-item-date{font-size:11px;line-height:1.2;color:#8f959e}',
            '.lyb-notice-item-body{font-size:13.5px;line-height:1.65;color:var(--lyb-input-bg);white-space:pre-wrap;word-break:break-word}',
            '.lyb-notice-status{display:flex;align-items:center;justify-content:center;flex:1;min-height:84px}',
            '.lyb-notice-feedback{display:inline-flex;align-items:center;flex-wrap:wrap;gap:6px;margin-right:auto;font-size:12px;line-height:1.4;color:var(--lyb-fg-secondary);white-space:nowrap}',
            '.lyb-notice-link{padding:0;border:0;background:none;color:var(--lyb-focus);font:inherit;font-size:12px;line-height:1.4;cursor:pointer;-webkit-tap-highlight-color:transparent}',
            '.lyb-notice-sep{color:var(--lyb-fg-tertiary)}',
            '.lyb-notice-error{color:color-mix(in srgb,#e5484d 82%,var(--lyb-input-bg))}',
            '@keyframes lyb-spin{to{transform:rotate(360deg)}}',
            '.lyb-inline-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:28px;padding:0 12px;border:0;border-radius:999px;corner-shape:round;background:var(--lyb-input-bg);color:var(--lyb-fg);font:inherit;font-size:13px;font-weight:500;line-height:20px;white-space:nowrap;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.10),0 0 0 .5px rgba(0,0,0,.04);transition:box-shadow .14s ease,transform .1s ease;-webkit-tap-highlight-color:transparent}',
            '.lyb-inline-btn:hover{box-shadow:0 2px 6px rgba(0,0,0,.14),0 0 0 .5px rgba(0,0,0,.06)}',
            '.lyb-qbadge--click:active,.lyb-inline-btn:active,.lyb-copy-btn:active,.lyb-title-icon:active{transform:scale(.9)}',
            '.lyb-ws-toggle:active{opacity:.6}',
            '.lyb-inline-btn:focus-visible{outline:none;box-shadow:0 0 0 2px color-mix(in srgb,var(--lyb-focus) 40%,transparent)}',
            '.lyb-qr-wrap{display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 0}',
            '.lyb-qr{box-sizing:border-box;width:152px;height:152px;padding:7px;display:grid;background:#fff;border-radius:12px;box-shadow:0 12px 30px rgba(0,0,0,.3)}',
            '.lyb-qr i{display:block}',
            '.lyb-qr-status{margin:0;color:var(--lyb-fg-secondary);font-size:11.5px;line-height:18px;text-align:center}',
            '.lyb-sec[data-section="bili"] .lyb-qr-wrap{padding:2px 0}',
            '.lyb-sec[data-section="bili"] .lyb-qr-wrap--loading{min-height:178px;justify-content:center}',
            '.lyb-inline-btn:disabled{opacity:.45;cursor:default;box-shadow:0 1px 2px rgba(0,0,0,.06),0 0 0 .5px rgba(0,0,0,.03)}',
            'body[data-ds-dark-theme] .lyb-inline-btn{background:transparent;border:.5px solid var(--lyb-input-border);box-shadow:none}',
            'body[data-ds-dark-theme] .lyb-inline-btn:hover{background:color-mix(in srgb,var(--lyb-fg) 8%,transparent)}',
            '.lyb-field{display:flex;flex-direction:column;gap:6px;padding:12px 0;border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 14px;align-items:start;padding:12px 0;border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-pair>.lyb-field{border-top:none;padding:0;margin-top:0}',
            '.lyb-field--divider{border-top:1px solid var(--lyb-hairline);padding-top:16px;margin-top:4px}',
            '.lyb-field--nodivider{border-top:none;padding-top:0}',
            ':is(.lyb-group-head,.lyb-subgroup-title,.lyb-subgroup-row)+:is(.lyb-field,.lyb-pair){border-top:none}',
            '.lyb-field--row{flex-direction:row;align-items:center;justify-content:space-between;gap:16px}',
            '.lyb-field-text{display:flex;flex:1;min-width:0;flex-direction:column;gap:3px}',
            '.lyb-field-head{display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap}',
            '.lyb-field--row>.lyb-field-text>.lyb-field-head{flex-wrap:nowrap}.lyb-field--row>.lyb-field-text>.lyb-field-head>.lyb-label{flex:none}.lyb-field--row>.lyb-field-text>.lyb-field-head>.lyb-label-note{flex:1 1 auto;min-width:0}',
            '.lyb-label{font-size:13px;font-weight:500;line-height:1.5;color:var(--lyb-fg)}',
            '.lyb-label-note{color:var(--lyb-fg-secondary);font-size:12px;line-height:1.5}',
            '.lyb-hint{margin:0;color:var(--lyb-fg-secondary);font-size:12px;line-height:1.5;min-width:0}',
            '.lyb-hint--warn{color:var(--lyb-warn)}',
            '.lyb-status-warn,.lyb-runtime-warn,.lyb-hint--warn{text-align:center}',
            '.lyb-hint--invalid{color:var(--lyb-error)}',
            '.lyb-control{display:flex}',
            '.lyb-control>*{flex:1;min-width:0}',
            '.lyb-control>.lyb-s1{margin:0;padding:4px;border-radius:999px;corner-shape:round;box-shadow:0 1px 2px rgba(0,0,0,.08);backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4)}',
            '.lyb-control>.lyb-s1>.lyb-s1-tab{flex:1 1 0;height:28px;font-size:13px}',
            '.lyb-control>.lyb-s1>.lyb-tabs-indicator{top:4px;bottom:4px}',
            '.lyb-input,.lyb-textarea{box-sizing:border-box;width:100%;padding:2.5px 8px;border:.5px solid var(--lyb-input-border);border-radius:var(--lyb-radius-md);background:var(--lyb-input-bg);color:var(--lyb-fg);font:inherit;font-size:13px;line-height:20px}',
            '.lyb-input{height:26px;-webkit-appearance:none;appearance:none}',
            '.lyb-textarea{min-height:46px;resize:vertical}',
            '.lyb-input:focus-visible,.lyb-textarea:focus-visible{outline:none;border-color:var(--lyb-focus)}',
            '.lyb-panel input::placeholder,.lyb-panel textarea::placeholder{color:var(--lyb-fg-tertiary);font-size:13px;opacity:1}',
            '.lyb-input:disabled,.lyb-textarea:disabled{color:var(--lyb-fg-tertiary);-webkit-text-fill-color:var(--lyb-fg-tertiary);cursor:default}',
            '.lyb-textarea--short{height:26px;min-height:26px}',
            '.lyb-ws-wrap{display:flex;flex-direction:column;gap:6px;min-width:0}',
            '.lyb-ws-input{position:relative;min-width:0}',
            '.lyb-ws-input input{padding-right:36px!important}',
            '.lyb-ws-input>.lyb-ws-toggle{position:absolute;right:0;top:0;bottom:0;width:34px;padding:0;display:flex;align-items:center;justify-content:center;border:0;background:none;color:var(--lyb-fg-secondary);cursor:pointer;flex:none;min-width:0;-webkit-tap-highlight-color:transparent}',
            '.lyb-ws-toggle .lyb-chev{width:14px;height:14px;transform:rotate(90deg)}',
            '.lyb-ws-toggle[aria-expanded="true"] .lyb-chev{transform:rotate(270deg)}',
            '.lyb-ws-toggle:disabled{opacity:.45}',
            '.lyb-ws-menu{display:flex;flex-direction:column;gap:2px;padding:4px;border:.5px solid var(--lyb-input-border);border-radius:var(--lyb-radius-md);background:var(--lyb-input-bg);box-shadow:0 6px 16px rgba(0,0,0,.12);max-height:200px;overflow-y:auto}',
            '.lyb-ws-option{display:block;width:100%;box-sizing:border-box;padding:6px 8px;border:0;border-radius:6px;background:none;color:var(--lyb-fg);font:inherit;font-size:12px;line-height:1.5;text-align:left;word-break:break-all;cursor:pointer}',
            '.lyb-ws-option:hover,.lyb-ws-option:active{background:var(--lyb-well-bg)}',
            '.lyb-link-btn{cursor:pointer;border:none;background:none;color:var(--lyb-focus);padding:0 0 0 4px;font:inherit;font-size:12px;text-decoration:underline}',
            '.lyb-link-btn:disabled{opacity:.45;cursor:not-allowed;text-decoration:none}',
            '.lyb-actions{display:flex;align-items:center;gap:8px;flex:none;margin-left:auto;white-space:nowrap}',
            '.lyb-actions button,.lyb-panel .lyb-head .lyb-head-actions button{background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 78%,transparent),color-mix(in srgb,#2bb673 58%,transparent))!important;border:.5px solid color-mix(in srgb,var(--lyb-focus) 55%,transparent)!important;color:#fff!important;backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4);-webkit-tap-highlight-color:transparent;transition:background .12s ease,transform .12s ease}',
            '.lyb-actions button{border-radius:var(--lyb-radius-md)}',
            '.lyb-actions button.lyb-update-recheck{display:inline-flex;align-items:center;justify-content:center;height:24px;padding:0 8px;border-radius:12px;corner-shape:round;white-space:nowrap;box-shadow:0 1px 2px rgba(0,0,0,.08)}',
            '.lyb-actions button *,.lyb-panel .lyb-head .lyb-head-actions button *{color:#fff!important}',
            '.lyb-actions button:hover,.lyb-actions button:focus,.lyb-actions button:focus-visible,.lyb-panel .lyb-head .lyb-head-actions button:hover,.lyb-panel .lyb-head .lyb-head-actions button:focus,.lyb-panel .lyb-head .lyb-head-actions button:focus-visible{background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 78%,transparent),color-mix(in srgb,#2bb673 58%,transparent))!important;color:#fff!important;outline:none!important}',
            '.lyb-actions button:active,.lyb-panel .lyb-head .lyb-head-actions button:active{background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 92%,transparent),color-mix(in srgb,#2bb673 72%,transparent))!important;transform:scale(.9)}',
            '.lyb-actions button:disabled,.lyb-actions button:disabled *,.lyb-panel .lyb-head .lyb-head-actions button:disabled,.lyb-panel .lyb-head .lyb-head-actions button:disabled *{opacity:.45;color:var(--lyb-input-bg)!important}',
            ':is(.lyb-panel .lyb-head .lyb-head-actions,.lyb-platform-btns) button.lyb-restart-btn,.lyb-actions--danger button:last-child{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 82%,transparent),color-mix(in srgb,#b42318 62%,transparent))!important;border:.5px solid color-mix(in srgb,#e5484d 60%,transparent)!important;color:#fff!important}',
            ':is(.lyb-panel .lyb-head .lyb-head-actions,.lyb-platform-btns) button.lyb-restart-btn *,.lyb-actions--danger button:last-child *{color:#fff!important}',
            ':is(.lyb-panel .lyb-head .lyb-head-actions,.lyb-platform-btns) button.lyb-restart-btn:hover,:is(.lyb-panel .lyb-head .lyb-head-actions,.lyb-platform-btns) button.lyb-restart-btn:focus,:is(.lyb-panel .lyb-head .lyb-head-actions,.lyb-platform-btns) button.lyb-restart-btn:focus-visible,.lyb-actions--danger button:last-child:hover,.lyb-actions--danger button:last-child:focus,.lyb-actions--danger button:last-child:focus-visible{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 92%,transparent),color-mix(in srgb,#b42318 74%,transparent))!important;color:#fff!important}',
            ':is(.lyb-panel .lyb-head .lyb-head-actions,.lyb-platform-btns) button.lyb-restart-btn:active,.lyb-actions--danger button:last-child:active{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 100%,transparent),color-mix(in srgb,#8f1d15 82%,transparent))!important;transform:scale(.9)}',
            '.lyb-panel .lyb-head .lyb-head-actions{display:flex;align-items:center;gap:6px;width:auto;margin-left:auto;justify-content:flex-end;white-space:nowrap}',
            '.lyb-panel .lyb-head .lyb-head-actions button{display:inline-flex;align-items:center;justify-content:center;height:24px;padding:0 8px;border-radius:12px;corner-shape:round;white-space:nowrap;box-shadow:0 1px 2px rgba(0,0,0,.08)}',
            '.lyb-modal-mask{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.32)}',
            '.lyb-modal{width:min(420px,86vw);padding:18px;border-radius:var(--lyb-radius-md);border:.5px solid color-mix(in srgb,var(--lyb-fg) 30%,transparent);background:color-mix(in srgb,var(--lyb-fg) 82%,transparent);-webkit-backdrop-filter:blur(24px) saturate(1.6);backdrop-filter:blur(24px) saturate(1.6);display:flex;flex-direction:column;gap:14px}',
            '.lyb-modal-text{margin:0;font-size:14px;line-height:1.6;color:var(--lyb-input-bg)}',
            '.lyb-modal-meta{display:flex;align-items:center;margin:0}',
            '.lyb-modal-actions .lyb-modal-meta--inline{margin-right:auto}',
            '.lyb-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin:0}',
            '.lyb-secret-row{display:flex;align-items:center;gap:10px;min-width:0}',
            '.lyb-secret-row>.lyb-control{flex:1 1 auto;min-width:0}',
            '.lyb-secret-row>*:last-child{flex:none}',
            '.lyb-field-head--mode{flex-wrap:nowrap}',
            '.lyb-field-head--mode>.lyb-label-note{flex:1 1 auto;min-width:0}',
            '.lyb-field-head--mode>.lyb-s1,.lyb-field-head--mode>.lyb-sec-title,.lyb-field-head--mode>.lyb-label{flex:none}',
            '.lyb-s1{position:relative;display:inline-flex;flex:none;gap:2px;padding:2px;margin-top:-4px;margin-bottom:-4px;border:.5px solid var(--lyb-hairline);border-radius:999px;corner-shape:round;background:color-mix(in srgb,var(--lyb-input-bg) 68%,transparent);max-width:100%;box-sizing:border-box}',
            '.lyb-s1 .lyb-tabs-indicator{top:3px;bottom:3px;border-radius:999px;corner-shape:round}',
            '.lyb-s1-tab{position:relative;z-index:1;box-sizing:border-box;height:22px;padding:0 8px;border:0;border-radius:999px;corner-shape:round;background:transparent;color:var(--lyb-fg-secondary);font:inherit;font-size:12.5px;font-weight:500;line-height:20px;cursor:pointer;white-space:nowrap;transition:color .18s ease}',
            '.lyb-s1-tab:disabled{cursor:default;opacity:.4}',
            '@media (max-width: 767px){.lyb-head{padding:12px 16px 0}.lyb-body{padding:16px 16px 24px}.lyb-panel--embedded{margin-inline:-16px}.lyb-control{width:100%}.lyb-control>[role=tablist]{display:flex;width:100%;box-sizing:border-box;overflow:hidden}.lyb-control>[role=tablist]>button{flex:1 1 0;min-width:0;padding:0 6px;font-size:12px;overflow:hidden;text-overflow:ellipsis}}',
        ].join('\n');
        function syncStyleTag() {
            if (typeof document === 'undefined' || document.head == null)
                return;
            var stale = document.querySelectorAll('style[data-plugin="' + PLUGIN_ID + '"]');
            var tag = stale.length > 0 ? stale[0] : null;
            for (var index = 1; index < stale.length; index++)
                stale[index].remove();
            if (tag == null) {
                tag = document.createElement('style');
                tag.dataset.plugin = PLUGIN_ID;
                document.head.appendChild(tag);
            }
            if (tag.textContent !== CSS)
                tag.textContent = CSS;
        }
        function hasAccessibilityField(meta) {
            var map = fieldMap(meta);
            return map.androidAccessibilityEnabled != null || map.androidAccessibilityService != null;
        }
        function SettingsPanel(props) {
            syncStyleTag();
            var t = typeof props.t === 'function'
                ? props.t
                : function (key, fallback) { return fallback ?? LOCALE_ZH[key] ?? key; };
            var remote = props.remote ?? null;
            var remoteError = typeof props.remoteError === 'string' ? props.remoteError : null;
            var clientCtx = props.clientCtx ?? null;
            var pluginManager = props.pluginManager ?? null;
            if (pluginManager == null && clientCtx != null) {
                try {
                    if (typeof clientCtx.get === 'function')
                        pluginManager = clientCtx.get('remote.pluginManager');
                    if (pluginManager == null && clientCtx.remote != null)
                        pluginManager = clientCtx.remote.pluginManager;
                }
                catch {
                    pluginManager = null;
                }
            }
            var onSettingsEntryChange = typeof props.onSettingsEntryChange === 'function' ? props.onSettingsEntryChange : null;
            var localeState = React.useState(0);
            var setLocaleTick = localeState[1];
            var snapshotState = React.useState(null);
            var snapshot = snapshotState[0];
            var setSnapshot = snapshotState[1];
            var draftState = React.useState(null);
            var draft = draftState[0];
            var setDraft = draftState[1];
            var errorState = React.useState(null);
            var error = errorState[0];
            var setError = errorState[1];
            var noticeState = React.useState('');
            var notice = noticeState[0];
            var setNotice = noticeState[1];
            var conflictState = React.useState([]);
            var conflictKeys = conflictState[0];
            var setConflictKeys = conflictState[1];
            var tabState = React.useState('connection');
            var activeTab = tabState[0];
            var setActiveTab = tabState[1];
            var accessibilityStateHook = React.useState(null);
            var accessibilityState = accessibilityStateHook[0];
            var setAccessibilityState = accessibilityStateHook[1];
            var workspacesState = React.useState({ loaded: false, available: false, items: [], fetchFailed: false, retryBlocked: false });
            var toolPermModeState = React.useState('global');
            var toolPermMode = toolPermModeState[0];
            var setToolPermMode = toolPermModeState[1];
            var workspaceMenuState = React.useState('');
            var workspaceMenuKey = workspaceMenuState[0];
            var setWorkspaceMenuKey = workspaceMenuState[1];
            var workspaces = workspacesState[0];
            var setWorkspaces = workspacesState[1];
            var updateStateHook = React.useState({ phase: '', currentVersion: '', latestVersion: '', registry: null, error: '' });
            var updateStepState = React.useState('');
            var updateStep = updateStepState[0];
            var setUpdateStep = updateStepState[1];
            var updateOffRef = React.useRef(null);
            var updateState = updateStateHook[0];
            var setUpdateState = updateStateHook[1];
            var installedVersionState = React.useState('');
            var installedVersion = installedVersionState[0];
            var setInstalledVersion = installedVersionState[1];
            var restartPendingHook = React.useState(false);
            var restartPending = restartPendingHook[0];
            var setRestartPending = restartPendingHook[1];
            var modalState = React.useState('');
            var modal = modalState[0];
            var setModal = modalState[1];
            var announcementStateHook = React.useState({ phase: '', items: [], error: '' });
            var announcement = announcementStateHook[0];
            var setAnnouncement = announcementStateHook[1];
            var noticeFlowRef = React.useRef({ seq: 0, returnToVersion: false, pendingUpdate: false });
            var autoNoticeTriedRef = React.useRef('');
            var autoNoticeRetryRef = React.useRef('');
            var autoNoticeRetryTimerRef = React.useRef(null);
            var autoNoticeRetryState = React.useState(0);
            var autoNoticeRetryTick = autoNoticeRetryState[0];
            var setAutoNoticeRetryTick = autoNoticeRetryState[1];
            var noticeCacheRef = React.useRef(null);
            var noticeCacheAtRef = React.useRef(0);
            var noticeFetchRef = React.useRef(null);
            var restartState = React.useState(false);
            var restartArmed = restartState[0];
            var setRestartArmed = restartState[1];
            var updateCheckStartedRef = React.useRef(false);
            var modalRef = React.useRef('');
            var clockState = React.useState(Date.now());
            var clockNow = clockState[0];
            var setClockNow = clockState[1];
            var mountedRef = React.useRef(true);
            var reloadRef = React.useRef(false);
            var updatingRef = React.useRef(false);
            var updateSeqRef = React.useRef(0);
            var accessRefreshSeq = React.useRef(0);
            var tabButtonRefs = React.useRef({});
            var tabIndicatorRef = React.useRef(null);
            var capsuleButtonRefs = React.useRef({});
            var capsuleIndicatorRefs = React.useRef({});
            var sectionOpenState = React.useState({});
            var sectionOpen = sectionOpenState[0];
            var setSectionOpen = sectionOpenState[1];
            var loginBusyState = React.useState(false);
            var loginBusy = loginBusyState[0];
            var setLoginBusy = loginBusyState[1];
            var qqLoginState = React.useState(null);
            var qqLogin = qqLoginState[0];
            var setQqLogin = qqLoginState[1];
            var biliStateSlot = React.useState(null);
            var biliState = biliStateSlot[0];
            var setBiliState = biliStateSlot[1];
            var biliCookieSlot = React.useState({ open: false, text: '', busy: false, refreshing: false, error: '' });
            var biliCookie = biliCookieSlot[0];
            var setBiliCookie = biliCookieSlot[1];
            var tiebaStateSlot = React.useState(null);
            var tiebaState = tiebaStateSlot[0];
            var setTiebaState = tiebaStateSlot[1];
            var tiebaCookieSlot = React.useState({ text: '', busy: false, error: '' });
            var tiebaCookie = tiebaCookieSlot[0];
            var setTiebaCookie = tiebaCookieSlot[1];
            var biliLogoutArmedSlot = React.useState(false);
            var biliLogoutArmed = biliLogoutArmedSlot[0];
            var setBiliLogoutArmed = biliLogoutArmedSlot[1];
            var tiebaLogoutArmedSlot = React.useState(false);
            var tiebaLogoutArmed = tiebaLogoutArmedSlot[0];
            var setTiebaLogoutArmed = tiebaLogoutArmedSlot[1];
            var onebotState = React.useState(null);
            var onebotConnected = onebotState[0];
            var setOnebotConnected = onebotState[1];
            var loginSeqRef = React.useRef(0);
            var liveTurnsState = React.useState(null);
            var liveTurns = liveTurnsState[0];
            var setLiveTurns = liveTurnsState[1];
            var activeLocale = String(clientCtx?.locale?.getLocale?.()?.active ?? 'zh');
            var en = activeLocale.toLowerCase().indexOf('en') === 0;
            var meta = snapshot != null ? snapshot.meta : EMPTY_META;
            function reportSettingsEntry(snap) {
                if (onSettingsEntryChange == null || snap == null || snap.config == null)
                    return;
                onSettingsEntryChange(snap.config.settingsEntry);
            }
            function fieldText(field, key) {
                var enText = field.en != null ? field.en[key] : undefined;
                var zhText = field[key];
                return en ? (enText != null ? enText : zhText) : zhText;
            }
            function optionLabel(field, option) {
                var zh = field.optionLabels != null && field.optionLabels[option] != null ? field.optionLabels[option] : option;
                var enLabel = field.en != null && field.en.optionLabels != null && field.en.optionLabels[option] != null ? field.en.optionLabels[option] : zh;
                return en ? enLabel : zh;
            }
            function hintByValue(field) {
                if (field.hintByValue == null)
                    return undefined;
                var picked = field.hintByValue[String(draft[field.key])];
                if (picked == null)
                    return undefined;
                if (en && field.en != null && field.en.hintByValue != null && field.en.hintByValue[String(draft[field.key])] != null)
                    return field.en.hintByValue[String(draft[field.key])];
                return picked;
            }
            function accessibilityNoteText() {
                if (accessibilityState == null)
                    return undefined;
                if (accessibilityState.ok !== true)
                    return t('field.androidAccessibilityEnabled.state.unknown');
                return accessibilityState.hasOwn === true && accessibilityState.accessibilityEnabled === true ? t('field.androidAccessibilityEnabled.state.on') : t('field.androidAccessibilityEnabled.state.off');
            }
            function accessibilityServiceNote() {
                if (accessibilityState == null)
                    return undefined;
                var current = draft != null && draft.androidAccessibilityService != null ? String(draft.androidAccessibilityService) : '';
                var detected = typeof accessibilityState.component === 'string' ? accessibilityState.component : '';
                if (current !== '' && current !== detected)
                    return t('field.androidAccessibilityService.source.config');
                var source = typeof accessibilityState.source === 'string' ? accessibilityState.source : '';
                if (source === 'enabled')
                    return t('field.androidAccessibilityService.source.enabled');
                if (source === 'pm dump')
                    return t('field.androidAccessibilityService.source.pmdump');
                if (source === 'config')
                    return t('field.androidAccessibilityService.source.config');
                return undefined;
            }
            function fieldPlaceholder(field) {
                if (field.key === 'androidAccessibilityService' && accessibilityState != null && accessibilityState.ok === true) {
                    var detected = typeof accessibilityState.component === 'string' ? accessibilityState.component : '';
                    if (detected === '')
                        return t('field.androidAccessibilityService.none');
                }
                var placeholder = fieldText(field, 'placeholder');
                if (placeholder !== undefined)
                    return placeholder;
                if (field.type === 'stringArray')
                    return t('field.stringArray.placeholder.default');
                return undefined;
            }
            function bubbleSampleNote(field) {
                var keys = field.noteSampleKeys;
                if (keys == null || keys.length !== 4 || draft == null || draft[field.key] !== true)
                    return undefined;
                var numberOr = function (key) {
                    var raw = draft[key] != null && draft[key] !== '' ? draft[key] : (meta.defaults != null ? meta.defaults[key] : undefined);
                    if (raw == null || raw === '')
                        return undefined;
                    var value = Number(raw);
                    return Number.isFinite(value) && value >= 0 ? value : undefined;
                };
                var gapBase = numberOr(keys[0]);
                var gapJitter = numberOr(keys[1]);
                var gapMin = numberOr(keys[2]);
                var gapMax = numberOr(keys[3]);
                if (gapBase === undefined || gapJitter === undefined || gapMin === undefined || gapMax === undefined)
                    return undefined;
                const base = gapBase;
                const jitter = gapJitter;
                const min = gapMin;
                const max = gapMax;
                var sampleParts = '早上好呀，今天起这么早。\n\n早饭想吃什么？我去做。\n\n那我先煎两个蛋。'.split(/\n[ \t]*\n/).map(function (part) { return part.trim(); }).filter(function (part) { return part !== ''; });
                var gapTexts = sampleParts.slice(1).map(function (part) {
                    var raw = part.length * base;
                    var lo = Math.round(Math.min(max, Math.max(min, raw * (1 - jitter))));
                    var hi = Math.round(Math.min(max, Math.max(min, raw * (1 + jitter))));
                    return lo === hi ? (lo / 1000).toFixed(1) + 's' : (lo / 1000).toFixed(1) + '–' + (hi / 1000).toFixed(1) + 's';
                });
                return format(t('field.bubblesEnabled.sample'), { gaps: gapTexts.join(' / ') });
            }
            function fieldNoteOf(field) {
                if (field.key === 'androidAccessibilityEnabled')
                    return accessibilityNoteText();
                if (field.key === 'androidAccessibilityService') {
                    var note = accessibilityServiceNote();
                    if (note !== undefined)
                        return note;
                }
                if (field.noteSampleKeys != null && field.noteSampleKeys.length === 4) {
                    var sample = bubbleSampleNote(field);
                    if (sample !== undefined)
                        return sample;
                }
                var notesByValue = en ? (field.en != null && field.en.noteByValue != null ? field.en.noteByValue : field.noteByValue) : field.noteByValue;
                if (notesByValue != null) {
                    var pickedNote = notesByValue[String(draft != null ? draft[field.key] : '')];
                    if (pickedNote != null)
                        return pickedNote;
                }
                var labelNote = en ? (field.en != null && field.en.labelNote != null ? field.en.labelNote : field.labelNote) : field.labelNote;
                if (field.noteCountKey != null && labelNote != null) {
                    var raw = draft != null ? draft[field.noteCountKey] : undefined;
                    if (raw == null || raw === '')
                        raw = meta.defaults != null ? meta.defaults[field.noteCountKey] : undefined;
                    var count = Number(raw);
                    if (Number.isFinite(count) && count > 0) {
                        count = Math.floor(count);
                        var limit = meta.numberRange != null ? meta.numberRange[field.noteCountKey] : undefined;
                        if (limit != null && limit[1] != null)
                            count = Math.min(limit[1], count);
                        return labelNote.replace('{count}', String(count));
                    }
                }
                return labelNote;
            }
            function fieldHintOf(field) {
                var byValue = hintByValue(field);
                if (byValue !== undefined)
                    return byValue;
                return fieldText(field, 'hint');
            }
            function fieldLabelOf(field) {
                return en ? (field.en != null && field.en.label != null ? field.en.label : field.label) : field.label;
            }
            function groupTitle(group) {
                return en ? (group.enTitle != null ? group.enTitle : group.title) : group.title;
            }
            function groupDesc(group) {
                var key = 'group.' + group.id + '.desc';
                var value = t(key);
                return typeof value === 'string' && value !== '' && value !== key ? value : undefined;
            }
            function noticeLabel(noticeMeta) {
                return en ? (noticeMeta.enLabel != null ? noticeMeta.enLabel : noticeMeta.label) : noticeMeta.label;
            }
            function refreshAccessibility(target) {
                var current = target !== undefined ? target : snapshot;
                if (remote == null || current == null || !hasAccessibilityField(current.meta) || typeof remote.getAccessibilityState !== 'function')
                    return;
                var seq = ++accessRefreshSeq.current;
                Promise.resolve(remote.getAccessibilityState()).then(function (result) {
                    if (!mountedRef.current || accessRefreshSeq.current !== seq)
                        return;
                    var state = unwrap(result);
                    setAccessibilityState(state);
                    setDraft(function (prev) { return prev == null ? prev : applyAccessibilityServiceAutoFill(prev, state); });
                }).catch(function () {
                    if (mountedRef.current && accessRefreshSeq.current === seq)
                        setAccessibilityState({ ok: false, hasOwn: false, accessibilityEnabled: false, raw: '' });
                });
            }
            function trackAccessibility(expectedOn) {
                if (remote == null || typeof remote.getAccessibilityState !== 'function')
                    return;
                var seq = ++accessRefreshSeq.current;
                var startedAt = Date.now();
                var idleTries = 0;
                function checkState() {
                    Promise.resolve(remote.getAccessibilityState()).then(function (result) {
                        if (!mountedRef.current || accessRefreshSeq.current !== seq)
                            return;
                        var state = unwrap(result);
                        setAccessibilityState(state);
                        setDraft(function (prev) { return prev == null ? prev : applyAccessibilityServiceAutoFill(prev, state); });
                        var done = state != null && (state.ok !== true || (expectedOn ? state.hasOwn === true && state.accessibilityEnabled === true : state.hasOwn !== true));
                        if (done || idleTries >= 4)
                            return;
                        idleTries += 1;
                        setTimeout(checkState, 600);
                    }).catch(function () {
                        if (!mountedRef.current || accessRefreshSeq.current !== seq)
                            return;
                        if (idleTries >= 4) {
                            setAccessibilityState({ ok: false, hasOwn: false, accessibilityEnabled: false, raw: '' });
                            setNotice(t('save.accessibilityUnconfirmed'));
                            return;
                        }
                        idleTries += 1;
                        setTimeout(checkState, 600);
                    });
                }
                function tick() {
                    if (!mountedRef.current || accessRefreshSeq.current !== seq)
                        return;
                    if (Date.now() - startedAt > 60_000) {
                        if (mountedRef.current)
                            setNotice(t('save.accessibilityUnconfirmed'));
                        checkState();
                        return;
                    }
                    if (typeof remote.getSettings !== 'function') {
                        checkState();
                        return;
                    }
                    Promise.resolve(remote.getSettings()).then(function (result) {
                        if (!mountedRef.current || accessRefreshSeq.current !== seq)
                            return;
                        var snap = unwrap(result);
                        if (snap != null && snap.accessibilityPending === true) {
                            setTimeout(tick, 500);
                            return;
                        }
                        checkState();
                    }).catch(function () {
                        if (mountedRef.current && accessRefreshSeq.current === seq)
                            setTimeout(tick, 600);
                    });
                }
                setTimeout(tick, 300);
            }
            function refreshWorkspaces() {
                if (remote == null || typeof remote.listWorkspaces !== 'function') {
                    setWorkspaces(function (prev) { return Object.assign({}, prev, { loaded: true, available: false, items: [], fetchFailed: false, retryBlocked: false }); });
                    return;
                }
                Promise.resolve(remote.listWorkspaces()).then(function (result) {
                    if (!mountedRef.current)
                        return;
                    var value = unwrap(result);
                    setWorkspaces(function (prev) {
                        return Object.assign({}, prev, { loaded: true, available: value != null && value.available === true, items: value != null && Array.isArray(value.workspaces) ? value.workspaces : [], fetchFailed: false, retryBlocked: false });
                    });
                }).catch(function () {
                    if (!mountedRef.current)
                        return;
                    setWorkspaces(function (prev) { return Object.assign({}, prev, { loaded: true, available: false, items: [], fetchFailed: true, retryBlocked: true }); });
                    setTimeout(function () { if (mountedRef.current)
                        setWorkspaces(function (prev) { return Object.assign({}, prev, { retryBlocked: false }); }); }, WORKSPACE_RETRY_COOLDOWN_MS);
                });
            }
            function loadSnapshot() {
                if (remote == null) {
                    setError(remoteError != null ? remoteError : t('remote.unavailable'));
                    return Promise.resolve(false);
                }
                var previousVersion = currentPluginVersion();
                setError(null);
                return Promise.resolve(remote.getSettings()).then(function (result) {
                    if (!mountedRef.current)
                        return false;
                    var snap = unwrap(result);
                    var nextVersion = snap != null && typeof snap.pluginVersion === 'string' ? snap.pluginVersion : '';
                    setSnapshot(snap);
                    if (nextVersion !== '' && updateState.phase !== 'updating') {
                        setInstalledVersion(nextVersion);
                        if (previousVersion !== nextVersion) {
                            noticeFlowRef.current.pendingUpdate = false;
                            setUpdateState({ phase: '', currentVersion: nextVersion, latestVersion: '', registry: null, error: '' });
                        }
                    }
                    setDraft(draftFromSnapshot(snap));
                    reportSettingsEntry(snap);
                    setConflictKeys([]);
                    setActiveTab(function (prev) { return snap.meta.groups.some(function (g) { return g.id === prev; }) ? prev : (snap.meta.groups.length > 0 ? snap.meta.groups[0].id : 'connection'); });
                    if (snap.accessibilityPending === true && typeof remote.getAccessibilityState === 'function')
                        trackAccessibility(snap.config != null && snap.config.androidAccessibilityEnabled === true);
                    else
                        refreshAccessibility(snap);
                    refreshWorkspaces();
                    return true;
                }).catch(function (cause) {
                    if (mountedRef.current)
                        setError(describeError(cause));
                    return false;
                });
            }
            function syncIndicator(button, indicator, insetLeft, insetRight) {
                if (button == null || indicator == null || typeof button.offsetLeft !== 'number' || typeof button.offsetWidth !== 'number')
                    return;
                indicator.style.transform = 'translateX(' + (button.offsetLeft + insetLeft) + 'px)';
                indicator.style.width = Math.max(0, button.offsetWidth - insetLeft - insetRight) + 'px';
                indicator.style.opacity = '1';
            }
            function measureTabIndicator() {
                syncIndicator(tabButtonRefs.current != null ? tabButtonRefs.current[activeTab] : null, tabIndicatorRef.current, 2, 2);
            }
            function measureCapsuleIndicators() {
                var indicators = capsuleIndicatorRefs.current;
                if (indicators == null)
                    return;
                for (var key in indicators) {
                    var val = key === '__toolPermMode' ? toolPermMode : (draft != null ? String(draft[key] == null ? '' : draft[key]) : '');
                    syncIndicator(capsuleButtonRefs.current != null ? capsuleButtonRefs.current[key + ':' + val] : null, indicators[key], 2, 2);
                }
            }
            React.useEffect(function () {
                var timer = setInterval(function () { if (mountedRef.current)
                    setClockNow(Date.now()); }, 1000);
                return function () { clearInterval(timer); };
            }, []);
            React.useEffect(function () {
                mountedRef.current = true;
                var off = null;
                try {
                    if (clientCtx != null && clientCtx.locale != null && typeof clientCtx.locale.subscribe === 'function') {
                        off = clientCtx.locale.subscribe(function () { setLocaleTick(function (value) { return value + 1; }); });
                    }
                }
                catch {
                    off = null;
                }
                loadSnapshot();
                return function () {
                    mountedRef.current = false;
                    if (typeof off === 'function')
                        off();
                };
            }, []);
            React.useEffect(function () {
                setWorkspaceMenuKey('');
            }, [activeTab, snapshot]);
            React.useEffect(function () {
                if (typeof document === 'undefined' || typeof document.addEventListener !== 'function')
                    return undefined;
                var onKey = function (event) { if (event.key === 'Escape')
                    setWorkspaceMenuKey(''); };
                var onPointer = function (event) {
                    var target = event.target;
                    if (target != null && typeof target.closest === 'function' && target.closest('[data-role="workspace-picker"]') != null)
                        return;
                    setWorkspaceMenuKey('');
                };
                document.addEventListener('keydown', onKey);
                document.addEventListener('pointerdown', onPointer);
                return function () { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer); };
            }, []);
            React.useEffect(function () {
                measureTabIndicator();
                if (typeof window === 'undefined' || typeof window.addEventListener !== 'function')
                    return undefined;
                var onResize = function () { measureTabIndicator(); };
                window.addEventListener('resize', onResize);
                return function () { window.removeEventListener('resize', onResize); };
            }, [activeTab, snapshot]);
            React.useEffect(function () {
                measureCapsuleIndicators();
                if (typeof window === 'undefined' || typeof window.addEventListener !== 'function')
                    return undefined;
                var onResize = function () { measureCapsuleIndicators(); };
                window.addEventListener('resize', onResize);
                return function () { window.removeEventListener('resize', onResize); };
            }, [draft, snapshot, localeState[0], activeTab, toolPermMode]);
            React.useEffect(function () {
                if (remote == null || snapshot == null)
                    return undefined;
                if (typeof remote.getActiveTurns !== 'function' && typeof remote.getSettings !== 'function')
                    return undefined;
                var stopped = false;
                var timer = null;
                function poll() {
                    var request = typeof remote.getActiveTurns === 'function' ? remote.getActiveTurns() : remote.getSettings();
                    Promise.resolve(request).then(function (result) {
                        if (stopped)
                            return;
                        var snap = unwrap(result);
                        if (snap != null && Array.isArray(snap.activeTurns))
                            setLiveTurns(snap.activeTurns);
                        timer = setTimeout(poll, 2000);
                    }).catch(function () {
                        if (!stopped)
                            timer = setTimeout(poll, 4000);
                    });
                }
                timer = setTimeout(poll, 2000);
                return function () { stopped = true; if (timer != null)
                    clearTimeout(timer); };
            }, [snapshot]);
            React.useEffect(function () {
                if (remote == null || snapshot == null || typeof remote.getQqLoginState !== 'function')
                    return undefined;
                var stopped = false;
                var timer = null;
                function poll() {
                    var seq = loginSeqRef.current;
                    Promise.resolve(remote.getQqLoginState()).then(function (result) {
                        if (stopped)
                            return;
                        if (seq !== loginSeqRef.current) {
                            timer = setTimeout(poll, 1200);
                            return;
                        }
                        var state = unwrap(result);
                        setQqLogin(state);
                        if (state != null)
                            setOnebotConnected(state.connected === true);
                        if (state != null && state.configured === false)
                            return;
                        var fast = state != null && state.ok === true && state.isLogin !== true;
                        timer = setTimeout(poll, fast ? 1200 : 2000);
                    }).catch(function (cause) {
                        if (stopped)
                            return;
                        if (seq !== loginSeqRef.current) {
                            timer = setTimeout(poll, 1200);
                            return;
                        }
                        setQqLogin({ ok: false, error: describeError(cause) });
                        timer = setTimeout(poll, 5000);
                    });
                }
                poll();
                return function () { stopped = true; if (timer != null)
                    clearTimeout(timer); };
            }, [activeTab, snapshot]);
            React.useEffect(function () {
                if (remote == null || snapshot == null || activeTab !== 'general' || typeof remote.getBiliState !== 'function')
                    return undefined;
                var stopped = false;
                var timer = null;
                function poll() {
                    Promise.resolve(remote.getBiliState()).then(function (result) {
                        if (stopped)
                            return;
                        setBiliState(unwrap(result));
                        timer = setTimeout(poll, 2000);
                    }).catch(function (cause) {
                        if (stopped)
                            return;
                        setBiliState({ ok: false, error: describeError(cause) });
                        timer = setTimeout(poll, 5000);
                    });
                }
                poll();
                return function () { stopped = true; if (timer != null)
                    clearTimeout(timer); };
            }, [activeTab, snapshot]);
            React.useEffect(function () {
                if (remote == null || snapshot == null || activeTab !== 'general' || typeof remote.getTiebaState !== 'function')
                    return undefined;
                var stopped = false;
                Promise.resolve(remote.getTiebaState()).then(function (result) {
                    if (!stopped)
                        setTiebaState(unwrap(result));
                }).catch(function (cause) {
                    if (!stopped)
                        setTiebaState({ ok: false, loggedIn: false, error: describeError(cause) });
                });
                return function () { stopped = true; };
            }, [activeTab, snapshot]);
            React.useEffect(function () {
                modalRef.current = modal;
            }, [modal]);
            React.useEffect(function () {
                return function () {
                    stopUpdateWatch();
                    if (autoNoticeRetryTimerRef.current != null) {
                        clearTimeout(autoNoticeRetryTimerRef.current);
                        autoNoticeRetryTimerRef.current = null;
                    }
                };
            }, []);
            React.useEffect(function () {
                prefetchNotice();
            }, [remote]);
            React.useEffect(function () {
                if (remote == null || snapshot == null || pluginManager == null || updateCheckStartedRef.current)
                    return;
                updateCheckStartedRef.current = true;
                runUpdateCheck(true);
            }, [remote, snapshot, pluginManager]);
            React.useEffect(function () {
                if (remote == null || snapshot == null || updateState.phase !== 'latest')
                    return;
                if (modalRef.current !== '')
                    return;
                loadCurrentAnnouncementAuto();
            }, [remote, snapshot, updateState.phase, modal, autoNoticeRetryTick]);
            React.useEffect(function () {
                if (modal === '')
                    return undefined;
                if (typeof document === 'undefined' || document == null || typeof document.addEventListener !== 'function')
                    return undefined;
                var onKey = function (event) {
                    if (event != null && (event.key === 'Escape' || event.key === 'Esc')) {
                        if (event.preventDefault != null)
                            event.preventDefault();
                        requestCloseModal();
                    }
                };
                document.addEventListener('keydown', onKey);
                return function () { document.removeEventListener('keydown', onKey); };
            }, [modal, updateState.phase, updateState.latestVersion]);
            if (remote == null) {
                return h('div', { className: 'lyb-panel' }, h('div', { className: 'lyb-head' }, h('div', { className: 'lyb-title-row' }, h(SettingsSectionIcon, { size: 20 }), h('h2', { className: 'lyb-title' }, t('settings.title')))), h('div', { className: 'lyb-body' }, h('p', { className: 'lyb-error', role: 'alert' }, remoteError != null ? remoteError : t('remote.unavailable'))));
            }
            if (snapshot == null || draft == null) {
                return h('div', { className: 'lyb-panel' }, h('div', { className: 'lyb-head' }, h('div', { className: 'lyb-title-row' }, h(SettingsSectionIcon, { size: 20 }), h('h2', { className: 'lyb-title' }, t('settings.title')))), h('div', { className: 'lyb-body' }, error != null ? h('p', { className: 'lyb-error', role: 'alert' }, error) : null, h('div', { className: 'lyb-actions' }, error != null ? h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { handleAction(false); } }, t('settings.reloadPlugin')) : h('span', { className: 'lyb-hint' }, t('settings.loading')))));
            }
            var byKey = fieldMap(meta);
            var config = snapshot.config ?? {};
            var computed = computePatch(draft, config, meta, { softDefaults: accessibilitySoftDefaultsOf(accessibilityState) });
            var dirtyCount = Object.keys(computed.patch).length;
            var invalidNumbers = invalidFieldMap(draft, meta);
            var invalidKeys = Object.keys(invalidNumbers).concat(computed.invalidKeys.filter(function (key) { return invalidNumbers[key] == null; }));
            var invalidCount = invalidKeys.length;
            var invalidLabels = invalidKeys.map(function (key) {
                var field = byKey[key];
                return field != null ? fieldLabelOf(field) : key;
            });
            var effectKeys = deriveEffectKeys(draft, config, meta);
            var activeTurns = Array.isArray(liveTurns) ? liveTurns : (Array.isArray(snapshot.activeTurns) ? snapshot.activeTurns : []);
            function clearTransient() {
                setNotice('');
                if (error != null)
                    setError(null);
            }
            function onChange(field, nextValue) {
                clearTransient();
                setDraft(function (prev) { var next = Object.assign({}, prev); next[field.key] = nextValue; return next; });
                if (conflictKeys.indexOf(field.key) >= 0)
                    setConflictKeys(conflictKeys.filter(function (key) { return key !== field.key; }));
            }
            function onNoticeChange(key, updater) {
                clearTransient();
                setDraft(function (prev) {
                    var current = prev[key] != null ? prev[key] : { on: true, text: '' };
                    var next = Object.assign({}, prev);
                    next[key] = typeof updater === 'function' ? updater(current) : updater;
                    return next;
                });
            }
            function submitPatch(patch, onConflict) {
                Promise.resolve(remote.updateSettings(patch, snapshot.revision)).then(function (result) {
                    if (!mountedRef.current)
                        return;
                    var next = unwrap(result);
                    setSnapshot(next);
                    setDraft(draftFromSnapshot(next));
                    reportSettingsEntry(next);
                    setConflictKeys([]);
                    setNotice(t('save.done'));
                    if (patch != null && (typeof patch.androidAccessibilityEnabled === 'boolean' || typeof patch.androidAccessibilityService === 'string')) {
                        trackAccessibility(next.config.androidAccessibilityEnabled === true);
                    }
                    else
                        refreshAccessibility(next);
                }).catch(function (cause) {
                    if (!mountedRef.current)
                        return;
                    if (isConflictError(cause))
                        return Promise.resolve(onConflict()).catch(function (conflictError) { if (mountedRef.current)
                            setError(describeError(conflictError)); });
                    setError(describeError(cause));
                });
            }
            function resetPlan() {
                if (snapshot == null || meta == null)
                    return null;
                var defaultsDraft = draftFromDefaults(meta);
                var keepKeys = meta.resetKeepKeys != null ? meta.resetKeepKeys : [];
                var resetDraft = Object.assign({}, defaultsDraft);
                for (var keepKey of keepKeys) {
                    var keepField = byKey[keepKey];
                    if (keepField != null)
                        resetDraft[keepKey] = snapshotValueToDraft(keepField, config[keepKey]);
                }
                var resetComputed = computePatch(resetDraft, config, meta, { softDefaults: accessibilitySoftDefaultsOf(accessibilityState) });
                return { draft: resetDraft, patch: resetComputed.patch };
            }
            function resetDefaults() {
                if (remote == null || snapshot == null || meta == null)
                    return;
                var plan = resetPlan();
                if (plan == null)
                    return;
                setModal('');
                setError(null);
                setNotice('');
                if (Object.keys(plan.patch).length === 0) {
                    setDraft(plan.draft);
                    setConflictKeys([]);
                    return;
                }
                submitPatch(plan.patch, function () {
                    return loadSnapshot().then(function (ok) {
                        if (ok)
                            setError(t('conflict.title'));
                        return ok;
                    });
                });
            }
            function save() {
                if (snapshot == null || draft == null || remote == null)
                    return;
                if (invalidCount > 0) {
                    setError(format(t('save.badNumber'), { keys: invalidLabels.join('、') }));
                    return;
                }
                setError(null);
                setNotice('');
                submitPatch(computed.patch, resolveConflict);
            }
            function resolveConflict() {
                if (remote == null || snapshot == null || draft == null) {
                    setError(t('status.error'));
                    return Promise.resolve();
                }
                return Promise.resolve(remote.getSettings()).then(function (result) {
                    if (!mountedRef.current)
                        return;
                    var fresh = unwrap(result);
                    var merged = mergeOnConflict(draft, snapshot.config, fresh.config, fresh.meta);
                    setSnapshot(fresh);
                    setDraft(merged.draft);
                    reportSettingsEntry(fresh);
                    setConflictKeys(merged.conflictKeys);
                    if (fresh.accessibilityPending === true && typeof remote.getAccessibilityState === 'function')
                        trackAccessibility(fresh.config != null && fresh.config.androidAccessibilityEnabled === true);
                    else
                        refreshAccessibility(fresh);
                    setError(merged.keptCount > 0 ? format(t('conflict.kept'), { count: merged.keptCount }) : t('conflict.title'));
                }).catch(function (cause) {
                    if (mountedRef.current)
                        setError(describeError(cause));
                });
            }
            function updatePatch(patch) {
                setUpdateState(function (prev) { return Object.assign({}, prev, patch); });
            }
            function runUpdateCheck(auto) {
                if (updatingRef.current)
                    return;
                var checkSeq = updateSeqRef.current;
                var current = currentPluginVersion();
                if (pluginManager == null || typeof pluginManager.listVersions !== 'function') {
                    noticeFlowRef.current.pendingUpdate = false;
                    if (auto === true)
                        return;
                    setUpdateState({ phase: 'check-failed', currentVersion: current, latestVersion: '', registry: null, error: t('update.unavailable') });
                    return;
                }
                var cached = auto === true ? readUpdateCache(current) : null;
                if (cached !== null) {
                    updatePatch({ phase: 'available', currentVersion: current, latestVersion: cached.latest, registry: cached.registry != null ? cached.registry : null, error: '' });
                    if (readDismissedUpdate() !== cached.latest && modalRef.current === '')
                        showUpdateAnnouncement(cached.latest);
                }
                else {
                    setUpdateState({ phase: 'checking', currentVersion: current, latestVersion: '', registry: null, error: '' });
                }
                Promise.resolve(pluginManager.listVersions(PLUGIN_ID, {})).then(function (result) {
                    if (!mountedRef.current || checkSeq !== updateSeqRef.current)
                        return;
                    var list = unwrap(result);
                    if (list == null || list.status !== 'listed') {
                        if (cached !== null) {
                            noticeFlowRef.current.pendingUpdate = false;
                            return;
                        }
                        noticeFlowRef.current.pendingUpdate = false;
                        var reason = list != null && typeof list.reason === 'string' ? list.reason : '';
                        updatePatch({ phase: 'check-failed', currentVersion: current, latestVersion: '', registry: null, error: reason !== '' ? reason : t('update.failed') });
                        return;
                    }
                    var installed = typeof list.installed === 'string' && list.installed !== '' ? list.installed : current;
                    if (!restartPending)
                        setInstalledVersion(installed);
                    var versions = Array.isArray(list.versions) ? list.versions : [];
                    var usable = versions.filter(function (item) {
                        return item != null && typeof item.version === 'string' && item.version !== '' && item.bundle === true && item.incompatible == null && item.prerelease !== true && (item.deprecated == null || item.deprecated === '');
                    });
                    if (usable.length === 0) {
                        rememberUpdateCache(installed, '', null);
                        noticeFlowRef.current.pendingUpdate = false;
                        updatePatch({ phase: 'latest', currentVersion: installed, latestVersion: '', registry: null, error: versions.length > 0 ? t('update.noCompatible') : '' });
                        return;
                    }
                    var latest = usable[0].version;
                    rememberUpdateCache(installed, latest, list.registry != null ? list.registry : null);
                    updatePatch({ phase: 'available', currentVersion: installed, latestVersion: latest, registry: list.registry != null ? list.registry : null, error: '' });
                    var shouldOpen = (auto === true && readDismissedUpdate() !== latest && modalRef.current === '') || noticeFlowRef.current.pendingUpdate;
                    noticeFlowRef.current.pendingUpdate = false;
                    if (shouldOpen)
                        showUpdateAnnouncement(latest);
                }).catch(function (cause) {
                    if (!mountedRef.current || checkSeq !== updateSeqRef.current)
                        return;
                    noticeFlowRef.current.pendingUpdate = false;
                    if (cached !== null)
                        return;
                    updatePatch({ phase: 'check-failed', currentVersion: current, latestVersion: '', registry: null, error: describeError(cause) });
                });
            }
            function stopUpdateWatch() {
                var off = updateOffRef.current;
                updateOffRef.current = null;
                if (typeof off === 'function') {
                    try {
                        off();
                    }
                    catch { }
                }
            }
            function watchUpdateProgress(requestId) {
                stopUpdateWatch();
                var stopped = false;
                var handle = null;
                updateOffRef.current = function () {
                    stopped = true;
                    if (typeof handle === 'function') {
                        try {
                            handle();
                        }
                        catch { }
                    }
                    handle = null;
                };
                var onProgress = function (progress) {
                    if (stopped || !mountedRef.current)
                        return;
                    if (progress == null || progress.requestId !== requestId)
                        return;
                    if (progress.step === 'checking' || progress.step === 'removing' || progress.step === 'installing' || progress.step === 'restoring')
                        setUpdateStep(progress.step);
                };
                try {
                    var remoteApi = clientCtx != null ? clientCtx.remote : null;
                    if (remoteApi == null || typeof remoteApi.$on !== 'function')
                        return;
                    var off = remoteApi.$on('plugin-manager/update-state', onProgress);
                    if (typeof off === 'function')
                        handle = off;
                    else if (off != null && typeof off.then === 'function') {
                        off.then(function (fn) {
                            if (typeof fn !== 'function')
                                return;
                            if (stopped) {
                                try {
                                    fn();
                                }
                                catch { }
                            }
                            else
                                handle = fn;
                        }, function () { });
                    }
                }
                catch { }
            }
            function runUpdate() {
                if (reloadRef.current || updatingRef.current)
                    return;
                noticeFlowRef.current.seq += 1;
                noticeFlowRef.current.pendingUpdate = false;
                noticeFlowRef.current.returnToVersion = false;
                var info = updateState;
                if (pluginManager == null || typeof pluginManager.updateBundle !== 'function' || info.latestVersion === '') {
                    updatePatch({ phase: 'update-failed', error: t('update.unavailable') });
                    setModal('version');
                    return;
                }
                updatingRef.current = true;
                updateSeqRef.current += 1;
                var requestId = 'lingyu-update-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
                updatePatch({ phase: 'updating', error: '' });
                setUpdateStep('checking');
                setModal('version');
                watchUpdateProgress(requestId);
                Promise.resolve().then(function () {
                    var options = { requestId: requestId };
                    if (info.registry != null)
                        options.registry = info.registry;
                    return pluginManager.updateBundle(PLUGIN_ID, info.latestVersion, options);
                }).then(function (result) {
                    updatingRef.current = false;
                    if (!mountedRef.current)
                        return;
                    stopUpdateWatch();
                    setUpdateStep('');
                    var value = unwrap(result);
                    var outcome = value != null && value.result != null ? value.result : null;
                    if (outcome != null && (outcome.application === 'failed' || outcome.application === 'cancelled')) {
                        var error = outcome.error != null && typeof outcome.error.diagnostic === 'string' && outcome.error.diagnostic !== ''
                            ? outcome.error.diagnostic
                            : outcome.error != null && typeof outcome.error.code === 'string' ? outcome.error.code : t('update.updateFailed');
                        updatePatch({ phase: 'update-failed', error: error });
                        setModal('version');
                        setNotice('');
                        return;
                    }
                    var restartRequired = outcome != null && outcome.application === 'restart-required';
                    var targetVersion = value != null && typeof value.to === 'string' && value.to !== '' ? value.to : info.latestVersion;
                    if (outcome != null && !restartRequired && targetVersion !== '')
                        setInstalledVersion(targetVersion);
                    rememberUpdateCache('', '', null);
                    setUpdateState({ phase: '', currentVersion: '', latestVersion: '', registry: null, error: '' });
                    setRestartPending(restartRequired);
                    setModal('');
                    setError(null);
                    setNotice(restartRequired ? t('update.doneRestart') : t('update.done'));
                }).catch(function (cause) {
                    updatingRef.current = false;
                    if (!mountedRef.current)
                        return;
                    stopUpdateWatch();
                    setUpdateStep('');
                    updatePatch({ phase: 'update-failed', error: describeError(cause) });
                    setModal('version');
                    setNotice('');
                });
            }
            function openVersionDialog() {
                if (updateState.phase === 'updating')
                    return;
                var current = currentPluginVersion();
                if (!restartPending && updateState.phase !== 'checking' && updateState.currentVersion !== '' && current !== '' && updateState.currentVersion !== current) {
                    noticeFlowRef.current.pendingUpdate = true;
                    setModal('version');
                    runUpdateCheck(false);
                    return;
                }
                if (updateState.phase === 'available' && updateState.latestVersion !== '') {
                    showUpdateAnnouncement(updateState.latestVersion);
                    return;
                }
                setModal('version');
                if (updateState.phase === '' || updateState.phase === 'check-failed' || updateState.phase === 'update-failed') {
                    noticeFlowRef.current.pendingUpdate = true;
                    runUpdateCheck(false);
                }
                else if (updateState.phase === 'checking') {
                    noticeFlowRef.current.pendingUpdate = true;
                }
            }
            function normalizeAnnouncements(raw) {
                if (raw == null || !Array.isArray(raw.announcements))
                    return [];
                var items = [];
                for (var i = 0; i < raw.announcements.length; i++) {
                    var item = raw.announcements[i];
                    if (item == null || typeof item !== 'object')
                        continue;
                    var title = typeof item.title === 'string' ? item.title.trim() : '';
                    var content = typeof item.content === 'string' ? item.content : (typeof item.body === 'string' ? item.body : '');
                    if (title === '' && content === '')
                        continue;
                    items.push({
                        id: typeof item.id === 'string' && item.id !== '' ? item.id : 'notice-' + i,
                        title: title,
                        version: typeof item.version === 'string' ? item.version.trim() : '',
                        date: typeof item.date === 'string' ? item.date.trim() : '',
                        content: content,
                    });
                }
                return items;
            }
            function cacheNoticeItems(items) {
                var fetchedAt = Date.now();
                noticeCacheRef.current = items;
                noticeCacheAtRef.current = fetchedAt;
                writeNoticeCache(items, fetchedAt);
            }
            function loadNoticeCache() {
                if (noticeCacheRef.current != null)
                    return noticeCacheRef.current;
                var cached = readNoticeCache();
                noticeCacheRef.current = normalizeAnnouncements({ announcements: cached.items });
                noticeCacheAtRef.current = cached.fetchedAt;
                return noticeCacheRef.current;
            }
            function noticeCacheFresh() {
                var fetchedAt = noticeCacheAtRef.current;
                if (fetchedAt <= 0)
                    return false;
                var age = Date.now() - fetchedAt;
                return age >= 0 && age < NOTICE_CACHE_TTL_MS;
            }
            function fetchNoticeItems() {
                if (noticeFetchRef.current != null)
                    return noticeFetchRef.current;
                var p = Promise.resolve().then(function () { return remote.getNotice(); }).then(function (result) {
                    var items = normalizeAnnouncements(unwrap(result));
                    if (mountedRef.current)
                        cacheNoticeItems(items);
                    return items;
                });
                noticeFetchRef.current = p;
                var clear = function () { if (noticeFetchRef.current === p)
                    noticeFetchRef.current = null; };
                p.then(clear, clear);
                return p;
            }
            function prefetchNotice() {
                if (remote == null || typeof remote.getNotice !== 'function')
                    return;
                loadNoticeCache();
                fetchNoticeItems().catch(function () { });
            }
            function showUpdateAnnouncement(version) {
                var noticeVersion = version !== undefined ? version : updateState.latestVersion;
                noticeFlowRef.current.returnToVersion = false;
                var seq = ++noticeFlowRef.current.seq;
                var expectModal = modalRef.current;
                var cached = loadNoticeCache();
                var cachedHasVersion = noticeVersion !== '' && cached.some(function (item) { return item.version === noticeVersion; });
                if (noticeCacheFresh() && cached.length > 0 && (noticeVersion === '' || cachedHasVersion)) {
                    if (cachedHasVersion)
                        rememberSeenAnnouncement(noticeVersion);
                    setAnnouncement({ phase: 'ok', items: cached, error: '' });
                    setModal('notice');
                    return;
                }
                fetchNoticeItems().then(function (items) {
                    if (!mountedRef.current || seq !== noticeFlowRef.current.seq || modalRef.current !== expectModal)
                        return;
                    if (noticeVersion !== '' && items.some(function (item) { return item.version === noticeVersion; }))
                        rememberSeenAnnouncement(noticeVersion);
                    setAnnouncement({ phase: 'ok', items: items, error: '' });
                    setModal('notice');
                }).catch(function (cause) {
                    if (!mountedRef.current || seq !== noticeFlowRef.current.seq || modalRef.current !== expectModal)
                        return;
                    var cached = loadNoticeCache();
                    if (cached.length > 0) {
                        if (noticeVersion !== '' && cached.some(function (item) { return item.version === noticeVersion; }))
                            rememberSeenAnnouncement(noticeVersion);
                        setAnnouncement({ phase: 'ok', items: cached, error: '' });
                        setModal('notice');
                        return;
                    }
                    setAnnouncement({ phase: 'error', items: [], error: describeError(cause) });
                    setModal('notice');
                });
            }
            function loadAnnouncement() {
                var seq = ++noticeFlowRef.current.seq;
                var showItems = function (items) {
                    if (!mountedRef.current || seq !== noticeFlowRef.current.seq)
                        return;
                    var installed = currentPluginVersion();
                    if (installed !== '' && items.some(function (item) { return item.version === installed; }))
                        rememberSeenAnnouncement(installed);
                    setAnnouncement({ phase: 'ok', items: items, error: '' });
                };
                if (remote == null || typeof remote.getNotice !== 'function') {
                    setAnnouncement({ phase: 'error', items: [], error: t('notice.failed') });
                    return;
                }
                var cached = loadNoticeCache();
                if (cached.length > 0) {
                    showItems(cached);
                    fetchNoticeItems().then(function (items) {
                        showItems(items);
                    }).catch(function () { });
                    return;
                }
                setAnnouncement({ phase: 'loading', items: [], error: '' });
                fetchNoticeItems().then(function (items) {
                    showItems(items);
                }).catch(function (cause) {
                    if (!mountedRef.current || seq !== noticeFlowRef.current.seq)
                        return;
                    setAnnouncement({ phase: 'error', items: [], error: describeError(cause) });
                });
            }
            function currentPluginVersion() {
                if (installedVersion !== '')
                    return installedVersion;
                return snapshot != null && typeof snapshot.pluginVersion === 'string' ? snapshot.pluginVersion : '';
            }
            function loadCurrentAnnouncementAuto() {
                if (remote == null || snapshot == null || typeof remote.getNotice !== 'function')
                    return;
                if (!hasAnnouncementStorage())
                    return;
                var installed = currentPluginVersion();
                if (installed === '')
                    return;
                if (autoNoticeRetryRef.current !== '' && autoNoticeRetryRef.current !== installed) {
                    autoNoticeRetryRef.current = '';
                    if (autoNoticeRetryTimerRef.current != null) {
                        clearTimeout(autoNoticeRetryTimerRef.current);
                        autoNoticeRetryTimerRef.current = null;
                    }
                }
                if (readSeenAnnouncement() === installed || autoNoticeTriedRef.current === installed)
                    return;
                autoNoticeTriedRef.current = installed;
                var seq = ++noticeFlowRef.current.seq;
                var showMatched = function (items) {
                    if (!mountedRef.current || seq !== noticeFlowRef.current.seq)
                        return false;
                    var matched = items.filter(function (item) { return item.version === installed; });
                    if (matched.length === 0 || readSeenAnnouncement() === installed)
                        return false;
                    if (modalRef.current !== '') {
                        autoNoticeTriedRef.current = '';
                        return false;
                    }
                    rememberSeenAnnouncement(installed);
                    autoNoticeRetryRef.current = '';
                    noticeFlowRef.current.returnToVersion = false;
                    setAnnouncement({ phase: 'ok', items: matched, error: '' });
                    setModal('notice');
                    return true;
                };
                var cached = loadNoticeCache();
                if (noticeCacheFresh()) {
                    showMatched(cached);
                    autoNoticeRetryRef.current = '';
                    if (autoNoticeRetryTimerRef.current != null) {
                        clearTimeout(autoNoticeRetryTimerRef.current);
                        autoNoticeRetryTimerRef.current = null;
                    }
                    return;
                }
                fetchNoticeItems().then(function (items) {
                    if (!mountedRef.current || seq !== noticeFlowRef.current.seq)
                        return;
                    showMatched(items);
                    autoNoticeRetryRef.current = '';
                    if (autoNoticeRetryTimerRef.current != null) {
                        clearTimeout(autoNoticeRetryTimerRef.current);
                        autoNoticeRetryTimerRef.current = null;
                    }
                }).catch(function () {
                    if (!mountedRef.current || seq !== noticeFlowRef.current.seq)
                        return;
                    if (autoNoticeRetryRef.current !== '' || autoNoticeRetryTimerRef.current != null)
                        return;
                    autoNoticeRetryRef.current = installed;
                    autoNoticeRetryTimerRef.current = setTimeout(function () {
                        autoNoticeRetryTimerRef.current = null;
                        if (!mountedRef.current || autoNoticeTriedRef.current !== installed)
                            return;
                        autoNoticeTriedRef.current = '';
                        setAutoNoticeRetryTick(function (value) { return value + 1; });
                    }, AUTO_NOTICE_RETRY_MS);
                });
            }
            function openNoticeDialog() {
                noticeFlowRef.current.returnToVersion = true;
                setModal('notice');
                loadAnnouncement();
            }
            function requestCloseModal() {
                if (modal === 'version') {
                    if (updateState.phase === 'updating')
                        return;
                    if (updateState.latestVersion !== '' && updateState.phase === 'update-failed')
                        rememberDismissedUpdate(updateState.latestVersion);
                    noticeFlowRef.current.returnToVersion = false;
                    noticeFlowRef.current.pendingUpdate = false;
                    noticeFlowRef.current.seq += 1;
                    setModal('');
                    return;
                }
                if (modal === 'reset')
                    setModal('');
                if (modal === 'notice') {
                    noticeFlowRef.current.seq += 1;
                    var returnToVersion = noticeFlowRef.current.returnToVersion;
                    noticeFlowRef.current.returnToVersion = false;
                    if (returnToVersion && updateState.phase !== '')
                        setModal('version');
                    else {
                        if (!returnToVersion && updateState.phase === 'available' && updateState.latestVersion !== '')
                            rememberDismissedUpdate(updateState.latestVersion);
                        setModal('');
                    }
                }
            }
            function handleAction(restart) {
                if (remote == null)
                    return;
                if (updatingRef.current)
                    return;
                if (restart) {
                    if (!restartArmed) {
                        setRestartArmed(true);
                        if (snapshot.platform !== 'android')
                            setNotice(t('restart.warn'));
                        setTimeout(function () { if (mountedRef.current)
                            setRestartArmed(false); }, 3000);
                        return;
                    }
                    setRestartArmed(false);
                }
                else {
                    if (reloadRef.current)
                        return;
                    reloadRef.current = true;
                }
                setError(null);
                if (restart)
                    setNotice('');
                else
                    setNotice(t('reload.sent'));
                Promise.resolve().then(function () { return restart ? remote.restartHost() : remote.reloadPlugin(); }).then(function (result) {
                    if (!mountedRef.current)
                        return;
                    var value = unwrap(result);
                    if (value != null && value.restarting === true) {
                        if (restart)
                            setNotice(t('restart.sent'));
                        else if (!updatingRef.current) {
                            if (typeof window !== 'undefined' && window.location != null)
                                window.location.reload();
                        }
                        return;
                    }
                    if (value != null && typeof value.reason === 'string' && value.reason !== '')
                        setError(value.reason);
                }).catch(function (cause) {
                    if (mountedRef.current)
                        setError(describeError(cause));
                }).then(function () { if (!restart)
                    reloadRef.current = false; });
            }
            function effectBadge(field) {
                if (effectKeys.indexOf(field.key) < 0)
                    return null;
                return h(UI.Tag, { tone: 'neutral' }, h('span', null, t('field.newSessionEffect')));
            }
            function isSubordinate(field) {
                return field.hideLabel === true || field.noDivider === true;
            }
            function renderHint(field) {
                var parts = [];
                var hint = fieldHintOf(field);
                if (hint != null && String(hint).trim() !== '')
                    parts.push(hint);
                if (conflictKeys.indexOf(field.key) >= 0) {
                    if (parts.length > 0)
                        parts.push('；');
                    parts.push(h('span', { className: 'lyb-hint--warn' }, t('field.remoteOverwritten')));
                }
                if (invalidNumbers[field.key] != null) {
                    if (parts.length > 0)
                        parts.push('；');
                    parts.push(h('span', { className: 'lyb-hint--invalid' }, invalidNumbers[field.key]));
                }
                if (parts.length === 0)
                    return null;
                return h('p', { className: 'lyb-hint' }, parts);
            }
            function renderField(field, trailing) {
                if (!isFieldVisible(field, draft, byKey))
                    return null;
                if ((field.key === 'androidAccessibilityEnabled' || field.key === 'androidAccessibilityService') && (snapshot != null && snapshot.platform !== 'android'))
                    return null;
                if ((field.key === 'agentPreset' || field.key === 'agentPresetGroup') && !(Array.isArray(field.options) && field.options.length > 0))
                    return null;
                var value = draft[field.key];
                var label = fieldLabelOf(field);
                var note = fieldNoteOf(field);
                var overwritten = conflictKeys.indexOf(field.key) >= 0;
                var rowClass = 'lyb-field' + (isSubordinate(field) ? ' lyb-field--nodivider' : '') + (field.dividerBefore === true ? ' lyb-field--divider' : '');
                var head = field.hideLabel === true && note == null && !overwritten && effectKeys.indexOf(field.key) < 0
                    ? null
                    : h('div', { className: 'lyb-field-head' }, h('span', { className: 'lyb-label' }, label), effectBadge(field), note != null ? h('span', { className: 'lyb-label-note' }, note) : null);
                var hintNode = renderHint(field);
                function capsuleOptions(fieldKey, fieldOptions, fieldValue, fieldLabel, changeField, emptyOption) {
                    var targetField = changeField != null ? changeField : field;
                    return h('div', { className: 'lyb-s1', role: 'tablist', 'aria-label': fieldLabel }, h('span', { key: 'indicator', className: 'lyb-tabs-indicator', 'aria-hidden': 'true', ref: function (node) { capsuleIndicatorRefs.current[fieldKey] = node; } }), fieldOptions.map(function (option) {
                        var selected = fieldValue === option;
                        var stored = emptyOption != null && option === emptyOption ? '' : option;
                        return h('button', {
                            key: option, type: 'button', role: 'tab', 'aria-selected': selected,
                            className: 'lyb-s1-tab',
                            ref: function (node) { capsuleButtonRefs.current[fieldKey + ':' + stored] = node; },
                            onClick: function () { onChange(targetField, stored); },
                        }, optionLabel(targetField, option));
                    }));
                }
                var inlineOptions = field.type === 'enum' && Array.isArray(field.options) ? field.options : [];
                if (field.type === 'enum' && (field.asTitle === true || field.capsule === true || inlineOptions.length <= 2)) {
                    return h('div', { className: rowClass, key: field.key }, h('div', { className: 'lyb-field-head lyb-field-head--mode' }, h('span', { className: field.asTitle === true ? 'lyb-sec-title' : 'lyb-label' }, label), effectBadge(field), note != null ? h('span', { className: 'lyb-label-note' }, note) : null, capsuleOptions(field.key, inlineOptions, String(value == null ? '' : value), label)), hintNode);
                }
                var promptModeField = field.modeKey != null ? byKey[field.modeKey] : null;
                if (promptModeField != null && promptModeField.type === 'enum') {
                    var promptModeOptions = Array.isArray(promptModeField.options) ? promptModeField.options : [];
                    var promptModeValue = String(draft[promptModeField.key] == null ? 'paths' : draft[promptModeField.key]);
                    var promptDataKey = promptModeValue === 'scan' && field.scanKey != null ? field.scanKey : field.key;
                    var promptDataField = byKey[promptDataKey] != null ? byKey[promptDataKey] : field;
                    var promptHead = h('div', { className: 'lyb-field-head lyb-field-head--mode' }, h('span', { className: 'lyb-label' }, label), effectBadge(field), note != null ? h('span', { className: 'lyb-label-note' }, note) : null, capsuleOptions(promptModeField.key, promptModeOptions, promptModeValue, label, promptModeField));
                    var promptControl = h('div', { className: 'lyb-control' }, h('textarea', {
                        className: 'lyb-textarea', rows: 2,
                        value: String(draft[promptDataKey] == null ? '' : draft[promptDataKey]),
                        placeholder: fieldPlaceholder(promptDataField),
                        onChange: function (event) { onChange(promptDataField, event.target.value); },
                        'aria-label': label,
                    }));
                    return h('div', { className: rowClass, key: field.key }, promptHead, promptControl, hintNode);
                }
                if (field.readOnly === true) {
                    var shownValue = value;
                    if (field.copyable === true) {
                        var copyText = String(shownValue == null ? '' : shownValue);
                        return h('div', { className: rowClass + ' lyb-field--row', key: field.key }, h('div', { className: 'lyb-session-main' }, h('span', { className: 'lyb-label' }, label), copyText !== ''
                            ? h('span', { className: 'lyb-qbadge lyb-session-pill' }, copyText)
                            : h('span', { className: 'lyb-session-none' }, t('session.none'))), copyText !== ''
                            ? h('button', { type: 'button', className: 'lyb-copy-btn', 'aria-label': label + ' ' + t('session.copyAction'), onClick: function () { copySessionId(copyText); } }, t('session.copyAction'))
                            : null, hintNode);
                    }
                    if (field.countdown === true) {
                        var untilMs = Number(value);
                        var leftSec = Number.isFinite(untilMs) && untilMs > 0 ? Math.max(0, Math.ceil((untilMs - clockNow) / 1000)) : 0;
                        shownValue = Math.floor(leftSec / 60) + ':' + String(leftSec % 60).padStart(2, '0');
                        if (field.chatId != null && field.chatId !== '')
                            shownValue = String(shownValue) + ' ' + String(field.chatId).replace(/^(?:private|group):/, '');
                    }
                    return h('div', { className: rowClass, key: field.key }, head, h('div', { className: 'lyb-control' }, h('input', { className: 'lyb-input', type: 'text', value: String(shownValue == null ? '' : shownValue), disabled: true, 'aria-label': label })), hintNode);
                }
                if (field.type === 'boolean') {
                    return h('div', { className: rowClass + ' lyb-field--row', key: field.key }, h('div', { className: 'lyb-field-text' }, head, hintNode), h(UI.Switch, { checked: value === true, onChange: function (next) { onChange(field, next === true); }, label: label }));
                }
                var control = null;
                if (field.type === 'enum' || (field.type === 'string' && Array.isArray(field.options) && field.options.length > 0)) {
                    var options = Array.isArray(field.options) ? field.options : [];
                    var emptyOption = field.emptyOption;
                    var segmentedValue = String(value == null ? '' : value);
                    if (segmentedValue === '' && typeof emptyOption === 'string' && options.indexOf(emptyOption) >= 0)
                        segmentedValue = emptyOption;
                    control = h('div', { className: 'lyb-control' }, capsuleOptions(field.key, options, segmentedValue, label, undefined, emptyOption));
                }
                else if (field.type === 'secret') {
                    var secretValue = String(value == null ? '' : value);
                    return h('div', { className: 'lyb-field', key: field.key }, h('div', { className: 'lyb-field-head' }, h('span', { className: 'lyb-label' }, label), h(UI.Tag, { tone: 'neutral' }, secretValue !== '' ? t('secret.set') : t('secret.unset'))), h('div', { className: 'lyb-secret-row' }, h('div', { className: 'lyb-control' }, h('input', {
                        className: 'lyb-input', enterKeyHint: 'done',
                        type: field.passwordInput === true ? 'password' : 'text', autoComplete: 'off', spellCheck: false, autoCapitalize: 'off', autoCorrect: 'off',
                        style: field.passwordInput === true ? undefined : { WebkitTextSecurity: 'disc' },
                        value: secretValue,
                        placeholder: fieldPlaceholder(field) ?? t('field.accessToken.placeholder'),
                        'aria-label': label,
                        onChange: function (event) { onChange(field, event.target.value); },
                    })), h('button', { type: 'button', className: 'lyb-inline-btn', disabled: secretValue === '', onClick: function () { onChange(field, ''); } }, t('secret.clear'))), hintNode);
                }
                else if (field.type === 'stringArray') {
                    var shortArray = field.oneLine === true;
                    control = h('div', { className: 'lyb-control' }, h('textarea', {
                        className: 'lyb-textarea' + (shortArray ? ' lyb-textarea--short' : ''), rows: shortArray ? 1 : 2,
                        value: String(value == null ? '' : value), placeholder: fieldPlaceholder(field),
                        onChange: function (event) { onChange(field, event.target.value); },
                        'aria-label': label !== '' ? label : String(field.key),
                    }));
                }
                else if (field.type === 'number') {
                    control = h('div', { className: 'lyb-control' }, h('input', {
                        className: 'lyb-input', inputMode: 'decimal', enterKeyHint: 'done',
                        type: 'text', value: String(value == null ? '' : value),
                        placeholder: fieldPlaceholder(field),
                        onChange: function (event) { onChange(field, event.target.value); },
                        'aria-invalid': invalidNumbers[field.key] != null ? true : undefined,
                        'aria-label': label,
                    }));
                }
                else {
                    var textInput = h('input', {
                        className: 'lyb-input', enterKeyHint: 'done', inputMode: /url/i.test(field.key) ? 'url' : undefined,
                        type: 'text', value: String(value == null ? '' : value),
                        placeholder: fieldPlaceholder(field),
                        onChange: function (event) { onChange(field, event.target.value); },
                        'aria-label': label !== '' ? label : String(field.key),
                    });
                    if (field.workspace === true) {
                        var wsItems = Array.isArray(workspaces.items) ? workspaces.items : [];
                        var wsHasList = workspaces.loaded === true && workspaces.available === true && wsItems.length > 0;
                        var wsOpen = workspaceMenuKey === field.key;
                        var wsHints = [];
                        if (workspaces.loaded === true) {
                            if (workspaces.fetchFailed === true) {
                                wsHints = [t('workspace.fetchFailed'), h('button', { className: 'lyb-link-btn', type: 'button', disabled: workspaces.retryBlocked === true, onClick: function () { if (workspaces.retryBlocked !== true)
                                            refreshWorkspaces(); } }, t('common.retry'))];
                            }
                            else if (workspaces.available !== true || wsItems.length === 0) {
                                wsHints = [t(workspaces.available === true ? 'workspace.emptyAvailable' : 'workspace.emptyUnavailable')];
                            }
                        }
                        control = h('div', { className: 'lyb-ws-wrap', 'data-role': 'workspace-picker' }, h('div', { className: 'lyb-control lyb-ws-input' }, textInput, wsHasList ? h('button', {
                            type: 'button', className: 'lyb-ws-toggle', 'aria-label': t('workspace.pick'), 'aria-expanded': wsOpen,
                            'aria-haspopup': 'listbox', 'aria-controls': wsOpen ? 'ws-menu-' + field.key : undefined,
                            onClick: function () { clearTransient(); setWorkspaceMenuKey(wsOpen ? '' : field.key); },
                        }, chevronNode()) : null), wsOpen && wsHasList ? h('div', { className: 'lyb-ws-menu', id: 'ws-menu-' + field.key, role: 'listbox' }, wsItems.map(function (item) {
                            var path = String(item.path == null ? '' : item.path);
                            return h('button', {
                                type: 'button', role: 'option', 'aria-selected': String(value == null ? '' : value) === path, className: 'lyb-ws-option', key: String(item.id == null ? path : item.id),
                                onClick: function () { clearTransient(); setWorkspaceMenuKey(''); onChange(field, path); },
                            }, path);
                        })) : null);
                        if (wsHints.length > 0) {
                            var wsHint = h('p', { className: 'lyb-hint' }, wsHints);
                            hintNode = hintNode == null ? wsHint : [hintNode, wsHint];
                        }
                    }
                    else {
                        var textControl = h('div', { className: 'lyb-control' }, textInput);
                        control = trailing != null ? h('div', { className: 'lyb-secret-row' }, textControl, trailing) : textControl;
                    }
                }
                return h('div', { className: rowClass, key: field.key }, head, control, hintNode);
            }
            function chevronNode() {
                return h('svg', { className: 'lyb-chev', viewBox: '0 0 16 16', 'aria-hidden': 'true' }, h('path', { d: 'M5.75 3.25 10.5 8l-4.75 4.75', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }));
            }
            function sectionTitleOf(section) {
                return en ? (section.enTitle != null && section.enTitle !== '' ? section.enTitle : section.title) : section.title;
            }
            function sectionSummaryOf(group, section, count) {
                if (group.id === 'general' && section.id === 'initiative') {
                    if (draft.initiativeEnabled !== true)
                        return '关';
                    var parts = ['开'];
                    var hasTarget = false;
                    if (draft.initiativeFollowPrivate === true) {
                        parts.push('跟随私聊');
                        hasTarget = true;
                    }
                    var manualRaw = draft.initiativeChatIds == null ? '' : String(draft.initiativeChatIds).trim();
                    var manualSeen = {};
                    var manualCount = 0;
                    manualRaw.split(/[\n,，;；、､\s]+/).forEach(function (part) {
                        var id = part.trim();
                        if (/^(?:private|group):\d+$/.test(id) && manualSeen[id] !== true) {
                            manualSeen[id] = true;
                            manualCount += 1;
                        }
                    });
                    if (manualCount > 0) {
                        parts.push('手动 ' + manualCount);
                        hasTarget = true;
                    }
                    if (!hasTarget)
                        parts.push('无目标');
                    var rawMin = draft.initiativeCooldownMinMinutes;
                    var rawMax = draft.initiativeCooldownMaxMinutes;
                    if (rawMin != null && rawMin !== '' && rawMax != null && rawMax !== '') {
                        var minM = Number(rawMin);
                        var maxM = Number(rawMax);
                        if (Number.isFinite(minM) && Number.isFinite(maxM))
                            parts.push(minM + '–' + maxM + ' 分');
                    }
                    var rawQS = draft.initiativeQuietStart;
                    var rawQE = draft.initiativeQuietEnd;
                    if (rawQS != null && rawQS !== '' && rawQE != null && rawQE !== '') {
                        var qs = Number(rawQS);
                        var qe = Number(rawQE);
                        if (Number.isFinite(qs) && Number.isFinite(qe))
                            parts.push(qs === qe ? '安静 关' : '安静 ' + qs + '–' + qe + ' 点');
                    }
                    return parts.join(' · ');
                }
                return String(count) + ' 项';
            }
            function copySessionId(text) {
                var done = function () { if (mountedRef.current)
                    setNotice(t('session.copied')); };
                var failed = function () { if (mountedRef.current)
                    setNotice(t('session.copyFailed')); };
                try {
                    if (typeof navigator !== 'undefined' && navigator.clipboard != null && typeof navigator.clipboard.writeText === 'function') {
                        navigator.clipboard.writeText(text).then(done, failed);
                        return;
                    }
                    failed();
                }
                catch {
                    failed();
                }
            }
            function refreshLoginQr() {
                if (remote == null || typeof remote.refreshQqLoginQrcode !== 'function' || loginBusy === true)
                    return;
                setLoginBusy(true);
                loginSeqRef.current += 1;
                Promise.resolve(remote.refreshQqLoginQrcode()).then(function (result) {
                    if (!mountedRef.current)
                        return;
                    var state = unwrap(result);
                    setQqLogin(state);
                    if (state != null)
                        setOnebotConnected(state.connected === true);
                }).catch(function (cause) {
                    if (mountedRef.current)
                        setQqLogin({ ok: false, error: describeError(cause) });
                }).then(function () {
                    loginSeqRef.current += 1;
                    if (mountedRef.current)
                        setLoginBusy(false);
                });
            }
            function refreshLoginState() {
                if (remote == null || typeof remote.getQqLoginState !== 'function')
                    return;
                Promise.resolve(remote.getQqLoginState()).then(function (result) {
                    if (!mountedRef.current)
                        return;
                    var state = unwrap(result);
                    setQqLogin(state);
                    if (state != null)
                        setOnebotConnected(state.connected === true);
                    setError(null);
                    setNotice(format(t('login.refreshInfo'), {
                        entryActive: snapshot != null && snapshot.entryActive === true,
                        connected: state != null && state.connected === true,
                        ok: state != null && state.ok === true,
                        configured: state != null && state.configured === true,
                        isLogin: state != null && state.isLogin === true,
                    }));
                }).catch(function (cause) {
                    if (mountedRef.current)
                        setQqLogin({ ok: false, error: describeError(cause) });
                });
            }
            function openWebui() {
                var ready = snapshot != null && typeof snapshot.webuiLoginUrl === 'string' ? snapshot.webuiLoginUrl : '';
                if (ready !== '')
                    window.open(ready, '_blank', 'noopener,noreferrer');
            }
            function openRepository() {
                if (typeof window !== 'undefined' && window != null && typeof window.open === 'function')
                    window.open(REPOSITORY_URL, '_blank', 'noopener,noreferrer');
            }
            function openQQGroup() {
                var canOpen = typeof window !== 'undefined' && window != null && typeof window.open === 'function';
                var platform = snapshot != null && typeof snapshot.platform === 'string' ? snapshot.platform : '';
                if (platform !== '' && platform !== 'android') {
                    var openFallback = function () {
                        if (canOpen)
                            window.open(QQ_GROUP_FALLBACK_URL, '_blank', 'noopener,noreferrer');
                    };
                    if (remote != null && typeof remote.openQqGroup === 'function') {
                        Promise.resolve(remote.openQqGroup()).then(function (result) {
                            var value = unwrap(result);
                            if (value == null || value.ok !== true)
                                openFallback();
                        }).catch(openFallback);
                        return;
                    }
                    openFallback();
                    return;
                }
                if (canOpen)
                    window.open(QQ_GROUP_SCHEME, '_blank', 'noopener,noreferrer');
                var fallback = setTimeout(function () {
                    if (typeof document !== 'undefined' && document != null && document.hidden === true)
                        return;
                    if (typeof window !== 'undefined' && window != null && typeof window.open === 'function')
                        window.open(QQ_GROUP_FALLBACK_URL, '_blank', 'noopener,noreferrer');
                }, 1200);
                if (typeof document !== 'undefined' && document != null && typeof document.addEventListener === 'function') {
                    var onVisibility = function () {
                        if (document.hidden === true) {
                            clearTimeout(fallback);
                            document.removeEventListener('visibilitychange', onVisibility);
                        }
                    };
                    document.addEventListener('visibilitychange', onVisibility);
                }
            }
            function renderLoginCard() {
                var state = qqLogin;
                var online = state != null && state.ok === true && state.isLogin === true;
                var statusText = t('login.scanHint');
                if (state != null && state.ok === true && state.loginPhase === 'qrcode_scanned')
                    statusText = t('login.scanned');
                else if (state != null && state.ok === true && state.loginPhase === 'initializing')
                    statusText = t('login.initializing');
                else if (state != null && state.ok === true && state.loginPhase === 'reconnecting')
                    statusText = t('login.reconnecting');
                var errorText = state != null && state.ok !== true ? String(state.error ?? '')
                    : state != null && state.loginError ? String(state.loginError)
                        : state != null && state.qrError ? String(state.qrError) : '';
                var qr = state != null && state.qr != null && typeof state.qr.size === 'number' && Array.isArray(state.qr.cells) ? state.qr : null;
                var needQrScan = state != null && state.ok === true && state.isLogin !== true
                    && state.loginPhase !== 'qrcode_scanned' && state.loginPhase !== 'initializing' && state.loginPhase !== 'reconnecting';
                var nodes = [];
                var openBtn = h('button', { type: 'button', className: 'lyb-inline-btn', onClick: openWebui }, t('login.open'));
                nodes.push(renderField(byKey['napcatUrl'], openBtn), renderField(byKey['napcatToken']));
                if (!online && (needQrScan || errorText)) {
                    var qrNode = null;
                    if (needQrScan && qr != null) {
                        qrNode = h('div', {
                            className: 'lyb-qr', role: 'img', 'aria-label': t('login.qrAria'),
                            style: { gridTemplateColumns: 'repeat(' + qr.size + ',1fr)', gridTemplateRows: 'repeat(' + qr.size + ',1fr)' },
                        }, qr.cells.map(function (black, index) { return h('i', { key: index, style: { background: black === 1 ? '#0c0c0e' : '#fff' } }); }));
                    }
                    else if (needQrScan) {
                        statusText = t('login.qrMissing');
                    }
                    nodes.push(h('div', { className: 'lyb-qr-wrap', key: 'qq-qr' }, qrNode, errorText !== '' ? h('p', { className: 'lyb-hint lyb-hint--warn' }, errorText) : h('p', { className: 'lyb-qr-status' }, statusText), needQrScan ? h('button', { type: 'button', className: 'lyb-inline-btn', disabled: loginBusy, onClick: refreshLoginQr }, t('login.refreshQr')) : null));
                }
                return nodes;
            }
            function patchBiliCookie(patch) {
                setBiliCookie(function (prev) { return Object.assign({}, prev, patch); });
            }
            function saveBiliCookie() {
                if (biliCookie.busy === true || remote == null || typeof remote.saveBiliCookie !== 'function')
                    return;
                patchBiliCookie({ busy: true, error: '' });
                Promise.resolve(remote.saveBiliCookie(biliCookie.text)).then(function (result) {
                    setBiliState(unwrap(result));
                    setBiliCookie({ open: false, text: '', busy: false, refreshing: false, error: '' });
                }).catch(function (cause) {
                    patchBiliCookie({ busy: false, error: describeError(cause) });
                });
            }
            function logoutBili() {
                if (biliCookie.busy === true || remote == null || typeof remote.logoutBili !== 'function')
                    return;
                if (!biliLogoutArmed) {
                    setBiliLogoutArmed(true);
                    setTimeout(function () { if (mountedRef.current)
                        setBiliLogoutArmed(false); }, 3000);
                    return;
                }
                setBiliLogoutArmed(false);
                patchBiliCookie({ busy: true, error: '' });
                Promise.resolve(remote.logoutBili()).then(function (result) {
                    setBiliState(unwrap(result));
                    setBiliCookie({ open: false, text: '', busy: false, refreshing: false, error: '' });
                }).catch(function (cause) {
                    patchBiliCookie({ busy: false, error: describeError(cause) });
                });
            }
            function refreshBiliQr() {
                if (biliCookie.refreshing === true || remote == null || typeof remote.refreshBiliQrcode !== 'function')
                    return;
                patchBiliCookie({ refreshing: true, error: '' });
                Promise.resolve(remote.refreshBiliQrcode()).then(function (result) {
                    setBiliState(unwrap(result));
                    patchBiliCookie({ refreshing: false });
                }).catch(function (cause) {
                    patchBiliCookie({ refreshing: false, error: describeError(cause) });
                });
            }
            function patchTiebaCookie(patch) {
                setTiebaCookie(function (prev) { return Object.assign({}, prev, patch); });
            }
            function saveTiebaCookie() {
                if (tiebaCookie.busy === true || remote == null || typeof remote.saveTiebaCookie !== 'function')
                    return;
                patchTiebaCookie({ busy: true, error: '' });
                Promise.resolve(remote.saveTiebaCookie(tiebaCookie.text)).then(function (result) {
                    setTiebaState(unwrap(result));
                    setTiebaCookie({ text: '', busy: false, error: '' });
                }).catch(function (cause) {
                    patchTiebaCookie({ busy: false, error: describeError(cause) });
                });
            }
            function logoutTieba() {
                if (tiebaCookie.busy === true || remote == null || typeof remote.logoutTieba !== 'function')
                    return;
                if (!tiebaLogoutArmed) {
                    setTiebaLogoutArmed(true);
                    setTimeout(function () { if (mountedRef.current)
                        setTiebaLogoutArmed(false); }, 3000);
                    return;
                }
                setTiebaLogoutArmed(false);
                patchTiebaCookie({ busy: true, error: '' });
                Promise.resolve(remote.logoutTieba()).then(function (result) {
                    setTiebaState(unwrap(result));
                    setTiebaCookie({ text: '', busy: false, error: '' });
                }).catch(function (cause) {
                    patchTiebaCookie({ busy: false, error: describeError(cause) });
                });
            }
            function platformBadge(loggedIn, text, key) {
                return h('div', { className: 'lyb-badges' }, h('span', { className: 'lyb-qbadge lyb-qbadge--click' + (loggedIn ? ' on' : ''), key: key }, h('i', null), text));
            }
            function platformLogoutButton(busy, onLogout, busyLabel, label, key, armed, confirmLabel) {
                return h('div', { className: 'lyb-platform-btns', key: key }, h(UI.Button, {
                    className: 'lyb-restart-btn', variant: 'outline', size: 'sm', disabled: busy,
                    onClick: onLogout,
                }, busy ? busyLabel : (armed === true ? (confirmLabel ?? label) : label)));
            }
            function platformCardShell(group, section, badges, body, extraHead) {
                var openKey = group.id + ':' + section.id;
                var expanded = sectionOpen[openKey] === true;
                return h('section', { className: 'lyb-sec' + (expanded ? ' open' : ''), key: 'sec-' + section.id, 'data-section': section.id }, h('button', {
                    type: 'button', className: 'lyb-sec-head', 'aria-expanded': expanded,
                    onClick: function () {
                        setSectionOpen(function (prev) {
                            var next = Object.assign({}, prev);
                            next[openKey] = prev[openKey] !== true;
                            return next;
                        });
                    },
                }, h('span', { className: 'lyb-sec-title' }, sectionTitleOf(section)), extraHead == null ? null : extraHead, badges, chevronNode()), h('div', { className: 'lyb-sec-body' }, body));
            }
            function renderBiliCard(group, section) {
                var state = biliState;
                var loggedIn = state != null && state.loggedIn === true;
                var qr = state != null && state.qr != null && typeof state.qr.size === 'number' && Array.isArray(state.qr.cells) ? state.qr : null;
                var statusText = t('bili.checking');
                if (state != null && state.ok !== true)
                    statusText = String(state.error != null ? state.error : t('bili.unknown'));
                else if (state != null && loggedIn)
                    statusText = t('bili.badge.loggedIn');
                else if (state != null && state.loginPhase === 'scanned')
                    statusText = t('bili.scanned');
                else if (state != null && state.loginPhase === 'expired')
                    statusText = t('bili.expired');
                else if (state != null && state.loginPhase === 'waiting')
                    statusText = t('bili.waiting');
                else if (state != null && state.ok === true)
                    statusText = t('bili.unknown');
                var qrNode = null;
                if (!loggedIn && qr != null) {
                    qrNode = h('div', {
                        className: 'lyb-qr', role: 'img', 'aria-label': t('bili.qrAria'),
                        style: { gridTemplateColumns: 'repeat(' + qr.size + ',1fr)', gridTemplateRows: 'repeat(' + qr.size + ',1fr)' },
                    }, qr.cells.map(function (black, index) { return h('i', { key: index, style: { background: black === 1 ? '#0c0c0e' : '#fff' } }); }));
                }
                var badges = platformBadge(loggedIn, loggedIn ? t('bili.badge.loggedIn') : t('bili.badge.notLoggedIn'), 'bili-badge');
                var body = [];
                if (state != null && state.toolConflict === true) {
                    body.push(h('p', { className: 'lyb-hint lyb-hint--warn', key: 'bili-conflict' }, t('bili.toolConflictHint')));
                }
                if (!loggedIn) {
                    if (biliCookie.open === true) {
                        body.push(h('div', { className: 'lyb-platform-cookie', key: 'bili-cookie' }, h('textarea', {
                            className: 'lyb-textarea', rows: 3, placeholder: t('bili.cookie.placeholder'),
                            'aria-label': t('bili.cookie.placeholder'), value: biliCookie.text,
                            onChange: function (event) { patchBiliCookie({ text: event.target.value, error: '' }); },
                        }), h('div', { className: 'lyb-platform-cookie-btns' }, h('button', {
                            type: 'button', className: 'lyb-inline-btn', disabled: biliCookie.busy === true || String(biliCookie.text).trim() === '',
                            onClick: saveBiliCookie,
                        }, biliCookie.busy === true ? t('bili.cookie.saving') : t('bili.cookie.save')), h('button', {
                            type: 'button', className: 'lyb-inline-btn', disabled: biliCookie.busy === true,
                            onClick: function () { patchBiliCookie({ open: false }); },
                        }, t('bili.cookie.back'))), biliCookie.error !== '' ? h('p', { className: 'lyb-hint lyb-hint--warn' }, biliCookie.error) : null));
                    }
                    else {
                        body.push(h('div', { className: 'lyb-qr-wrap' + (qrNode == null ? ' lyb-qr-wrap--loading' : ''), key: 'bili-qr' }, qrNode, h('p', { className: 'lyb-qr-status' }, state == null ? spinNode() : null, state == null ? t('bili.checking') : statusText)));
                        body.push(h('div', { className: 'lyb-platform-btns', key: 'bili-login-btns' }, h('button', {
                            type: 'button', className: 'lyb-inline-btn', disabled: biliCookie.refreshing === true,
                            onClick: refreshBiliQr,
                        }, t('bili.refresh')), h('button', {
                            type: 'button', className: 'lyb-inline-btn',
                            onClick: function () { patchBiliCookie({ open: true }); },
                        }, t('bili.cookie.open'))));
                        if (biliCookie.error !== '')
                            body.push(h('p', { className: 'lyb-hint lyb-hint--warn' }, biliCookie.error));
                    }
                }
                else {
                    body.push(platformLogoutButton(biliCookie.busy === true, logoutBili, t('bili.loggingOut'), t('bili.logout'), 'bili-logout', biliLogoutArmed === true, t('bili.logoutConfirm')));
                    if (biliCookie.error !== '')
                        body.push(h('p', { className: 'lyb-hint lyb-hint--warn' }, biliCookie.error));
                }
                var biliToggleFields = group.fields.filter(function (field) {
                    return field.key === 'biliToolsEnabled' || field.key.indexOf('biliTool') === 0;
                });
                for (var bi = 0; bi < biliToggleFields.length; bi += 1) {
                    var biliToggleNode = renderField(biliToggleFields[bi]);
                    if (biliToggleNode != null)
                        body.push(biliToggleNode);
                }
                return platformCardShell(group, section, badges, body, state != null && state.toolConflict === true ? h(UI.Tag, { tone: 'warning', key: 'bili-conflict' }, t('bili.toolConflict')) : null);
            }
            function renderTiebaCard(group, section) {
                var state = tiebaState;
                var loggedIn = state != null && state.loggedIn === true;
                var badges = platformBadge(loggedIn, loggedIn ? t('tieba.badge.loggedIn') : t('tieba.badge.notLoggedIn'), 'tieba-badge');
                var body = [];
                if (state == null)
                    body.push(h('p', { className: 'lyb-qr-status', key: 'tieba-checking' }, spinNode(), t('tieba.checking')));
                if (state != null && state.error != null && String(state.error) !== '') {
                    body.push(h('p', { className: 'lyb-hint lyb-hint--warn', key: 'tieba-state-error' }, String(state.error)));
                }
                if (!loggedIn) {
                    body.push(h('div', { className: 'lyb-platform-cookie', key: 'tieba-cookie' }, h('textarea', {
                        className: 'lyb-textarea', rows: 3, placeholder: t('tieba.cookie.placeholder'),
                        'aria-label': t('tieba.cookie.placeholder'), value: tiebaCookie.text,
                        onChange: function (event) { patchTiebaCookie({ text: event.target.value, error: '' }); },
                    }), h('div', { className: 'lyb-platform-cookie-btns' }, h('button', {
                        type: 'button', className: 'lyb-inline-btn', disabled: tiebaCookie.busy === true || String(tiebaCookie.text).trim() === '',
                        onClick: saveTiebaCookie,
                    }, tiebaCookie.busy === true ? t('tieba.cookie.saving') : t('tieba.cookie.save')))));
                    if (tiebaCookie.error !== '')
                        body.push(h('p', { className: 'lyb-hint lyb-hint--warn', key: 'tieba-cookie-error' }, tiebaCookie.error));
                }
                else {
                    body.push(platformLogoutButton(tiebaCookie.busy === true, logoutTieba, t('tieba.loggingOut'), t('tieba.logout'), 'tieba-logout', tiebaLogoutArmed === true, t('tieba.logoutConfirm')));
                    if (tiebaCookie.error !== '')
                        body.push(h('p', { className: 'lyb-hint lyb-hint--warn', key: 'tieba-cookie-error' }, tiebaCookie.error));
                }
                var tiebaToggleFields = group.fields.filter(function (field) {
                    return field.key === 'tiebaToolsEnabled' || field.key.indexOf('tiebaTool') === 0;
                });
                for (var ti = 0; ti < tiebaToggleFields.length; ti += 1) {
                    var tiebaToggleNode = renderField(tiebaToggleFields[ti]);
                    if (tiebaToggleNode != null)
                        body.push(tiebaToggleNode);
                }
                return platformCardShell(group, section, badges, body);
            }
            function booleanCapsule(field, checked, fieldLabel) {
                return h('div', { className: 'lyb-s1', role: 'tablist', 'aria-label': fieldLabel }, h('span', { key: 'indicator', className: 'lyb-tabs-indicator', 'aria-hidden': 'true', ref: function (node) { capsuleIndicatorRefs.current[field.key] = node; } }), [true, false].map(function (option) {
                    return h('button', {
                        key: String(option), type: 'button', role: 'tab', 'aria-selected': checked === option,
                        className: 'lyb-s1-tab',
                        ref: function (node) { capsuleButtonRefs.current[field.key + ':' + String(option)] = node; },
                        onClick: function () { onChange(field, option); },
                    }, optionLabel(field, String(option)));
                }));
            }
            function renderGroup(group) {
                var nodes = [];
                var indexByKey = {};
                var capsuleKeys = {};
                if (group.sections != null)
                    for (var capsuleSection of group.sections)
                        if (capsuleSection.capsuleKey != null)
                            capsuleKeys[capsuleSection.capsuleKey] = true;
                var hiddenKeys = {};
                for (var metaField of group.fields) {
                    if (metaField.modeKey != null)
                        hiddenKeys[metaField.modeKey] = true;
                    if (metaField.scanKey != null)
                        hiddenKeys[metaField.scanKey] = true;
                }
                if (group.noticeExtraKeys != null)
                    for (var noticeKey of group.noticeExtraKeys)
                        hiddenKeys[noticeKey] = true;
                for (var i = 0; i < group.fields.length;) {
                    var current = group.fields[i];
                    var next = i + 1 < group.fields.length ? group.fields[i + 1] : null;
                    if (hiddenKeys[current.key] === true) {
                        i += 1;
                        continue;
                    }
                    if (current.key === 'biliToolsEnabled' || current.key.indexOf('biliTool') === 0 || current.key === 'tiebaToolsEnabled' || current.key.indexOf('tiebaTool') === 0) {
                        i += 1;
                        continue;
                    }
                    if (capsuleKeys[current.key] === true) {
                        indexByKey[current.key] = nodes.length;
                        nodes.push(h(React.Fragment, { key: 'capsule-anchor-' + current.key }));
                        i += 1;
                        continue;
                    }
                    if (group.id === 'connection' && (current.key === 'napcatUrl' || current.key === 'napcatToken')) {
                        i += 1;
                        continue;
                    }
                    var connectionRefresh = group.id === 'connection' && (current.key === 'url' || current.key === 'reverseUrl')
                        ? h('button', { type: 'button', className: 'lyb-inline-btn', onClick: refreshLoginState }, t('login.refresh'))
                        : undefined;
                    var firstNode = renderField(current, connectionRefresh);
                    var secondNode = next != null ? renderField(next) : null;
                    if (firstNode != null && secondNode != null && next != null && current.pair === true && next.pair === true) {
                        var pairNode = h('div', {
                            className: 'lyb-pair' + (isSubordinate(current) || isSubordinate(next) ? ' lyb-field--nodivider' : '') + (current.dividerBefore === true ? ' lyb-field--divider' : ''),
                            key: 'pair-' + current.key,
                        }, firstNode, secondNode);
                        indexByKey[current.key] = nodes.length;
                        indexByKey[next.key] = nodes.length;
                        nodes.push(pairNode);
                        i += 2;
                        continue;
                    }
                    if (firstNode != null) {
                        indexByKey[current.key] = nodes.length;
                        if (Array.isArray(firstNode))
                            nodes.push(h(React.Fragment, { key: 'frag-' + current.key }, firstNode));
                        else
                            nodes.push(firstNode);
                    }
                    i += 1;
                }
                var noticeSectionRows = [];
                var noticeSectionCount = 0;
                if (group.notices === true) {
                    for (const noticeMeta of meta.notices) {
                        const stateKey = 'notices.' + noticeMeta.key;
                        const state = draft[stateKey] != null ? draft[stateKey] : { on: true, text: noticeMeta.def };
                        const on = state.on === true;
                        const nLabel = noticeLabel(noticeMeta);
                        const setState = function (patch) {
                            onNoticeChange(stateKey, function (cur) {
                                var base = cur != null && typeof cur === 'object' ? cur : { on: true, text: noticeMeta.def };
                                return Object.assign({}, base, patch);
                            });
                        };
                        noticeSectionRows.push(h('div', { className: 'lyb-field lyb-field--row', key: 'nt-' + noticeMeta.key }, h('div', { className: 'lyb-field-text' }, h('div', { className: 'lyb-field-head' }, h('span', { className: 'lyb-label' }, nLabel), (!en && noticeMeta.labelNote != null) ? h('span', { className: 'lyb-label-note' }, noticeMeta.labelNote) : null)), h(UI.Switch, { checked: on, label: nLabel, onChange: function () { setState({ on: !on }); } })));
                        if (on) {
                            noticeSectionRows.push(h('div', { className: 'lyb-field lyb-field--nodivider', key: 'ntx-' + noticeMeta.key }, h('textarea', {
                                className: 'lyb-textarea lyb-textarea--short', rows: 1,
                                value: String(state.text == null ? '' : state.text), placeholder: noticeMeta.def,
                                onChange: function (event) { setState({ text: event.target.value }); },
                                'aria-label': format(t('notice.textAria'), { label: nLabel }),
                            })));
                        }
                        noticeSectionCount += 1;
                    }
                    for (const extraKey of (group.noticeExtraKeys != null ? group.noticeExtraKeys : [])) {
                        var extraNoticeNode = renderField(byKey[extraKey]);
                        if (extraNoticeNode != null) {
                            noticeSectionRows.push(extraNoticeNode);
                            noticeSectionCount += 1;
                        }
                    }
                }
                if (group.notices === true && noticeSectionRows.length > 0) {
                    var noticesOpenKey = group.id + ':notices';
                    var noticesExpanded = sectionOpen[noticesOpenKey] === true;
                    nodes.unshift(h('section', { className: 'lyb-sec' + (noticesExpanded ? ' open' : ''), key: 'sec-notices', 'data-section': 'notices' }, h('button', {
                        type: 'button', className: 'lyb-sec-head', 'aria-expanded': noticesExpanded,
                        onClick: function () {
                            setSectionOpen(function (prev) {
                                var next = Object.assign({}, prev);
                                next[noticesOpenKey] = prev[noticesOpenKey] !== true;
                                return next;
                            });
                        },
                    }, h('span', { className: 'lyb-sec-title' }, t('notices.title')), h('span', { className: 'lyb-sec-sum' }, format(t('notices.summary'), { count: noticeSectionCount })), chevronNode()), h('div', { className: 'lyb-sec-body' }, noticeSectionRows)));
                }
                if (group.sections != null && group.sections.length > 0) {
                    var arranged = [];
                    var sectionOfNode = [];
                    for (var si = 0; si < group.sections.length; si++) {
                        var section = group.sections[si];
                        for (var sectionKey0 of section.keys) {
                            var idx0 = indexByKey[sectionKey0];
                            if (idx0 != null && sectionOfNode[idx0] === undefined)
                                sectionOfNode[idx0] = section;
                        }
                    }
                    var renderedSections = new Set();
                    for (var ni = 0; ni < nodes.length; ni++) {
                        var targetSection = sectionOfNode[ni];
                        if (targetSection === undefined) {
                            arranged.push(nodes[ni]);
                            continue;
                        }
                        if (renderedSections.has(targetSection))
                            continue;
                        renderedSections.add(targetSection);
                        var capsuleKey = targetSection.capsuleKey;
                        var sectionItems = function (keys) {
                            var items = [];
                            for (var key of keys) {
                                if (key === capsuleKey)
                                    continue;
                                var idx = indexByKey[key];
                                if (idx == null)
                                    continue;
                                var node = nodes[idx];
                                if (node == null || items.indexOf(node) >= 0)
                                    continue;
                                items.push(node);
                            }
                            return items;
                        };
                        if (targetSection.modeGroups != null) {
                            var modeKeys = toolPermMode === 'global' ? targetSection.modeGroups.global : targetSection.modeGroups.restricted;
                            var modeItems = sectionItems(modeKeys);
                            arranged.push(h('section', { className: 'lyb-sec', key: 'sec-' + targetSection.id, 'data-section': targetSection.id }, h('div', { className: 'lyb-subgroup-row lyb-toolperm-head' }, h('h4', { className: 'lyb-subgroup-title' }, sectionTitleOf(targetSection)), h('div', { className: 'lyb-s1', role: 'tablist', 'aria-label': sectionTitleOf(targetSection) }, h('span', { key: 'indicator', className: 'lyb-tabs-indicator', 'aria-hidden': 'true', ref: function (node) { capsuleIndicatorRefs.current.__toolPermMode = node; } }), [
                                { value: 'restricted', label: t('tools.restricted') },
                                { value: 'global', label: t('tools.global') },
                            ].map(function (option) {
                                return h('button', {
                                    key: option.value, type: 'button', role: 'tab', 'aria-selected': toolPermMode === option.value,
                                    className: 'lyb-s1-tab',
                                    ref: function (node) { capsuleButtonRefs.current['__toolPermMode:' + option.value] = node; },
                                    onClick: function () { setToolPermMode(option.value); },
                                }, option.label);
                            }))), h('p', { className: 'lyb-hint' }, t(toolPermMode === 'global' ? 'tools.globalHint' : 'tools.restrictedHint')), modeItems));
                            continue;
                        }
                        var items = sectionItems(targetSection.keys);
                        if (items.length === 0 && targetSection.capsuleKey == null)
                            continue;
                        if (targetSection.collapsible === true) {
                            var openKey = group.id + ':' + targetSection.id;
                            var expanded = sectionOpen[openKey] === true;
                            var collapsibleCapsule = targetSection.capsuleKey != null ? byKey[targetSection.capsuleKey] : undefined;
                            var secHead = h('button', {
                                type: 'button', className: 'lyb-sec-head', 'aria-expanded': expanded,
                                onClick: function (key) {
                                    return function () {
                                        setSectionOpen(function (prev) {
                                            var next = Object.assign({}, prev);
                                            var cur = prev[key] === true;
                                            next[key] = !cur;
                                            return next;
                                        });
                                    };
                                }(openKey),
                            }, h('span', { className: 'lyb-sec-title' }, sectionTitleOf(targetSection)), h('span', { className: 'lyb-sec-sum' }, sectionSummaryOf(group, targetSection, items.length)), chevronNode());
                            arranged.push(h('section', { className: 'lyb-sec' + (expanded ? ' open' : ''), key: 'sec-' + targetSection.id, 'data-section': targetSection.id }, collapsibleCapsule != null
                                ? h('div', { className: 'lyb-sec-head-row' }, secHead, booleanCapsule(collapsibleCapsule, draft[collapsibleCapsule.key] === true, sectionTitleOf(targetSection)))
                                : secHead, h('div', { className: 'lyb-sec-body' }, items)));
                        }
                        else if (targetSection.capsuleKey != null) {
                            var capsuleField = byKey[targetSection.capsuleKey];
                            arranged.push(h('div', { className: 'lyb-subgroup-row', key: 'sec-' + targetSection.id }, h('h4', { className: 'lyb-subgroup-title' }, sectionTitleOf(targetSection)), capsuleField != null ? booleanCapsule(capsuleField, draft[capsuleField.key] === true, sectionTitleOf(targetSection)) : null));
                            for (var capsuleItem of items)
                                arranged.push(capsuleItem);
                        }
                        else {
                            arranged.push(h('h4', { className: 'lyb-subgroup-title', key: 'sec-' + targetSection.id }, sectionTitleOf(targetSection)));
                            for (var item of items)
                                arranged.push(item);
                        }
                    }
                    nodes = arranged;
                }
                if (group.id === 'connection') {
                    var loginAt = indexByKey['allowPrivateHosts'] != null ? indexByKey['allowPrivateHosts'] : nodes.length;
                    nodes = nodes.slice(0, loginAt).concat([renderLoginCard()], nodes.slice(loginAt));
                }
                var platformCards = [];
                if (group.sections != null) {
                    for (var platformSection of group.sections) {
                        if (platformSection.id === 'bili')
                            platformCards.push(renderBiliCard(group, platformSection));
                        else if (platformSection.id === 'tieba')
                            platformCards.push(renderTiebaCard(group, platformSection));
                    }
                }
                if (platformCards.length > 0)
                    nodes = platformCards.concat(nodes);
                var desc = groupDesc(group);
                var children = [];
                if (group.headerless !== true) {
                    children.push(h('div', { className: 'lyb-group-head', key: 'head' }, h('h3', { className: 'lyb-group-title' }, groupTitle(group)), desc != null ? h('p', { className: 'lyb-group-desc' }, desc) : null));
                }
                return h('section', { className: 'lyb-group' + (group.headerless === true ? ' lyb-group--headerless' : ''), 'data-group': group.id, key: group.id }, children, nodes);
            }
            var tabs = meta.groups.map(function (group) { return { value: group.id, label: groupTitle(group) }; });
            var activeGroup = meta.groups.find(function (group) { return group.id === activeTab; });
            var qqOnline = qqLogin != null && qqLogin.ok === true && qqLogin.isLogin === true;
            var qqBadgeText = qqOnline ? t('login.on') : qqLogin == null ? t('login.checking') : qqLogin.configured === false ? t('login.unconfigured') : t('login.off');
            var onebotOn = onebotConnected === true;
            var onebotBadgeText = onebotConnected == null ? t('login.onebotChecking') : onebotOn ? t('login.onebotOn') : t('login.onebotOff');
            var displayVersion = currentPluginVersion();
            var headRow = h('div', { className: 'lyb-head' }, h('div', { className: 'lyb-head-row' }, h('div', { className: 'lyb-title-row' }, h('span', { className: 'lyb-title-icon', onClick: function () { openRepository(); } }, h(SettingsSectionIcon, { size: 20 })), h('h2', { className: 'lyb-title lyb-title--click', onClick: function () { handleAction(false); } }, t('settings.title'))), snapshot.entryActive === true ? null : h('span', { className: 'lyb-status-warn' }, t('effect.entryInactive')), h('div', { className: 'lyb-badges' }, h('span', { className: 'lyb-qbadge lyb-qbadge--click' + (qqOnline ? ' on' : ''), onClick: openWebui }, h('i', null), qqBadgeText), h('span', { className: 'lyb-qbadge lyb-qbadge--click' + (onebotOn ? ' on' : '') }, h('i', null), onebotBadgeText), displayVersion !== '' ? h('span', {
                className: 'lyb-qbadge on lyb-qbadge--click' + (updateState.phase === 'available' || updateState.phase === 'updating' || updateState.phase === 'update-failed' ? ' lyb-qbadge--update' : ''),
                onClick: function () { openVersionDialog(); },
            }, displayVersion) : null)), h('div', { className: 'lyb-head-actions' }, dirtyCount > 0
                ? h(UI.Tag, { tone: 'warning' }, format(t('save.dirtyBadge'), { count: dirtyCount }))
                : restartPending ? h(UI.Tag, { tone: 'warning' }, t('update.restartPending')) : null, h(UI.Button, { className: 'lyb-restart-btn', variant: 'outline', size: 'sm', onClick: function () { handleAction(true); } }, restartArmed ? t('settings.restartConfirm') : t('settings.restartEngine')), h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { setModal('reset'); } }, t('settings.reset')), h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { setError(null); setNotice(''); void loadSnapshot(); } }, t('settings.reload')), h(UI.Button, {
                variant: 'primary', size: 'sm', disabled: dirtyCount === 0 || invalidCount > 0,
                onClick: function () { save(); },
            }, t('save.submit'))), h('div', { className: 'lyb-head-row lyb-tabs-row' }, h('div', { className: 'lyb-tabs', role: 'tablist', 'aria-label': t('settings.groupsLabel') }, h('span', { key: 'indicator', className: 'lyb-tabs-indicator', 'aria-hidden': 'true', ref: tabIndicatorRef }), tabs.map(function (item) {
                return h('button', {
                    key: item.value, type: 'button', role: 'tab', 'aria-selected': item.value === activeTab,
                    className: 'lyb-tab',
                    ref: function (node) { tabButtonRefs.current[item.value] = node; },
                    onClick: function () { setActiveTab(item.value); },
                }, item.label);
            }))), (error != null || notice !== '')
                ? h(UI.Toast, {
                    icon: error != null && hostPrimitives.IconCloseCircleFillRegular != null
                        ? h('span', { style: { display: 'flex', color: 'var(--dsw-alias-state-error-primary,#ec1313)' } }, h(hostPrimitives.IconCloseCircleFillRegular))
                        : error == null && (notice === t('restart.sent') || notice === t('reload.sent'))
                            ? spinNode()
                            : error == null && notice === t('restart.warn') && hostPrimitives.IconWarningTriangleOutlineRegular != null
                                ? h(hostPrimitives.IconWarningTriangleOutlineRegular)
                                : undefined,
                    text: error != null
                        ? h('span', { style: { display: 'block', color: 'var(--dsw-alias-state-error-primary,#ec1313)', fontSize: '12px', lineHeight: '18px' } }, error)
                        : notice === t('restart.warn')
                            ? h('span', { style: { color: 'var(--dsw-alias-state-warn-label,#dd8629)' } }, notice)
                            : (notice === t('restart.sent') || notice === t('reload.sent'))
                                ? h('span', { style: { color: 'var(--dsw-alias-state-business-primary)' } }, notice)
                                : notice.indexOf('\n') >= 0
                                    ? h('span', { style: { whiteSpace: 'pre-line' } }, notice)
                                    : notice !== ''
                                        ? h('span', { style: { color: 'var(--dsw-alias-state-success-primary,#2bb673)' } }, notice)
                                        : notice,
                    tone: error == null && notice !== t('restart.sent') && notice !== t('reload.sent') && notice !== t('restart.warn') && notice.indexOf('\n') < 0 ? 'success' : undefined,
                    holdMs: notice === t('restart.sent') || notice === t('reload.sent') ? 6000 : TOAST_AUTO_DISMISS_MS,
                    onDone: function () { if (mountedRef.current) {
                        setError(null);
                        setNotice('');
                    } },
                })
                : null);
            var resetPreview = modal === 'reset' ? resetPlan() : null;
            var resetPreviewCount = resetPreview == null ? 0 : Object.keys(resetPreview.patch).length;
            var modalNode = null;
            if (modal === 'notice') {
                var noticeActions = [];
                noticeActions.push(h('span', { className: 'lyb-notice-feedback' }, h('span', { className: 'lyb-notice-link', role: 'button', onClick: openRepository }, t('notice.githubFeedback')), h('span', { className: 'lyb-notice-sep' }, '·'), h('span', { className: 'lyb-notice-link', role: 'button', onClick: openQQGroup }, format(t('notice.qqGroup'), { group: '1101635930' }))));
                if (announcement.phase === 'error')
                    noticeActions.push(h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { loadAnnouncement(); } }, t('notice.retry')));
                if (updateState.phase === 'available' && updateState.latestVersion !== '') {
                    noticeActions.push(h(UI.Button, { variant: 'primary', size: 'sm', onClick: function () { runUpdate(); } }, t('update.action')));
                }
                noticeActions.push(h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { requestCloseModal(); } }, t('notice.close')));
                var noticeUpdateMode = updateState.phase === 'available' && updateState.latestVersion !== '';
                var noticeBody = null;
                if (announcement.phase === 'loading') {
                    noticeBody = h('div', { className: 'lyb-notice-status' }, h('p', { className: 'lyb-modal-text lyb-modal-text--center' }, spinNode()));
                }
                else if (announcement.phase === 'error') {
                    noticeBody = h('div', { className: 'lyb-notice-status' }, h('p', { className: 'lyb-modal-text lyb-modal-text--center lyb-notice-error' }, announcement.error !== '' ? announcement.error : t('notice.failed')));
                }
                else if (announcement.items.length === 0) {
                    noticeBody = h('div', { className: 'lyb-notice-status' }, h('p', { className: 'lyb-modal-text lyb-modal-text--center' }, t('notice.empty')));
                }
                else {
                    noticeBody = h('div', { className: 'lyb-notice-list' }, announcement.items.map(function (item) {
                        var showItemVersion = item.version !== '' && !(noticeUpdateMode && item.version === updateState.latestVersion);
                        return h('article', { className: 'lyb-notice-item', key: item.id }, item.title !== '' || showItemVersion ? h('div', { className: 'lyb-notice-item-head' }, item.title !== '' ? h('strong', { className: 'lyb-notice-item-title' }, item.title) : null, showItemVersion ? h(UI.Tag, { tone: 'neutral' }, 'v' + item.version) : null) : null, item.date !== '' ? h('span', { className: 'lyb-notice-item-date' }, item.date) : null, item.content !== '' ? h('div', { className: 'lyb-notice-item-body' }, item.content) : null);
                    }));
                }
                var noticeHeader = h('div', { className: 'lyb-update-head' + (noticeUpdateMode ? '' : ' lyb-update-head--center') }, h('div', { className: 'lyb-update-heading' }, noticeUpdateMode
                    ? h('span', { className: 'lyb-update-ico' }, h('svg', { viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' }, h('path', { d: 'M12 19V5M6.5 11.5 12 5l5.5 6.5' })))
                    : null, h('span', { className: 'lyb-update-title' }, noticeUpdateMode ? t('update.availableTitle') : t('notice.title')), noticeUpdateMode ? h(UI.Tag, { tone: 'neutral' }, 'v' + updateState.latestVersion) : null), noticeUpdateMode ? h(UI.Tag, { tone: 'warning' }, t('update.availableTag')) : null);
                modalNode = renderModal({
                    danger: true,
                    modalClass: 'lyb-modal--notice',
                    onClose: requestCloseModal,
                    children: [
                        noticeHeader,
                        noticeBody,
                    ],
                    actions: noticeActions,
                });
            }
            else if (modal === 'reset') {
                modalNode = renderModal({
                    danger: true,
                    onClose: requestCloseModal,
                    children: [
                        h('p', { className: 'lyb-modal-text' }, t('confirm.resetDefaults')),
                    ],
                    actions: [
                        h('div', { className: 'lyb-modal-meta lyb-modal-meta--inline' }, h(UI.Tag, { tone: 'warning' }, format(t('confirm.resetCount'), { count: resetPreviewCount }))),
                        h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { requestCloseModal(); } }, t('confirm.cancel')),
                        h(UI.Button, { variant: 'primary', size: 'sm', onClick: function () { resetDefaults(); } }, t('confirm.ok')),
                    ],
                });
            }
            else if (modal === 'version') {
                var update = updateState;
                var currentVersion = currentPluginVersion();
                if (currentVersion === '')
                    currentVersion = '?';
                var latestVersion = update.latestVersion;
                var updateChildren = [];
                var updateActions = [];
                var progressMessage = function (extraClass, ...children) {
                    return h('div', { className: 'lyb-update-progress' + (extraClass !== '' ? ' ' + extraClass : '') }, ...children);
                };
                if (update.phase === 'checking' || update.phase === 'available') {
                    updateChildren.push(progressMessage('', h('p', { className: 'lyb-modal-text lyb-modal-text--center' }, spinNode(), t('update.checking'))));
                }
                else if (update.phase === 'updating') {
                    const step = updateStep === 'checking' || updateStep === 'removing' || updateStep === 'installing' || updateStep === 'restoring' ? updateStep : 'checking';
                    updateChildren.push(progressMessage('lyb-update-progress--top', h('p', { className: 'lyb-modal-text lyb-modal-text--center' }, spinNode(), t('update.step.' + step)), h('p', { className: 'lyb-modal-text lyb-modal-text--center lyb-update-progress-line' }, format(t('update.currentInline'), { version: currentVersion }), h('span', { className: 'lyb-update-latest' }, format(t('update.latestInline'), { version: latestVersion })))));
                }
                else if (update.phase === 'latest') {
                    if (remote != null && typeof remote.getNotice === 'function') {
                        updateChildren.push(h('span', {
                            className: 'lyb-qbadge lyb-qbadge--click lyb-qbadge--notice lyb-update-notice-top',
                            onClick: function () { setTimeout(function () { if (mountedRef.current && modalRef.current === 'version')
                                openNoticeDialog(); }, 120); },
                        }, t('notice.title')));
                    }
                    updateChildren.push(progressMessage('', h('p', { className: 'lyb-modal-text lyb-modal-text--center' }, update.error !== '' ? update.error : restartPending ? t('update.restartPending') : format(t('update.latest'), { version: currentVersion }))));
                    updateActions.push(h(UI.Button, { className: 'lyb-update-recheck', variant: 'outline', size: 'sm', onClick: function () { noticeFlowRef.current.pendingUpdate = true; runUpdateCheck(false); } }, t('update.recheck')));
                }
                else if (update.phase === 'check-failed') {
                    updateChildren.push(progressMessage('', h('p', { className: 'lyb-modal-text lyb-modal-text--center' }, update.error !== '' ? update.error : t('update.failed'))));
                    updateActions.push(h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { noticeFlowRef.current.pendingUpdate = true; runUpdateCheck(false); } }, t('update.recheck')));
                    updateActions.push(h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { requestCloseModal(); } }, t('update.close')));
                }
                else if (update.phase === 'update-failed') {
                    updateChildren.push(progressMessage('', h('p', { className: 'lyb-modal-text lyb-modal-text--center' }, t('update.updateFailed')), update.error !== '' ? h('p', { className: 'lyb-modal-text lyb-modal-text--center' }, update.error) : null));
                    updateActions.push(h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { runUpdate(); } }, t('update.retry')));
                    updateActions.push(h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { requestCloseModal(); } }, t('update.close')));
                }
                else {
                    updateChildren.push(progressMessage('', h('p', { className: 'lyb-modal-text lyb-modal-text--center' }, t('update.failed'))));
                    updateActions.push(h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { noticeFlowRef.current.pendingUpdate = true; runUpdateCheck(false); } }, t('update.recheck')));
                    updateActions.push(h(UI.Button, { variant: 'outline', size: 'sm', onClick: function () { requestCloseModal(); } }, t('update.close')));
                }
                modalNode = renderModal({
                    children: updateChildren, actions: updateActions, onClose: requestCloseModal, closeDisabled: update.phase === 'updating', modalClass: 'lyb-modal--version lyb-modal--centered' + (update.phase === 'latest' ? ' lyb-modal--center-actions' : ''),
                });
            }
            return h('div', { className: 'lyb-panel' + (props.embedded === true ? ' lyb-panel--embedded' : '') }, headRow, h('div', { className: 'lyb-body' }, activeTurns.length > 0 ? h('p', {
                className: 'lyb-runtime-warn', role: 'status', 'data-active-turns': activeTurns.length, key: 'active-turns',
            }, format(t('settings.busy'), { count: activeTurns.length })) : null, activeGroup != null ? renderGroup(activeGroup) : null), modalNode);
        }
        function SettingsSectionIcon(props) {
            var size = props != null && typeof props.size === 'number' ? props.size : 18;
            return React.createElement('svg', {
                viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
                strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false',
            }, [
                React.createElement('rect', { key: 'head', x: 4, y: 7, width: 16, height: 11, rx: 3 }),
                React.createElement('path', { key: 'antenna', d: 'M12 4v3' }),
                React.createElement('circle', { key: 'antennaDot', cx: 12, cy: 3.4, r: 1, fill: 'currentColor', stroke: 'none' }),
                React.createElement('circle', { key: 'eyeL', cx: 9.6, cy: 11.9, r: 1.1, fill: 'currentColor', stroke: 'none' }),
                React.createElement('circle', { key: 'eyeR', cx: 14.4, cy: 11.9, r: 1.1, fill: 'currentColor', stroke: 'none' }),
                React.createElement('path', { key: 'mouth', d: 'M10.2 14.8Q12 16.7 13.8 14.8' }),
            ]);
        }
        function remoteContribution() {
            var codec = { mode: 'strict', typeSymbol: 'JsonValue', create: function () { return { parse: function (value) { return value; } }; }, schema: { parse: function (value) { return value; } } };
            function parameter(name) {
                return { name: name, wire: name, source: 'json', codec: codec };
            }
            function method(name, params, resultType) {
                return {
                    id: PLUGIN_ID + '#' + REMOTE_NAMESPACE + '/' + name,
                    service: REMOTE_NAMESPACE,
                    namespace: REMOTE_NAMESPACE,
                    method: name,
                    invocation: { kind: 'direct' },
                    parameters: params.map(parameter),
                    result: { mode: 'strict', typeSymbol: resultType, create: function () { return { parse: function (value) { return value; } }; }, schema: { parse: function (value) { return value; } } },
                };
            }
            // 客户端需列出方法名与结果类型；宿主登记清单见 src/shared/settings-remote-methods.ts，测试会互相对拍。
            var descriptors = [
                method('getSettings', [], 'SettingsSnapshot'),
                method('getActiveTurns', [], 'ActiveTurns'),
                method('updateSettings', ['patch', 'expectedRevision'], 'SettingsSnapshot'),
                method('getAccessibilityState', [], 'AccessibilityState'),
                method('listWorkspaces', [], 'WorkspaceListResult'),
                method('restartHost', [], 'RestartResult'),
                method('reloadPlugin', [], 'RestartResult'),
                method('openQqGroup', [], 'QqGroupOpenResult'),
                method('getQqLoginState', [], 'QqLoginState'),
                method('getNotice', [], 'NoticeFile'),
                method('refreshQqLoginQrcode', [], 'QqLoginState'),
                method('getBiliState', [], 'BiliState'),
                method('saveBiliCookie', ['cookie'], 'BiliState'),
                method('refreshBiliQrcode', [], 'BiliState'),
                method('logoutBili', [], 'BiliState'),
                method('getTiebaState', [], 'TiebaState'),
                method('saveTiebaCookie', ['cookie'], 'TiebaState'),
                method('logoutTieba', [], 'TiebaState'),
            ];
            return { package: PLUGIN_ID, descriptors: descriptors };
        }
        var SETTINGS_REMOTE = remoteContribution();
        var inject = ['slots', 'locale', 'remote'];
        async function apply(ctx) {
            ctx.effect(function () {
                syncStyleTag();
                var tag = document.querySelector('style[data-plugin="' + PLUGIN_ID + '"]');
                return function () { if (tag != null)
                    tag.remove(); };
            }, 'bot-settings: style');
            ctx.effect(function () { return ctx.locale.register(NS, { zh: LOCALE_ZH, en: LOCALE_EN }); }, 'bot-settings: dictionaries');
            var t = ctx.locale.bind(NS);
            var remoteService = function (name) {
                if (typeof ctx.get !== 'function')
                    return undefined;
                try {
                    var value = ctx.get('remote:' + name);
                    if (value != null)
                        return value;
                }
                catch { /* 旧宿主不认 colon 键 */ }
                try {
                    return ctx.get('remote.' + name);
                }
                catch {
                    return undefined;
                }
            };
            var remote = null;
            var remoteError = null;
            var unmountRemote = null;
            try {
                if (ctx.remote == null || typeof ctx.remote.$mount !== 'function')
                    throw new Error('client Remote 服务不可用');
                unmountRemote = await ctx.remote.$mount(SETTINGS_REMOTE);
                remote = remoteService(REMOTE_NAMESPACE);
                if (remote == null)
                    remoteError = 'lingyuSettings 远端命名空间挂载后不可用';
            }
            catch (cause) {
                remote = null;
                remoteError = describeError(cause);
            }
            var pluginManager = null;
            try {
                pluginManager = remoteService('pluginManager');
                if (pluginManager == null && ctx.remote != null)
                    pluginManager = ctx.remote.pluginManager;
            }
            catch {
                pluginManager = null;
            }
            var sidebarDisposers = [];
            var sectionDisposers = [];
            var entryMode = 'all';
            var entryTouched = false;
            var alive = true;
            function disposeSlots(list) {
                while (list.length > 0) {
                    var dispose = list.pop();
                    if (typeof dispose === 'function')
                        dispose();
                }
            }
            function applyEntryMode(value) {
                if (!alive)
                    return;
                var next = value === 'sidebar' || value === 'settings' ? value : 'all';
                if (next === entryMode && (sidebarDisposers.length > 0 || sectionDisposers.length > 0))
                    return;
                entryMode = next;
                if (next === 'settings')
                    disposeSlots(sidebarDisposers);
                else if (sidebarDisposers.length === 0)
                    registerSidebarSlots();
                if (next === 'sidebar')
                    disposeSlots(sectionDisposers);
                else if (sectionDisposers.length === 0)
                    registerSectionSlot();
            }
            function onEntryModeChange(value) {
                entryTouched = true;
                applyEntryMode(value);
            }
            var renderPanel = function (props) {
                return React.createElement(SettingsPanel, Object.assign({}, props, { remote: remote, remoteError: remoteError, clientCtx: ctx, pluginManager: pluginManager, t: t, onSettingsEntryChange: onEntryModeChange }));
            };
            var renderSectionPanel = function (props) {
                return renderPanel(Object.assign({}, props, { embedded: true }));
            };
            function registerSidebarSlots() {
                sidebarDisposers.push(ctx.slots.inject('main', function () {
                    return ctx.slots.register({ name: 'main', key: SIDEBAR_PANEL_ID, locale: NS }, renderPanel);
                }));
                sidebarDisposers.push(ctx.slots.inject('sidebar.panellist', function () {
                    return ctx.slots.register({ name: 'sidebar.panellist', id: SIDEBAR_PANEL_ID, order: SIDEBAR_PANEL_ORDER, label: function () { return t('section.title'); }, locale: NS }, SettingsSectionIcon);
                }));
            }
            function registerSectionSlot() {
                sectionDisposers.push(ctx.slots.inject('settings.section', function () {
                    return ctx.slots.register({ name: 'settings.section', id: SIDEBAR_PANEL_ID, order: SIDEBAR_PANEL_ORDER, label: function () { return t('section.title'); }, locale: NS }, renderSectionPanel);
                }));
                sectionDisposers.push(ctx.slots.inject('settings.section.icon', function () {
                    return ctx.slots.register({ name: 'settings.section.icon', id: SIDEBAR_PANEL_ID, locale: NS }, SettingsSectionIcon);
                }));
            }
            applyEntryMode('all');
            if (remote != null && typeof remote.getSettings === 'function') {
                Promise.resolve(remote.getSettings()).then(function (result) {
                    if (!alive || entryTouched)
                        return;
                    var snap = unwrap(result);
                    applyEntryMode(snap != null && snap.config != null ? snap.config.settingsEntry : 'all');
                }).catch(function () { });
            }
            return function () {
                alive = false;
                disposeSlots(sidebarDisposers);
                disposeSlots(sectionDisposers);
                if (typeof unmountRemote === 'function')
                    void unmountRemote();
            };
        }
        exports.inject = inject;
        exports.apply = apply;
        exports.PLUGIN_ID = PLUGIN_ID;
        exports.SETTINGS_NAMESPACE = REMOTE_NAMESPACE;
        exports.SIDEBAR_PANEL_ID = SIDEBAR_PANEL_ID;
        exports.TOAST_AUTO_DISMISS_MS = TOAST_AUTO_DISMISS_MS;
        exports.SETTINGS_REMOTE = SETTINGS_REMOTE;
        exports.LOCALE_ZH = LOCALE_ZH;
        exports.LOCALE_EN = LOCALE_EN;
        exports.SettingsPanel = SettingsPanel;
        exports.SettingsSectionIcon = SettingsSectionIcon;
        exports.computePatch = computePatch;
        exports.draftFromSnapshot = draftFromSnapshot;
        exports.draftFromDefaults = draftFromDefaults;
        exports.snapshotValueToDraft = snapshotValueToDraft;
        exports.coerceValue = coerceValue;
        exports.noticeToDraft = noticeToDraft;
        exports.draftToNotice = draftToNotice;
        exports.isFieldVisible = isFieldVisible;
        exports.numberRangeInvalid = numberRangeInvalid;
        exports.invalidFieldMap = invalidFieldMap;
        exports.mergeOnConflict = mergeOnConflict;
        exports.deriveEffectKeys = deriveEffectKeys;
        exports.applyAccessibilityServiceAutoFill = applyAccessibilityServiceAutoFill;
        exports.accessibilitySoftDefaultsOf = accessibilitySoftDefaultsOf;
        exports.isConflictError = isConflictError;
        exports.unwrap = unwrap;
        exports.format = format;
        return module.exports;
    },
});
