"use strict";
window.__ModuleLoader__.load({
    id: 'dsh-lingyu-bot',
    factory: (require) => {
        var module = { exports: {} };
        var exports = module.exports;
        var reactModule = require('react');
        var React = reactModule != null && typeof reactModule.createElement === 'function' ? reactModule : reactModule.default;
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
        if (hostPrimitives == null || hostPrimitives.Switch == null || hostPrimitives.Tag == null || hostPrimitives.Button == null || hostPrimitives.SegmentedControl == null)
            throw new Error('dsh-lingyu-bot client: host UI primitives 不可用');
        var PLUGIN_ID = 'dsh-lingyu-bot';
        var REMOTE_NAMESPACE = 'lingyuSettings';
        var NS = 'bot';
        var SIDEBAR_PANEL_ID = 'lingyu-bot';
        var SIDEBAR_PANEL_ORDER = 20;
        var WORKSPACE_RETRY_COOLDOWN_MS = 10_000;
        var TOAST_AUTO_DISMISS_MS = 4000;
        var EMPTY_META = { groups: [], notices: [], numberRange: {}, defaults: {} };
        var LOCALE_ZH = {
            'section.title': '灵雨机器人',
            'settings.title': '灵雨机器人',
            'settings.loading': '正在加载设置…',
            'session.none': '暂无会话',
            'session.copyAction': '复制',
            'session.copied': '已复制 session id',
            'session.copyFailed': '复制失败',
            'settings.reload': '重新加载',
            'settings.reset': '恢复默认',
            'settings.restartHost': '重启宿主',
            'settings.groupsLabel': '设置分组',
            'settings.busy': '有 {count} 个回合正在运行，保存会热应用新设置、不打断当前回合（可继续）',
            'restart.confirm': '再点一次确认',
            'restart.title': '整宿主重启（前后端一起刷新，几秒回来）',
            'restart.effect': '整个宿主会重启，几秒回来；在途回合会中断，会话映射和历史不受影响。',
            'restart.sent': '已发出重启，宿主正在重启…',
            'save.submit': '保存设置',
            'save.done': '设置已保存',
            'save.accessibilityUnconfirmed': '无障碍系统状态未确认',
            'save.done.detail': '即时生效，不打断会话',
            'save.noChanges': '没有需要保存的变更。',
            'save.badNumber': '数字字段不合法：{keys}',
            'save.dirtyBadge': '{count} 项未保存',
            'save.noChangesTitle': '没有未保存的修改',
            'effect.entryInactive': 'dsh-lingyu-bot 条目当前未激活，保存后可能无法生效，请检查插件加载状态。',
            'effect.entryInactiveTitle': '插件条目未激活，修改可能无法生效。',
            'secret.set': '已配置（脱敏）',
            'secret.unset': '未配置',
            'secret.clear': '清除',
            'field.accessToken.securityHint': 'NapCat 的 WebUI → 网络配置 → Token',
            'conflict.title': '保存冲突：设置已被其他来源修改（revision 不一致），已重新拉取最新配置，请检查后重试。',
            'conflict.kept': '已保留 {count} 项未冲突的修改，请核对后重新保存。',
            'status.error': '出错',
            'common.retry': '重试',
            'confirm.resetDefaults': '将恢复默认值并保存到配置（QQ 号、管理员/白名单、唤醒词、记忆/提示词文件、工作区路径、连接配置与资源目录保留），确定继续吗？',
            'confirm.resetCount': '将改动 {count} 项',
            'confirm.cancel': '取消',
            'confirm.ok': '确定',
            'field.numberInvalid': '必须是 {range} 的有限数字',
            'field.numberEmpty': '不能为空',
            'field.remoteOverwritten': '已被其他来源修改，已同步为最新值',
            'field.newSessionEffect': '新会话生效',
            'field.newSessionEffectTitle': '改完对之后新建的会话生效',
            'field.androidAccessibilityEnabled.state.on': '系统状态：已开启',
            'field.androidAccessibilityEnabled.state.off': '系统状态：已关闭',
            'field.androidAccessibilityEnabled.state.unknown': '系统状态：未知（没有 root 或读取失败）',
            'field.androidAccessibilityService.none': '未探测到',
            'field.androidAccessibilityService.source.enabled': '来源：已启用列表',
            'field.androidAccessibilityService.source.pmdump': '来源：pm dump',
            'field.androidAccessibilityService.source.config': '来源：手动配置（覆盖自动探测）',
            'field.bubblesEnabled.sample': '以3条为例：间隔约 {gaps}（当前）',
            'field.stringArray.placeholder.default': '分割方式：逗号、顿号、分号、换行',
            'tools.restricted': '受限用户',
            'tools.restrictedHint': '只控制非管理员成员能调用哪些工具；管理员不受这里的开关限制。',
            'tools.globalHint': '工具总开关；关掉后模型看不到该工具，管理员也不能调用。',
            'tools.global': '工具开关',
            'workspace.fetchFailed': '本次拉取 workspace 列表失败，可直接输入路径。',
            'workspace.pick': '选择 workspace',
            'workspace.emptyAvailable': '暂无 workspace 记录，可直接输入路径。',
            'workspace.emptyUnavailable': '无法获取 workspace 列表（宿主未提供 workspace 注册表），可直接输入路径。',
            'notice.textAria': '{label}文案',
            'notices.title': '通知提示',
            'notices.summary': '{count} 项',
            'toast.close': '关闭提示',
            'remote.unavailable': '设置服务不可用（lingyuSettings 未挂载），请检查 settings-remote 插件行。',
            'login.on': 'QQ 已登录',
            'login.off': 'QQ 未登录',
            'login.checking': 'QQ 查询中',
            'login.open': '打开',
            'login.refreshQr': '刷新二维码',
            'login.scanHint': '请使用 QQ 或 TIM 扫描上方二维码',
            'login.qrMissing': '二维码还没出来，稍等一下…',
            'login.scanned': '二维码已扫描，等待手机确认…',
            'login.initializing': 'QQ 登录成功，正在启动 NapCat…',
            'login.reconnecting': '正在重新连接 QQ 登录服务…',
            'login.qrAria': 'QQ 登录二维码',
            'login.onebotOn': 'OneBot 已连接',
            'login.onebotOff': 'OneBot 未连接',
            'login.onebotChecking': 'OneBot 查询中',
            'group.session.desc': '新会话与工作区',
            'group.behavior.desc': '回复、限流与消息处理',
            'group.media.desc': '语音、图片与媒体限额',
            'group.diagnostics.desc': '日志与调试',
        };
        var LOCALE_EN = {
            'section.title': 'LingYu Bot',
            'settings.title': 'LingYu Bot',
            'settings.loading': 'Loading settings…',
            'session.none': 'No session yet',
            'session.copyAction': 'Copy',
            'session.copied': 'Session id copied',
            'session.copyFailed': 'Copy failed',
            'settings.reload': 'Reload',
            'settings.reset': 'Reset to defaults',
            'settings.restartHost': 'Restart host',
            'settings.groupsLabel': 'Setting groups',
            'settings.busy': '{count} turn(s) are running; saving applies new settings live without interrupting the current turn (you can continue)',
            'restart.confirm': 'Click again to confirm',
            'restart.title': 'Restart the host (UI and host refresh together; a few seconds)',
            'restart.effect': 'The whole host restarts and returns in a few seconds; in-flight turns are interrupted, session mappings and history are untouched.',
            'restart.sent': 'Restart requested; the host is restarting…',
            'save.submit': 'Save settings',
            'save.done': 'Settings saved',
            'save.accessibilityUnconfirmed': 'Accessibility system state unconfirmed',
            'save.done.detail': 'Applies immediately without interrupting the conversation',
            'save.noChanges': 'Nothing to save.',
            'save.badNumber': 'Invalid number field(s): {keys}',
            'save.dirtyBadge': '{count} unsaved',
            'save.noChangesTitle': 'No unsaved changes',
            'effect.entryInactive': 'The dsh-lingyu-bot entry is inactive; saving may not take effect. Check the plugin load state.',
            'effect.entryInactiveTitle': 'Plugin entry inactive; changes may not take effect.',
            'secret.set': 'Configured (redacted)',
            'secret.unset': 'Not configured',
            'secret.clear': 'Clear',
            'field.accessToken.securityHint': 'NapCat WebUI → network settings → token.',
            'conflict.title': 'Save conflict: settings were changed elsewhere (revision mismatch). The latest config was reloaded; review and save again.',
            'conflict.kept': '{count} non-conflicting edit(s) kept; review then save again.',
            'status.error': 'Error',
            'common.retry': 'Retry',
            'confirm.resetDefaults': 'Reset to defaults and save them? QQ id, admins/allowlists, wake names, memory/prompt files, workspace paths, connection settings and resource folders are kept.',
            'confirm.resetCount': '{count} item(s) will change',
            'confirm.cancel': 'Cancel',
            'confirm.ok': 'OK',
            'field.numberInvalid': 'Must be a finite number {range}',
            'field.numberEmpty': 'Required',
            'field.remoteOverwritten': 'Changed elsewhere; synced to the latest value',
            'field.newSessionEffect': 'New sessions',
            'field.newSessionEffectTitle': 'Applies to sessions created after saving',
            'field.androidAccessibilityEnabled.state.on': 'System status: enabled',
            'field.androidAccessibilityEnabled.state.off': 'System status: disabled',
            'field.androidAccessibilityEnabled.state.unknown': 'System status: unknown (no root or read failed)',
            'field.androidAccessibilityService.none': 'Not detected',
            'field.androidAccessibilityService.source.enabled': 'Source: enabled list',
            'field.androidAccessibilityService.source.pmdump': 'Source: pm dump',
            'field.androidAccessibilityService.source.config': 'Source: manual config (overrides auto-detect)',
            'field.bubblesEnabled.sample': '3-message example: gaps about {gaps} (live)',
            'field.stringArray.placeholder.default': 'Split by comma, enumeration comma, semicolon, or newline',
            'tools.restricted': 'Restricted users',
            'tools.restrictedHint': 'Controls which tools non-admin members may call; admins are not limited by these switches.',
            'tools.globalHint': 'Global tool switches; turning one off hides the tool from the model and disables it for admins too.',
            'tools.global': 'Tool switches',
            'workspace.fetchFailed': 'Failed to fetch the workspace list; type the path directly.',
            'workspace.pick': 'Pick a workspace',
            'workspace.emptyAvailable': 'No workspaces yet; type the path directly.',
            'workspace.emptyUnavailable': 'Workspace list unavailable (no workspace registry on this host); type the path directly.',
            'notice.textAria': '{label} text',
            'notices.title': 'Notification prompts',
            'notices.summary': '{count} items',
            'toast.close': 'Dismiss',
            'remote.unavailable': 'Settings service unavailable (lingyuSettings not mounted); check the settings-remote row.',
            'login.on': 'QQ logged in',
            'login.off': 'QQ not logged in',
            'login.checking': 'QQ checking',
            'login.open': 'Open',
            'login.refreshQr': 'Refresh QR code',
            'login.scanHint': 'Scan the QR code above with QQ or TIM',
            'login.qrMissing': 'Waiting for the QR code…',
            'login.scanned': 'QR scanned; confirm on your phone…',
            'login.initializing': 'QQ logged in; starting NapCat…',
            'login.reconnecting': 'Reconnecting to QQ login service…',
            'login.qrAria': 'QQ login QR code',
            'login.onebotOn': 'OneBot connected',
            'login.onebotOff': 'OneBot disconnected',
            'login.onebotChecking': 'OneBot checking',
            'group.session.desc': 'New sessions and workspaces',
            'group.behavior.desc': 'Replies, rate limits, and message handling',
            'group.media.desc': 'Voice, images, and media limits',
            'group.diagnostics.desc': 'Logs and debugging',
        };
        function h(tag, props, ...children) {
            return React.createElement(tag, props ?? null, ...children);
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
        /* ── 纯函数（draft ↔ config / 元数据） ── */
        function objectAt(source, key) {
            var value = source != null ? source[key] : undefined;
            return value != null && typeof value === 'object' ? value : {};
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
            draft['segments.intervalMs'] = segIntervalRaw === undefined || segIntervalRaw === null ? '0' : String(segIntervalRaw);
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
            var rawText = typeof raw === 'string' ? raw.trim() : (raw == null ? '' : String(raw).trim());
            if (rawText === '')
                return LOCALE_ZH['field.numberEmpty'];
            var n = coerceValue(field, raw);
            if (Number.isFinite(n) && n >= range[0] && (range[1] === null || range[1] === undefined || n <= range[1]))
                return null;
            var text = range[1] === null || range[1] === undefined ? '≥' + range[0] : range[0] + '–' + range[1];
            return format(LOCALE_ZH['field.numberInvalid'], { range: text });
        }
        function invalidNumberMap(draft, meta) {
            var out = {};
            var byKey = fieldMap(meta);
            for (var field of allFields(meta)) {
                if (field.type !== 'number')
                    continue;
                if (!isFieldVisible(field, draft, byKey))
                    continue;
                var message = numberRangeInvalid(field, draft[field.key]);
                if (message !== null)
                    out[field.key] = message;
            }
            if (bubbleGapRangeInvalid(draft, meta))
                out.bubbleGapMinMs = '不能大于最长等待';
            return out;
        }
        function bubbleGapRangeInvalid(draft, meta) {
            if (draft == null)
                return false;
            var byKey = fieldMap(meta);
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
            if (bubbleGapRangeInvalid(draft, meta))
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
            var segField = { key: 'segments.intervalMs', type: 'number', label: '', range: meta.numberRange != null && meta.numberRange['segments.intervalMs'] != null ? meta.numberRange['segments.intervalMs'] : [0, 3000] };
            var segCurEnabled = segmentsCfg.enabled === undefined ? segDefaults.enabled === true : segmentsCfg.enabled === true;
            var segDefaultInterval = typeof segDefaults.intervalMs === 'number' ? segDefaults.intervalMs : 0;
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
            var segField = { key: 'segments.intervalMs', type: 'number', label: '', range: meta.numberRange != null && meta.numberRange['segments.intervalMs'] != null ? meta.numberRange['segments.intervalMs'] : [0, 3000] };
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
            var segDefaultInterval = typeof segDefaults.intervalMs === 'number' ? segDefaults.intervalMs : 0;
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
        var UI = { Switch: hostPrimitives.Switch, Tag: hostPrimitives.Tag, Button: hostPrimitives.Button, SegmentedControl: hostPrimitives.SegmentedControl };
        var CSS = [
            '.lyb-panel{--lyb-fg:var(--dsw-alias-label-primary,#17181a);--lyb-fg-secondary:var(--dsw-alias-label-secondary,#4b4f58);--lyb-fg-tertiary:var(--dsw-alias-label-tertiary,#7f8287);--lyb-hairline:var(--dsw-alias-border-l2,rgba(0,0,0,.1));--lyb-input-border:var(--dsw-alias-border-l4,rgba(0,0,0,.16));--lyb-input-bg:var(--dsw-alias-bg-layer-1,#fff);--lyb-well-bg:var(--dsw-alias-bg-module-platform,#f5f6f7);--lyb-focus:var(--dsw-alias-state-business-primary,#4176e6);--lyb-error:var(--dsw-alias-state-error-primary,#ec1313);--lyb-warn:var(--dsw-alias-state-warn-label,#dd8629);--lyb-radius-md:var(--dsw-radius-md,12px);--lyb-radius-sm:var(--dsw-radius-sm,8px);box-sizing:border-box;width:100%;max-width:960px;margin-inline:auto;height:100%;min-height:0;display:flex;flex-direction:column;color:var(--lyb-fg);font-size:13px;line-height:1.5;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}',
            '.lyb-panel input,.lyb-panel textarea,.lyb-panel select,.lyb-panel [contenteditable="true"]{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}',
            'body[data-ds-dark-theme] .lyb-panel{background:#000}',
            '.lyb-head{position:relative;flex:none;display:flex;flex-direction:column;gap:12px;padding:16px 24px 0}',
            '.lyb-head-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}',
            '.lyb-title-row{display:flex;align-items:center;gap:8px;min-width:0}',
            '.lyb-title{margin:0;font-size:20px;font-weight:500;line-height:28px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.lyb-status-warn{color:var(--lyb-warn);font-size:12px;line-height:18px;white-space:nowrap}',
            '.lyb-runtime-warn{margin:0;color:var(--lyb-warn);font-size:12px;line-height:18px;white-space:normal}',
            '.lyb-group--headerless>.lyb-runtime-warn:first-child{margin-top:-6px}',
            '.lyb-group--headerless>.lyb-runtime-warn+.lyb-field,.lyb-group--headerless>.lyb-runtime-warn+.lyb-pair{border-top:none;padding-top:4px}',
            '.lyb-group--headerless>.lyb-runtime-warn+.lyb-subgroup-title{margin-top:0;padding-top:4px;border-top:none}',
            '.lyb-group--headerless>.lyb-runtime-warn+.lyb-sec{border-top:none}',
            '.lyb-badges{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-left:auto}',
            '.lyb-tabs-row{display:flex;min-width:0}',
            '.lyb-tabs{position:relative;display:flex;flex:1 1 auto;gap:2px;min-width:0;max-width:100%;padding:3px;border:.5px solid var(--lyb-hairline);border-radius:999px;corner-shape:round;background:color-mix(in srgb,var(--lyb-input-bg) 68%,transparent);box-shadow:0 1px 2px rgba(0,0,0,.08);box-sizing:border-box}',
            '.lyb-tabs-indicator{position:absolute;top:4px;bottom:4px;left:0;border-radius:999px;corner-shape:round;background:var(--lyb-input-bg);box-shadow:0 1px 3px rgba(0,0,0,.16),0 0 0 .5px rgba(0,0,0,.12);opacity:0;pointer-events:none;transition:transform .22s cubic-bezier(.2,.8,.2,1),width .22s cubic-bezier(.2,.8,.2,1);z-index:0}',
            '.lyb-tab{position:relative;z-index:1;flex:1 1 0;min-width:0;box-sizing:border-box;height:28px;padding:0 10px;border:0;border-radius:999px;corner-shape:round;background:transparent;color:var(--lyb-fg-secondary);font:inherit;font-size:13px;font-weight:400;line-height:20px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:color .16s ease}',
            '.lyb-tab:hover{color:var(--lyb-fg)}',
            '.lyb-tab[aria-selected=true]{color:var(--lyb-fg);font-weight:600}',
            '.lyb-tab:focus-visible{outline:none;box-shadow:0 0 0 2px color-mix(in srgb,var(--lyb-focus) 35%,transparent)}',
            '.lyb-body{position:relative;flex:1;min-height:0;overflow-y:auto;scrollbar-gutter:stable;display:flex;flex-direction:column;gap:16px;padding:20px 24px 32px;-webkit-overflow-scrolling:touch}',
            '.lyb-error{margin:0;color:var(--lyb-error);font-size:12px;line-height:18px;white-space:pre-wrap}',
            '.lyb-notice{display:flex;flex-direction:column;gap:2px;margin:0;white-space:pre-wrap}',
            '.lyb-notice-main{margin:0;color:var(--lyb-fg);font-size:13px;line-height:18px}',
            '.lyb-notice-sub{margin:0;color:var(--lyb-fg-tertiary);font-size:11px;line-height:16px}',
            '.lyb-toast-wrap{position:absolute;top:100%;left:24px;right:24px;margin-top:8px;z-index:60;display:flex;flex-direction:column;gap:6px;padding:10px 36px 10px 14px;border-radius:var(--lyb-radius-md);border:.5px solid rgba(255,255,255,.1);background:rgba(24,24,26,.94);box-shadow:0 10px 28px rgba(0,0,0,.2);backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);pointer-events:none}',
            '.lyb-toast-wrap .lyb-notice-main{color:#fff}',
            '.lyb-toast-wrap .lyb-notice-sub{color:rgba(255,255,255,.66)}',
            '.lyb-toast-wrap .lyb-error{color:#ff8a8a}',
            'body[data-ds-dark-theme] .lyb-toast-wrap{background:rgba(252,252,253,.95);border-color:rgba(0,0,0,.08);box-shadow:0 10px 28px rgba(0,0,0,.2)}',
            'body[data-ds-dark-theme] .lyb-toast-wrap .lyb-notice-main{color:#111}',
            'body[data-ds-dark-theme] .lyb-toast-wrap .lyb-notice-sub{color:rgba(0,0,0,.62)}',
            'body[data-ds-dark-theme] .lyb-toast-wrap .lyb-error{color:#c62828}',
            '.lyb-toast-close{position:absolute;top:7px;right:8px;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:999px;corner-shape:round;background:transparent;color:#fff;font-size:15px;line-height:1;cursor:pointer;opacity:.72;pointer-events:auto;-webkit-tap-highlight-color:transparent}',
            '.lyb-toast-close:hover,.lyb-toast-close:focus-visible{opacity:1;background:rgba(255,255,255,.16);outline:none}',
            'body[data-ds-dark-theme] .lyb-toast-close{color:#111}',
            'body[data-ds-dark-theme] .lyb-toast-close:hover,body[data-ds-dark-theme] .lyb-toast-close:focus-visible{background:rgba(0,0,0,.08)}',
            '.lyb-group{display:flex;flex-direction:column}',
            '.lyb-group-head{display:flex;align-items:baseline;gap:8px;padding-bottom:4px;flex-wrap:wrap}',
            '.lyb-group-title{margin:0;font-size:14px;font-weight:600;line-height:20px;color:var(--lyb-fg)}',
            '.lyb-group-desc{margin:0;color:var(--lyb-fg-secondary);font-size:12px;line-height:18px}',
            '.lyb-subgroup-title{margin:0;padding:14px 0;font-size:13px;font-weight:600;line-height:20px;color:var(--lyb-fg);border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-subgroup-row{display:flex;align-items:center;gap:8px;margin:0;padding:14px 0;font-size:13px;font-weight:600;line-height:20px;color:var(--lyb-fg);border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-subgroup-row>.lyb-subgroup-title{margin:0;padding:0;border:0;flex:1;min-width:0}',
            '.lyb-session-main{display:flex;align-items:center;gap:8px;min-width:0;flex:1}',
            '.lyb-session-pill{flex:0 1 auto;min-width:0}',
            '.lyb-session-none{flex:none;color:var(--lyb-fg-secondary);font-size:12px;line-height:1.5}',
            '.lyb-copy-btn{flex:none;height:22px;padding:0 8px;border:.5px solid var(--lyb-input-border);border-radius:999px;corner-shape:round;background:var(--lyb-input-bg);color:var(--lyb-fg-secondary);font:inherit;font-size:11px;line-height:20px;cursor:pointer;-webkit-tap-highlight-color:transparent}',
            '.lyb-copy-btn:active{opacity:.6}',
            '.lyb-subgroup-row:first-child{margin-top:0;padding-top:0;border-top:none}',
            '.lyb-toolperm-head{padding:0 0 12px}',
            '.lyb-toolperm-head>.lyb-s1{margin-left:auto}',
            '.lyb-group--headerless>.lyb-sec:first-child>.lyb-toolperm-head{padding-top:0;border-top:none}',
            '.lyb-group--headerless>.lyb-runtime-warn+.lyb-sec>.lyb-toolperm-head{padding-top:4px}',
            '.lyb-subgroup-title:first-child{margin-top:0;padding-top:0;border-top:none}',
            '.lyb-sec{border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-group--headerless>.lyb-sec:first-child{border-top:none}',
            '.lyb-sec-head{display:flex;align-items:center;gap:8px;width:100%;min-height:48px;padding:12px 0;border:0;background:none;color:inherit;text-align:left;cursor:pointer;font:inherit;-webkit-tap-highlight-color:transparent}',
            '.lyb-sec-head-row{display:flex;align-items:center;gap:8px;width:100%}',
            '.lyb-sec-head-row>.lyb-sec-head{flex:1;min-width:0;width:auto}',
            '.lyb-sec-title{flex:none;font-size:13.5px;font-weight:600;line-height:20px;color:var(--lyb-fg)}',
            '.lyb-sec-sum{flex:1;min-width:0;color:var(--lyb-fg-tertiary);font-size:11px;line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.lyb-chev{flex:none;width:15px;height:15px;color:var(--lyb-fg-tertiary);transition:transform .18s ease}',
            '.lyb-sec.open>.lyb-sec-head .lyb-chev{transform:rotate(90deg)}',
            '.lyb-sec-body{display:none;padding-bottom:4px}',
            '.lyb-sec.open>.lyb-sec-body{display:block}',
            '.lyb-qbadge{display:inline-flex;align-items:center;gap:5px;min-width:0;padding:1px 8px;border:.5px solid var(--lyb-input-border);border-radius:999px;corner-shape:round;color:var(--lyb-fg-secondary);font-size:11px;line-height:17px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.lyb-qbadge i{flex:none;width:6px;height:6px;border-radius:50%;corner-shape:round;background:var(--lyb-fg-tertiary);box-shadow:0 0 0 2px color-mix(in srgb,var(--lyb-fg) 8%,transparent)}',
            '.lyb-qbadge.on{color:color-mix(in srgb,#2bb673 78%,var(--lyb-fg));border-color:color-mix(in srgb,#2bb673 38%,transparent);background:color-mix(in srgb,#2bb673 10%,transparent)}',
            '.lyb-qbadge.on i{background:#4fd69c;box-shadow:0 0 0 2px color-mix(in srgb,#2bb673 20%,transparent)}',
            '.lyb-qbadge--click{cursor:pointer}',
            '.lyb-inline-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:28px;padding:0 12px;border:0;border-radius:999px;corner-shape:round;background:var(--lyb-input-bg);color:var(--lyb-fg);font:inherit;font-size:13px;font-weight:500;line-height:20px;white-space:nowrap;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.10),0 0 0 .5px rgba(0,0,0,.04);transition:box-shadow .14s ease,transform .1s ease;-webkit-tap-highlight-color:transparent}',
            '.lyb-inline-btn:hover{box-shadow:0 2px 6px rgba(0,0,0,.14),0 0 0 .5px rgba(0,0,0,.06)}',
            '.lyb-inline-btn:active{transform:scale(.97)}',
            '.lyb-inline-btn:focus-visible{outline:none;box-shadow:0 0 0 2px color-mix(in srgb,var(--lyb-focus) 40%,transparent)}',
            '.lyb-qr-wrap{display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 0}',
            '.lyb-qr{box-sizing:border-box;width:152px;height:152px;padding:7px;display:grid;background:#fff;border-radius:12px;box-shadow:0 12px 30px rgba(0,0,0,.3)}',
            '.lyb-qr i{display:block}',
            '.lyb-qr-status{margin:0;color:var(--lyb-fg-secondary);font-size:11.5px;line-height:18px;text-align:center}',
            '.lyb-inline-btn:disabled{opacity:.45;cursor:default;box-shadow:0 1px 2px rgba(0,0,0,.06),0 0 0 .5px rgba(0,0,0,.03)}',
            'body[data-ds-dark-theme] .lyb-inline-btn{background:transparent;border:.5px solid var(--lyb-input-border);box-shadow:none}',
            'body[data-ds-dark-theme] .lyb-inline-btn:hover{background:color-mix(in srgb,var(--lyb-fg) 8%,transparent)}',
            '.lyb-field{display:flex;flex-direction:column;gap:6px;padding:12px 0;border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 14px;align-items:start;padding:12px 0;border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-pair>.lyb-field{border-top:none;padding:0;margin-top:0}',
            '.lyb-field--divider{border-top:1px solid var(--lyb-hairline);padding-top:16px;margin-top:4px}',
            '.lyb-field--nodivider{border-top:none;padding-top:0}',
            '.lyb-group-head+.lyb-field,.lyb-subgroup-title+.lyb-field,.lyb-subgroup-row+.lyb-field,.lyb-group-head+.lyb-pair,.lyb-subgroup-title+.lyb-pair,.lyb-subgroup-row+.lyb-pair{border-top:none}',
            '.lyb-group--headerless>.lyb-field:first-child,.lyb-group--headerless>.lyb-pair:first-child{border-top:none;padding-top:0}',
            '.lyb-field--row{flex-direction:row;align-items:center;justify-content:space-between;gap:16px}',
            '.lyb-field-text{display:flex;flex:1;min-width:0;flex-direction:column;gap:3px}',
            '.lyb-field-head{display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap}',
            '.lyb-label{font-size:13px;font-weight:500;line-height:1.5;color:var(--lyb-fg)}',
            '.lyb-label-note{color:var(--lyb-fg-secondary);font-size:12px;line-height:1.5}',
            '.lyb-hint{margin:0;color:var(--lyb-fg-secondary);font-size:12px;line-height:1.5;min-width:0}',
            '.lyb-hint--warn{color:var(--lyb-warn)}',
            '.lyb-hint--invalid{color:var(--lyb-error)}',
            '.lyb-control{display:flex;max-width:520px}',
            '.lyb-control>[role=tablist]{background:color-mix(in srgb,var(--lyb-input-bg) 68%,transparent);border:.5px solid var(--lyb-hairline);border-radius:var(--lyb-radius-md);box-shadow:0 1px 2px rgba(0,0,0,.08);backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4)}',
            '.lyb-control>.lyb-pill-seg{border-radius:999px;corner-shape:round}',
            '.lyb-control>[role=tablist]>button[aria-selected=true]{font-weight:600}',
            '.lyb-control>[role=tablist]>span[aria-hidden=true]{box-shadow:0 1px 3px rgba(0,0,0,.16),0 0 0 .5px rgba(0,0,0,.12)}',
            '.lyb-control>.lyb-pill-seg>span[aria-hidden=true],.lyb-control>.lyb-pill-seg>button{border-radius:999px;corner-shape:round}',
            '.lyb-control--narrow{max-width:160px}',
            '.lyb-control>*{flex:1;min-width:0}',
            '.lyb-input{box-sizing:border-box;width:100%;height:28px;padding:2.5px 8px;border:.5px solid var(--lyb-input-border);border-radius:var(--lyb-radius-md);background:var(--lyb-input-bg);color:var(--lyb-fg);font:inherit;font-size:13px;line-height:1.5;-webkit-appearance:none;appearance:none}',
            '.lyb-input:focus-visible{outline:none;border-color:var(--lyb-focus)}',
            '.lyb-panel input::placeholder,.lyb-panel textarea::placeholder{color:var(--lyb-fg-tertiary);font-size:13px;opacity:1}',
            '.lyb-input:disabled{color:var(--lyb-fg-tertiary);-webkit-text-fill-color:var(--lyb-fg-tertiary);cursor:default}',
            '.lyb-textarea{box-sizing:border-box;width:100%;min-height:60px;resize:vertical;padding:2.5px 8px;border:.5px solid var(--lyb-input-border);border-radius:var(--lyb-radius-md);background:var(--lyb-input-bg);color:var(--lyb-fg);font:inherit;font-size:13px;line-height:1.5}',
            '.lyb-textarea:focus-visible{outline:none;border-color:var(--lyb-focus)}',
            '.lyb-textarea:disabled{color:var(--lyb-fg-tertiary);-webkit-text-fill-color:var(--lyb-fg-tertiary);cursor:default}',
            '.lyb-textarea--short{min-height:28px}',
            '.lyb-ws-wrap{display:flex;flex-direction:column;gap:6px;min-width:0}',
            '.lyb-ws-input{position:relative;min-width:0}',
            '.lyb-ws-input input{padding-right:36px!important}',
            '.lyb-ws-input>.lyb-ws-toggle{position:absolute;right:0;top:0;bottom:0;width:34px;padding:0;display:flex;align-items:center;justify-content:center;border:0;background:none;color:var(--lyb-fg-secondary);cursor:pointer;flex:none;min-width:0;-webkit-tap-highlight-color:transparent}',
            '.lyb-ws-toggle .lyb-chev{width:14px;height:14px;transform:rotate(90deg)}',
            '.lyb-ws-toggle[aria-expanded="true"] .lyb-chev{transform:rotate(270deg)}',
            '.lyb-ws-toggle:active{opacity:.6}',
            '.lyb-ws-toggle:disabled{opacity:.45}',
            '.lyb-ws-menu{display:flex;flex-direction:column;gap:2px;padding:4px;border:.5px solid var(--lyb-input-border);border-radius:var(--lyb-radius-md);background:var(--lyb-input-bg);box-shadow:0 6px 16px rgba(0,0,0,.12);max-height:200px;overflow-y:auto}',
            '.lyb-ws-option{display:block;width:100%;box-sizing:border-box;padding:6px 8px;border:0;border-radius:6px;background:none;color:var(--lyb-fg);font:inherit;font-size:12px;line-height:1.5;text-align:left;word-break:break-all;cursor:pointer}',
            '.lyb-ws-option:active{background:var(--lyb-well-bg)}',
            '.lyb-link-btn{cursor:pointer;border:none;background:none;color:var(--lyb-focus);padding:0 0 0 4px;font:inherit;font-size:12px;text-decoration:underline}',
            '.lyb-link-btn:disabled{opacity:.45;cursor:not-allowed;text-decoration:none}',
            '.lyb-actions{display:flex;align-items:center;gap:8px;flex:none;margin-left:auto;white-space:nowrap}',
            '.lyb-actions button{background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 78%,transparent),color-mix(in srgb,#2bb673 58%,transparent))!important;border:.5px solid color-mix(in srgb,var(--lyb-focus) 55%,transparent)!important;border-radius:var(--lyb-radius-md);color:#fff!important;backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4);-webkit-tap-highlight-color:transparent;transition:background .12s ease,transform .12s ease}',
            '.lyb-actions button *{color:#fff!important}',
            '.lyb-actions button:hover,.lyb-actions button:focus,.lyb-actions button:focus-visible{background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 78%,transparent),color-mix(in srgb,#2bb673 58%,transparent))!important;color:#fff!important;outline:none!important;}',
            '.lyb-actions button:active{background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 92%,transparent),color-mix(in srgb,#2bb673 72%,transparent))!important;transform:scale(.9)}',
            '.lyb-actions button:disabled,.lyb-actions button:disabled *{opacity:.45;color:var(--lyb-input-bg)!important}',
            '.lyb-actions--danger button:last-child{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 82%,transparent),color-mix(in srgb,#b42318 62%,transparent))!important;border-color:color-mix(in srgb,#e5484d 60%,transparent)!important;color:#fff!important}',
            '.lyb-actions--danger button:last-child *{color:#fff!important}',
            '.lyb-actions--danger button:last-child:hover,.lyb-actions--danger button:last-child:focus,.lyb-actions--danger button:last-child:focus-visible{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 92%,transparent),color-mix(in srgb,#b42318 74%,transparent))!important;color:#fff!important}',
            '.lyb-actions--danger button:last-child:active{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 100%,transparent),color-mix(in srgb,#8f1d15 82%,transparent))!important;transform:scale(.9)}',
            '.lyb-panel .lyb-head .lyb-head-actions{display:flex;align-items:center;gap:8px;width:auto;margin-left:auto;justify-content:flex-end;white-space:nowrap}',
            '.lyb-panel .lyb-head .lyb-head-actions button{display:inline-flex;align-items:center;justify-content:center;height:24px;padding:0 8px;border-radius:12px;corner-shape:round;background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 78%,transparent),color-mix(in srgb,#2bb673 58%,transparent));border:.5px solid color-mix(in srgb,var(--lyb-focus) 55%,transparent);color:#fff;white-space:nowrap;box-shadow:0 1px 2px rgba(0,0,0,.08);backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4);-webkit-tap-highlight-color:transparent;transition:background .12s ease,transform .12s ease}',
            '.lyb-panel .lyb-head .lyb-head-actions button *{color:#fff!important}',
            '.lyb-panel .lyb-head .lyb-head-actions button:hover,.lyb-panel .lyb-head .lyb-head-actions button:focus,.lyb-panel .lyb-head .lyb-head-actions button:focus-visible{background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 78%,transparent),color-mix(in srgb,#2bb673 58%,transparent));color:#fff;outline:none;box-shadow:0 1px 2px rgba(0,0,0,.08)}',
            '.lyb-panel .lyb-head .lyb-head-actions button:active{background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 92%,transparent),color-mix(in srgb,#2bb673 72%,transparent));transform:scale(.9)}',
            '.lyb-panel .lyb-head .lyb-head-actions button:disabled,.lyb-panel .lyb-head .lyb-head-actions button:disabled *{opacity:.45;color:var(--lyb-input-bg)}',
            '.lyb-panel .lyb-head .lyb-head-actions button.lyb-restart-btn{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 82%,transparent),color-mix(in srgb,#b42318 62%,transparent));border-color:color-mix(in srgb,#e5484d 60%,transparent);color:#fff}',
            '.lyb-panel .lyb-head .lyb-head-actions button.lyb-restart-btn *{color:#fff!important}',
            '.lyb-panel .lyb-head .lyb-head-actions button.lyb-restart-btn:hover,.lyb-panel .lyb-head .lyb-head-actions button.lyb-restart-btn:focus,.lyb-panel .lyb-head .lyb-head-actions button.lyb-restart-btn:focus-visible{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 92%,transparent),color-mix(in srgb,#b42318 74%,transparent));color:#fff}',
            '.lyb-panel .lyb-head .lyb-head-actions button.lyb-restart-btn:active{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 100%,transparent),color-mix(in srgb,#8f1d15 82%,transparent));transform:scale(.9)}',
            '.lyb-modal-mask{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.32)}',
            '.lyb-modal{width:min(420px,86vw);padding:18px;border-radius:var(--lyb-radius-md);border:.5px solid color-mix(in srgb,var(--lyb-fg) 30%,transparent);background:color-mix(in srgb,var(--lyb-fg) 82%,transparent);-webkit-backdrop-filter:blur(24px) saturate(1.6);backdrop-filter:blur(24px) saturate(1.6);display:flex;flex-direction:column;gap:14px}',
            '.lyb-modal-text{margin:0;font-size:14px;line-height:1.6;color:var(--lyb-input-bg)}',
            '.lyb-modal-meta{display:flex;align-items:center;margin:0}',
            '.lyb-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin:0}',
            '.lyb-switch{box-sizing:border-box;position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;corner-shape:round;background:var(--dsw-alias-border-l3,rgba(128,128,128,.4));cursor:pointer}',
            '.lyb-switch:disabled{cursor:default;opacity:.5}',
            '.lyb-switch[aria-checked=true]{background:var(--dsw-alias-label-secondary,#65676b)}',
            '.lyb-switch-thumb{display:block;width:16px;height:16px;border-radius:50%;corner-shape:round;background:var(--dsw-alias-label-primary-foreground,#fff);transition:transform .12s ease}',
            '.lyb-switch[aria-checked=true] .lyb-switch-thumb{transform:translate(16px)}',
            '@media (prefers-color-scheme: dark){.lyb-switch[aria-checked=true] .lyb-switch-thumb{background:#17181a}}',
            '.lyb-segmented{display:inline-flex;gap:2px;padding:3px;border-radius:var(--lyb-radius-md);background:var(--lyb-well-bg);max-width:100%}',
            '.lyb-segmented-tab{box-sizing:border-box;height:26px;padding:0 12px;border:0;border-radius:var(--lyb-radius-sm);background:transparent;color:var(--lyb-fg-secondary);font:inherit;font-size:13px;font-weight:500;line-height:20px;cursor:pointer;white-space:nowrap}',
            '.lyb-segmented-tab[aria-selected=true]{background:var(--lyb-input-bg);color:var(--lyb-fg);box-shadow:0 1px 2px rgba(0,0,0,.08)}',
            '.lyb-segmented-tab:disabled{cursor:default;opacity:.4}',
            '.lyb-secret-row{display:flex;align-items:center;gap:10px;min-width:0}',
            '.lyb-secret-row>.lyb-control{flex:1 1 auto;min-width:0;max-width:520px}',
            '.lyb-secret-row>*:last-child{flex:none}',
            '.lyb-badge{display:inline-flex;align-items:center;border:.5px solid var(--dsw-alias-border-l3,rgba(128,128,128,.4));border-radius:999px;corner-shape:round;padding:0 8px;font-size:11px;line-height:18px;color:var(--lyb-fg-secondary);white-space:nowrap}',
            '.lyb-badge--strong{background:var(--lyb-well-bg);border-color:transparent;color:var(--lyb-fg)}',
            '.lyb-btn{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:32px;padding:0 12px;border:0;border-radius:var(--lyb-radius-md);background:transparent;color:var(--lyb-fg);font:inherit;font-size:13px;line-height:20px;cursor:pointer;white-space:nowrap}',
            '.lyb-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12))}',
            '.lyb-btn:disabled{cursor:not-allowed;opacity:.4}',
            '.lyb-btn--primary{background:var(--dsw-alias-label-primary,#17181a);color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:500}',
            '.lyb-btn--primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,#3c3c3d)}',
            '@media (prefers-color-scheme: dark){.lyb-btn--primary{background:var(--dsw-alias-label-primary,#eceef2);color:var(--dsw-alias-label-primary-foreground,#17181a)}}',
            '.lyb-field-head--mode>.lyb-s1{margin-left:auto}',
            '.lyb-s1{position:relative;display:inline-flex;flex:none;gap:2px;padding:2px;margin-top:-4px;margin-bottom:-4px;border:.5px solid var(--lyb-hairline);border-radius:999px;corner-shape:round;background:color-mix(in srgb,var(--lyb-input-bg) 68%,transparent);max-width:100%;box-sizing:border-box}',
            '.lyb-s1 .lyb-tabs-indicator{top:3px;bottom:3px;border-radius:999px;corner-shape:round}',
            '.lyb-s1-tab{position:relative;z-index:1;box-sizing:border-box;height:22px;padding:0 8px;border:0;border-radius:999px;corner-shape:round;background:transparent;color:var(--lyb-fg-secondary);font:inherit;font-size:12.5px;font-weight:500;line-height:20px;cursor:pointer;white-space:nowrap;transition:color .18s ease}',
            '.lyb-s1-tab[aria-selected=true]{color:var(--lyb-fg);font-weight:600}',
            '.lyb-s1-tab:disabled{cursor:default;opacity:.4}',
            '@media (max-width: 560px){.lyb-head{padding:12px 16px 0}.lyb-body{padding:16px 16px 24px}.lyb-control,.lyb-control--narrow{max-width:none;width:100%}.lyb-control>[role=tablist]{display:flex;width:100%;box-sizing:border-box;overflow:hidden}.lyb-control>[role=tablist]>button{flex:1 1 0;min-width:0;padding:0 6px;font-size:12px;overflow:hidden;text-overflow:ellipsis}}',
        ].join('\n');
        function syncStyleTag() {
            if (typeof document === 'undefined' || document.head == null)
                return;
            var stale = document.querySelectorAll('style[data-plugin="' + PLUGIN_ID + '"]');
            var tag = stale.length > 0 ? stale[0] : null;
            for (var index = tag != null ? 1 : 0; index < stale.length; index++)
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
            var localeState = React.useState(0);
            var setLocaleTick = localeState[1];
            var snapshotState = React.useState(null);
            var snapshot = snapshotState[0];
            var setSnapshot = snapshotState[1];
            var draftState = React.useState(null);
            var draft = draftState[0];
            var setDraft = draftState[1];
            var busyState = React.useState(false);
            var busy = busyState[0];
            var setBusy = busyState[1];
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
            var toolPermModeState = React.useState('restricted');
            var toolPermMode = toolPermModeState[0];
            var setToolPermMode = toolPermModeState[1];
            var workspaceMenuState = React.useState('');
            var workspaceMenuKey = workspaceMenuState[0];
            var setWorkspaceMenuKey = workspaceMenuState[1];
            var workspaces = workspacesState[0];
            var setWorkspaces = workspacesState[1];
            var restartState = React.useState(false);
            var restartArmed = restartState[0];
            var setRestartArmed = restartState[1];
            var confirmResetState = React.useState(false);
            var confirmReset = confirmResetState[0];
            var setConfirmReset = confirmResetState[1];
            var clockState = React.useState(Date.now());
            var clockNow = clockState[0];
            var setClockNow = clockState[1];
            var mountedRef = React.useRef(true);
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
            var liveTurnsState = React.useState(null);
            var liveTurns = liveTurnsState[0];
            var setLiveTurns = liveTurnsState[1];
            var activeLocale = String(clientCtx?.locale?.getLocale?.()?.active ?? 'zh');
            var en = activeLocale.toLowerCase().indexOf('en') === 0;
            var meta = snapshot != null ? snapshot.meta : EMPTY_META;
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
                var numberOr = function (key, fallback) {
                    var raw = draft[key] != null && draft[key] !== '' ? draft[key] : (meta.defaults != null ? meta.defaults[key] : undefined);
                    var value = Number(raw);
                    return Number.isFinite(value) && value >= 0 ? value : fallback;
                };
                var gapBase = numberOr(keys[0], 150);
                var gapJitter = numberOr(keys[1], 0.25);
                var gapMin = numberOr(keys[2], 400);
                var gapMax = numberOr(keys[3], 6000);
                var sampleParts = '早上好呀，今天起这么早。\n\n早饭想吃什么？我去做。\n\n那我先煎两个蛋。'.split(/\n[ \t]*\n/).map(function (part) { return part.trim(); }).filter(function (part) { return part !== ''; });
                var gapTexts = sampleParts.slice(1).map(function (part) {
                    var raw = part.length * gapBase;
                    var lo = Math.round(Math.min(gapMax, Math.max(gapMin, raw * (1 - gapJitter))));
                    var hi = Math.round(Math.min(gapMax, Math.max(gapMin, raw * (1 + gapJitter))));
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
                setBusy(true);
                setError(null);
                return Promise.resolve(remote.getSettings()).then(function (result) {
                    if (!mountedRef.current)
                        return false;
                    var snap = unwrap(result);
                    setSnapshot(snap);
                    setDraft(draftFromSnapshot(snap));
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
                }).then(function (ok) {
                    if (mountedRef.current)
                        setBusy(false);
                    return ok;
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
                if (error == null && notice === '')
                    return undefined;
                var timer = setTimeout(function () {
                    if (!mountedRef.current)
                        return;
                    setError(null);
                    setNotice('');
                }, TOAST_AUTO_DISMISS_MS);
                return function () { clearTimeout(timer); };
            }, [error, notice]);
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
                if (remote == null || snapshot == null || typeof remote.getSettings !== 'function')
                    return undefined;
                var stopped = false;
                var timer = null;
                function poll() {
                    Promise.resolve(remote.getSettings()).then(function (result) {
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
                    Promise.resolve(remote.getQqLoginState()).then(function (result) {
                        if (stopped)
                            return;
                        var state = unwrap(result);
                        setQqLogin(state);
                        var fast = state != null && state.ok === true && state.isLogin !== true;
                        timer = setTimeout(poll, fast ? 1200 : 2000);
                    }).catch(function (cause) {
                        if (stopped)
                            return;
                        setQqLogin({ ok: false, error: describeError(cause) });
                        timer = setTimeout(poll, 5000);
                    });
                }
                poll();
                return function () { stopped = true; if (timer != null)
                    clearTimeout(timer); };
            }, [activeTab, snapshot]);
            if (remote == null) {
                return h('div', { className: 'lyb-panel' }, h('div', { className: 'lyb-head' }, h('div', { className: 'lyb-title-row' }, h(SettingsSectionIcon, { size: 20 }), h('h2', { className: 'lyb-title' }, t('settings.title')))), h('div', { className: 'lyb-body' }, h('p', { className: 'lyb-error', role: 'alert' }, remoteError != null ? remoteError : t('remote.unavailable'))));
            }
            if (snapshot == null || draft == null) {
                return h('div', { className: 'lyb-panel' }, h('div', { className: 'lyb-head' }, h('div', { className: 'lyb-title-row' }, h(SettingsSectionIcon, { size: 20 }), h('h2', { className: 'lyb-title' }, t('settings.title')))), h('div', { className: 'lyb-body' }, error != null ? h('p', { className: 'lyb-error', role: 'alert' }, t('status.error') + '：' + error) : null, h('div', { className: 'lyb-actions' }, error != null ? h(UI.Button, { variant: 'outline', size: 'sm', disabled: busy, onClick: function () { loadSnapshot(); } }, t('common.retry')) : h('span', { className: 'lyb-hint' }, t('settings.loading')))));
            }
            var byKey = fieldMap(meta);
            var config = snapshot.config ?? {};
            var computed = computePatch(draft, config, meta, { softDefaults: accessibilitySoftDefaultsOf(accessibilityState) });
            var dirtyCount = Object.keys(computed.patch).length;
            var invalidNumbers = invalidNumberMap(draft, meta);
            var invalidKeys = Object.keys(invalidNumbers).concat(computed.invalidKeys.filter(function (key) { return invalidNumbers[key] == null; }));
            var invalidCount = invalidKeys.length;
            var invalidLabels = invalidKeys.map(function (key) {
                var field = byKey[key] != null ? byKey[key] : meta.groups.reduce(function (found, group) { return found != null ? found : (group.fields.filter(function (f) { return f.key === key; })[0] ?? null); }, null);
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
                setBusy(true);
                Promise.resolve(remote.updateSettings(patch, snapshot.revision)).then(function (result) {
                    if (!mountedRef.current)
                        return;
                    var next = unwrap(result);
                    setSnapshot(next);
                    setDraft(draftFromSnapshot(next));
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
                }).then(function () { if (mountedRef.current)
                    setBusy(false); });
            }
            function resetPlan() {
                if (snapshot == null || meta == null)
                    return null;
                var defaultsDraft = draftFromDefaults(meta);
                var keepKeys = ['botQQ', 'adminUsers', 'allowAllUsers', 'allowAllGroups', 'allowFrom', 'groupAllowFrom', 'wakeNamesAdmin', 'wakeNamesMember', 'dmPromptMode', 'dmPromptFile', 'dmPromptDirs', 'groupPromptMode', 'groupPromptFile', 'groupPromptDirs', 'workspacePath', 'groupWorkspacePath', 'mode', 'url', 'reverseUrl', 'napcatUrl', 'napcatToken', 'accessToken', 'assetDirEnabled', 'assetDir', 'mediaDirEnabled', 'mediaDir', 'stateDir'];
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
                if (busy || remote == null || snapshot == null || meta == null)
                    return;
                var plan = resetPlan();
                if (plan == null)
                    return;
                setConfirmReset(false);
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
                if (busy || snapshot == null || draft == null || remote == null)
                    return;
                if (invalidCount > 0) {
                    setError(format(t('save.badNumber'), { keys: invalidLabels.join('、') }));
                    return;
                }
                if (dirtyCount === 0) {
                    setNotice(t('save.noChanges'));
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
                    setConflictKeys(merged.conflictKeys);
                    if (fresh.accessibilityPending === true && typeof remote.getAccessibilityState === 'function')
                        trackAccessibility(fresh.config != null && fresh.config.androidAccessibilityEnabled === true);
                    else
                        refreshAccessibility(fresh);
                    var message = t('conflict.title');
                    if (merged.keptCount > 0)
                        message += ' ' + format(t('conflict.kept'), { count: merged.keptCount });
                    setError(message);
                }).catch(function (cause) {
                    if (mountedRef.current)
                        setError(describeError(cause));
                });
            }
            function handleRestart() {
                if (busy || remote == null)
                    return;
                if (!restartArmed) {
                    setRestartArmed(true);
                    setTimeout(function () { if (mountedRef.current)
                        setRestartArmed(false); }, 3000);
                    return;
                }
                setRestartArmed(false);
                setBusy(true);
                setError(null);
                setNotice('');
                Promise.resolve(remote.restartHost()).then(function (result) {
                    if (!mountedRef.current)
                        return;
                    var value = unwrap(result);
                    if (value != null && value.restarting === true)
                        setNotice(t('restart.sent'));
                }).catch(function (cause) {
                    if (mountedRef.current)
                        setError(describeError(cause));
                }).then(function () { if (mountedRef.current)
                    setBusy(false); });
            }
            function effectBadge(field) {
                if (effectKeys.indexOf(field.key) < 0)
                    return null;
                var label = 'field.newSessionEffect';
                var title = 'field.newSessionEffectTitle';
                return h(UI.Tag, { tone: 'neutral' }, h('span', { title: t(title) }, t(label)));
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
                var value = draft[field.key];
                var label = fieldLabelOf(field);
                var note = fieldNoteOf(field);
                var overwritten = conflictKeys.indexOf(field.key) >= 0;
                var rowClass = 'lyb-field' + (isSubordinate(field) ? ' lyb-field--nodivider' : '') + (field.dividerBefore === true ? ' lyb-field--divider' : '');
                var head = field.hideLabel === true && note == null && !overwritten && effectKeys.indexOf(field.key) < 0
                    ? null
                    : h('div', { className: 'lyb-field-head' }, h('span', { className: 'lyb-label' }, label), effectBadge(field), note != null ? h('span', { className: 'lyb-label-note' }, note) : null);
                var hintNode = renderHint(field);
                function capsuleOptions(fieldKey, fieldOptions, fieldValue, fieldLabel, changeField) {
                    var targetField = changeField != null ? changeField : field;
                    return h('div', { className: 'lyb-s1', role: 'tablist', 'aria-label': fieldLabel }, h('span', { key: 'indicator', className: 'lyb-tabs-indicator', 'aria-hidden': 'true', ref: function (node) { capsuleIndicatorRefs.current[fieldKey] = node; } }), fieldOptions.map(function (option) {
                        var selected = fieldValue === option;
                        return h('button', {
                            key: option, type: 'button', role: 'tab', 'aria-selected': selected,
                            className: 'lyb-s1-tab', disabled: busy === true,
                            ref: function (node) { capsuleButtonRefs.current[fieldKey + ':' + option] = node; },
                            onClick: function () { if (busy !== true)
                                onChange(targetField, option); },
                        }, optionLabel(targetField, option));
                    }));
                }
                var inlineOptions = field.type === 'enum' && Array.isArray(field.options) ? field.options : [];
                if (field.type === 'enum' && (field.key === 'mode' || inlineOptions.length <= 2)) {
                    return h('div', { className: rowClass, key: field.key }, h('div', { className: 'lyb-field-head lyb-field-head--mode' }, h('span', { className: field.key === 'mode' ? 'lyb-sec-title' : 'lyb-label' }, label), effectBadge(field), note != null ? h('span', { className: 'lyb-label-note' }, note) : null, capsuleOptions(field.key, inlineOptions, String(value == null ? '' : value), label)), hintNode);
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
                        value: String(draft[promptDataKey] == null ? '' : draft[promptDataKey]), disabled: busy,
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
                    return h('div', { className: rowClass + ' lyb-field--row', key: field.key }, h('div', { className: 'lyb-field-text' }, head, hintNode), h(UI.Switch, { checked: value === true, onChange: function (next) { onChange(field, next === true); }, label: label, disabled: busy }));
                }
                var control = null;
                if (field.type === 'enum' || (field.type === 'string' && Array.isArray(field.options) && field.options.length > 0)) {
                    var options = Array.isArray(field.options) ? field.options : [];
                    control = h('div', { className: 'lyb-control' }, h(UI.SegmentedControl, {
                        id: 'seg-' + field.key,
                        value: String(value == null ? '' : value),
                        options: options.map(function (option) { return { value: option, label: optionLabel(field, option) }; }),
                        onChange: function (next) { onChange(field, next); },
                        label: label, disabled: busy, className: 'lyb-pill-seg',
                    }));
                }
                else if (field.type === 'secret') {
                    var secretValue = String(value == null ? '' : value);
                    return h('div', { className: 'lyb-field', key: field.key }, h('div', { className: 'lyb-field-head' }, h('span', { className: 'lyb-label' }, label), h(UI.Tag, { tone: 'neutral' }, secretValue !== '' ? t('secret.set') : t('secret.unset'))), h('div', { className: 'lyb-secret-row' }, h('div', { className: 'lyb-control' }, h('input', {
                        className: 'lyb-input',
                        type: field.key === 'napcatToken' ? 'password' : 'text', autoComplete: 'off', spellCheck: false, autoCapitalize: 'off', autoCorrect: 'off',
                        style: field.key === 'napcatToken' ? undefined : { WebkitTextSecurity: 'disc' },
                        value: secretValue, disabled: busy,
                        placeholder: fieldPlaceholder(field) ?? t('field.accessToken.securityHint'),
                        'aria-label': label,
                        onChange: function (event) { onChange(field, event.target.value); },
                    })), h('button', { type: 'button', className: 'lyb-inline-btn', disabled: busy || secretValue === '', onClick: function () { onChange(field, ''); } }, t('secret.clear'))));
                }
                else if (field.type === 'stringArray') {
                    var shortArray = field.oneLine === true;
                    control = h('div', { className: 'lyb-control' }, h('textarea', {
                        className: 'lyb-textarea' + (shortArray ? ' lyb-textarea--short' : ''), rows: shortArray ? 1 : 2,
                        value: String(value == null ? '' : value), disabled: busy, placeholder: fieldPlaceholder(field),
                        onChange: function (event) { onChange(field, event.target.value); },
                        'aria-label': label !== '' ? label : String(field.key),
                    }));
                }
                else if (field.type === 'number') {
                    control = h('div', { className: field.fullWidth === true || field.pair === true ? 'lyb-control' : 'lyb-control lyb-control--narrow' }, h('input', {
                        className: 'lyb-input',
                        type: 'text', value: String(value == null ? '' : value), disabled: busy,
                        placeholder: fieldPlaceholder(field),
                        onChange: function (event) { onChange(field, event.target.value); },
                        'aria-invalid': invalidNumbers[field.key] != null ? true : undefined,
                        'aria-label': label,
                    }));
                }
                else {
                    var textInput = h('input', {
                        className: 'lyb-input',
                        type: 'text', value: String(value == null ? '' : value), disabled: busy,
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
                            type: 'button', className: 'lyb-ws-toggle', disabled: busy, 'aria-label': t('workspace.pick'), 'aria-expanded': wsOpen,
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
                    var manualCount = manualRaw.split(/[\n,，;；、､]+/).map(function (part) { return part.trim(); }).filter(function (part) { return part !== ''; }).length;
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
                Promise.resolve(remote.refreshQqLoginQrcode()).then(function (result) {
                    if (mountedRef.current)
                        setQqLogin(unwrap(result));
                }).catch(function (cause) {
                    if (mountedRef.current)
                        setQqLogin({ ok: false, error: describeError(cause) });
                }).then(function () { if (mountedRef.current)
                    setLoginBusy(false); });
            }
            function openWebui() {
                var ready = snapshot != null && typeof snapshot.webuiLoginUrl === 'string' ? snapshot.webuiLoginUrl : '';
                if (ready !== '') {
                    window.open(ready, '_blank', 'noopener,noreferrer');
                    return;
                }
                var raw = String((draft != null && draft.napcatUrl) || (snapshot != null && snapshot.config != null && snapshot.config.napcatUrl) || '').trim();
                if (raw === '')
                    return;
                window.open(/^https?:\/\//i.test(raw) ? raw : 'http://' + raw, '_blank', 'noopener,noreferrer');
            }
            function renderLoginCard() {
                var state = qqLogin;
                var online = state != null && state.ok === true && state.isLogin === true;
                var statusText = t('login.scanHint');
                if (state == null)
                    statusText = t('login.checking');
                else if (state.ok === true && state.loginPhase === 'qrcode_scanned')
                    statusText = t('login.scanned');
                else if (state.ok === true && state.loginPhase === 'initializing')
                    statusText = t('login.initializing');
                else if (state.ok === true && state.loginPhase === 'reconnecting')
                    statusText = t('login.reconnecting');
                var errorText = state != null && state.ok !== true ? String(state.error ?? '') : state != null && state.loginError ? String(state.loginError) : '';
                var qr = state != null && state.qr != null && typeof state.qr.size === 'number' && Array.isArray(state.qr.cells) ? state.qr : null;
                var needQrScan = state != null && state.ok === true && state.isLogin !== true
                    && state.loginPhase !== 'qrcode_scanned' && state.loginPhase !== 'initializing' && state.loginPhase !== 'reconnecting';
                var nodes = [];
                if (!online) {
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
                var openBtn = h('button', { type: 'button', className: 'lyb-inline-btn', onClick: openWebui }, t('login.open'));
                nodes.push(renderField(byKey['napcatUrl'], openBtn), renderField(byKey['napcatToken']));
                return nodes;
            }
            function booleanCapsule(field, checked, fieldLabel) {
                return h('div', { className: 'lyb-s1', role: 'tablist', 'aria-label': fieldLabel }, h('span', { key: 'indicator', className: 'lyb-tabs-indicator', 'aria-hidden': 'true', ref: function (node) { capsuleIndicatorRefs.current[field.key] = node; } }), [true, false].map(function (option) {
                    return h('button', {
                        key: String(option), type: 'button', role: 'tab', 'aria-selected': checked === option,
                        className: 'lyb-s1-tab', disabled: busy === true,
                        ref: function (node) { capsuleButtonRefs.current[field.key + ':' + String(option)] = node; },
                        onClick: function () { if (busy !== true)
                            onChange(field, option); },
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
                for (var i = 0; i < group.fields.length;) {
                    var current = group.fields[i];
                    var next = i + 1 < group.fields.length ? group.fields[i + 1] : null;
                    if (hiddenKeys[current.key] === true) {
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
                    if (group.id === 'behavior' && current.key === 'sendErrorNotice') {
                        i += 1;
                        continue;
                    }
                    var firstNode = renderField(current);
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
                var noticePolicy = draft.newMessagePolicy;
                var noticeBlocks = [];
                var noticeSectionRows = [];
                var noticeSectionCount = 0;
                for (const noticeMeta of meta.notices) {
                    if ((noticeMeta.group != null ? noticeMeta.group : 'behavior') !== group.id)
                        continue;
                    if (noticeMeta.showIf != null && draft[noticeMeta.showIf.key] !== noticeMeta.showIf.value)
                        continue;
                    if (noticeMeta.showUnlessZero != null && Number(draft[noticeMeta.showUnlessZero]) === 0)
                        continue;
                    if (noticeMeta.key === 'queue' && noticePolicy !== 'queue')
                        continue;
                    if (noticeMeta.key === 'steerAccepted' && noticePolicy === 'queue')
                        continue;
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
                    const rows = [
                        h('div', { className: 'lyb-field lyb-field--row' + (noticeMeta.noDivider === true ? ' lyb-field--nodivider' : ''), key: 'nt-' + noticeMeta.key }, h('div', { className: 'lyb-field-text' }, h('div', { className: 'lyb-field-head' }, h('span', { className: 'lyb-label' }, nLabel), (!en && noticeMeta.labelNote != null) ? h('span', { className: 'lyb-label-note' }, noticeMeta.labelNote) : null)), h(UI.Switch, { checked: on, label: nLabel, disabled: busy, onChange: function () { if (!busy)
                                setState({ on: !on }); } })),
                    ];
                    if (on) {
                        const oneLine = noticeMeta.key === 'answerAccepted' || noticeMeta.key === 'approvalAccepted' || noticeMeta.key === 'rateLimited';
                        rows.push(h('div', { className: 'lyb-field lyb-field--nodivider', key: 'ntx-' + noticeMeta.key }, h('textarea', {
                            className: 'lyb-textarea' + (oneLine ? ' lyb-textarea--short' : ''), rows: oneLine ? 1 : 2,
                            value: String(state.text == null ? '' : state.text), disabled: busy, placeholder: noticeMeta.def,
                            onChange: function (event) { setState({ text: event.target.value }); },
                            'aria-label': format(t('notice.textAria'), { label: nLabel }),
                        })));
                    }
                    if (group.notices === true) {
                        noticeSectionRows.push(...rows);
                        noticeSectionCount += 1;
                        continue;
                    }
                    let at = nodes.length;
                    if (noticeMeta.afterField != null && indexByKey[noticeMeta.afterField] != null)
                        at = indexByKey[noticeMeta.afterField] + 1;
                    if (noticeMeta.beforeField != null && indexByKey[noticeMeta.beforeField] != null)
                        at = indexByKey[noticeMeta.beforeField];
                    noticeBlocks.push({ at: at, rows: rows });
                }
                if (noticeBlocks.length > 0) {
                    noticeBlocks.sort(function (a, b) { return a.at - b.at; });
                    var shifted = 0;
                    for (var block of noticeBlocks) {
                        var insertAt = block.at + shifted;
                        nodes.splice(insertAt, 0, ...block.rows);
                        shifted += block.rows.length;
                    }
                }
                if (group.notices === true) {
                    var errorNoticeNode = renderField(byKey['sendErrorNotice']);
                    if (errorNoticeNode != null) {
                        noticeSectionRows.push(errorNoticeNode);
                        noticeSectionCount += 1;
                    }
                }
                if (group.notices === true && noticeSectionRows.length > 0) {
                    var noticesOpenKey = group.id + ':notices';
                    var noticesExpanded = sectionOpen[noticesOpenKey] === true;
                    nodes.push(h('section', { className: 'lyb-sec' + (noticesExpanded ? ' open' : ''), key: 'sec-notices', 'data-section': 'notices' }, h('button', {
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
                        if (targetSection.id === 'tool-permissions') {
                            var modeKeys = targetSection.keys.filter(function (key) {
                                var restrictedKey = key.indexOf('memberTool') === 0 || key === 'memberNapcatActions';
                                return toolPermMode === 'global' ? !restrictedKey : restrictedKey;
                            });
                            var modeItems = sectionItems(modeKeys);
                            arranged.push(h('section', { className: 'lyb-sec', key: 'sec-tool-permissions', 'data-section': 'tool-permissions' }, h('div', { className: 'lyb-subgroup-row lyb-toolperm-head' }, h('h4', { className: 'lyb-subgroup-title' }, sectionTitleOf(targetSection)), h('div', { className: 'lyb-s1', role: 'tablist', 'aria-label': sectionTitleOf(targetSection) }, h('span', { key: 'indicator', className: 'lyb-tabs-indicator', 'aria-hidden': 'true', ref: function (node) { capsuleIndicatorRefs.current.__toolPermMode = node; } }), [
                                { value: 'restricted', label: t('tools.restricted') },
                                { value: 'global', label: t('tools.global') },
                            ].map(function (option) {
                                return h('button', {
                                    key: option.value, type: 'button', role: 'tab', 'aria-selected': toolPermMode === option.value,
                                    className: 'lyb-s1-tab', disabled: busy === true,
                                    ref: function (node) { capsuleButtonRefs.current['__toolPermMode:' + option.value] = node; },
                                    onClick: function () { if (busy !== true)
                                        setToolPermMode(option.value); },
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
                if (activeTurns.length > 0) {
                    nodes = [h('p', {
                            className: 'lyb-runtime-warn', role: 'status', 'data-active-turns': activeTurns.length, key: 'active-turns',
                        }, format(t('settings.busy'), { count: activeTurns.length }))].concat(nodes);
                }
                if (group.id === 'connection') {
                    var loginAt = activeTurns.length > 0 ? 1 : 0;
                    nodes = nodes.slice(0, loginAt).concat([renderLoginCard()], nodes.slice(loginAt));
                }
                var desc = groupDesc(group);
                var children = [];
                if (group.headerless !== true) {
                    children.push(h('div', { className: 'lyb-group-head', key: 'head' }, h('h3', { className: 'lyb-group-title' }, groupTitle(group)), desc != null ? h('p', { className: 'lyb-group-desc' }, desc) : null));
                }
                return h('section', { className: 'lyb-group' + (group.headerless === true ? ' lyb-group--headerless' : ''), 'data-group': group.id, key: group.id }, children, nodes);
            }
            var tabs = meta.groups.map(function (group) { return { value: group.id, label: groupTitle(group) }; });
            var activeGroup = meta.groups.filter(function (group) { return group.id === activeTab; })[0];
            var qqOnline = qqLogin != null && qqLogin.ok === true && qqLogin.isLogin === true;
            var qqBadgeText = qqOnline ? t('login.on') : qqLogin == null ? t('login.checking') : t('login.off');
            var onebotOn = qqLogin != null && qqLogin.connected === true;
            var onebotBadgeText = qqLogin == null ? t('login.onebotChecking') : onebotOn ? t('login.onebotOn') : t('login.onebotOff');
            var headRow = h('div', { className: 'lyb-head' }, h('div', { className: 'lyb-head-row' }, h('div', { className: 'lyb-title-row' }, h(SettingsSectionIcon, { size: 20 }), h('h2', { className: 'lyb-title' }, t('settings.title'))), snapshot.entryActive === true ? null : h('span', { className: 'lyb-status-warn', title: t('effect.entryInactiveTitle') }, t('effect.entryInactive')), h('div', { className: 'lyb-badges' }, h('span', { className: 'lyb-qbadge lyb-qbadge--click' + (qqOnline ? ' on' : ''), onClick: openWebui }, h('i', null), qqBadgeText), h('span', { className: 'lyb-qbadge' + (onebotOn ? ' on' : '') }, h('i', null), onebotBadgeText), typeof snapshot.pluginVersion === 'string' && snapshot.pluginVersion !== '' ? h('span', { className: 'lyb-qbadge on' }, snapshot.pluginVersion) : null)), h('div', { className: 'lyb-head-actions' }, dirtyCount > 0 ? h(UI.Tag, { tone: 'warning' }, format(t('save.dirtyBadge'), { count: dirtyCount })) : null, h(UI.Button, { className: 'lyb-restart-btn', variant: 'outline', size: 'sm', disabled: busy, title: restartArmed ? t('restart.effect') : t('restart.title'), onClick: function () { handleRestart(); } }, restartArmed ? t('restart.confirm') : t('settings.restartHost')), h(UI.Button, { variant: 'outline', size: 'sm', disabled: busy, onClick: function () { setConfirmReset(true); } }, t('settings.reset')), h(UI.Button, { variant: 'outline', size: 'sm', disabled: busy, onClick: function () { setError(null); setNotice(''); void loadSnapshot(); } }, t('settings.reload')), h(UI.Button, {
                variant: 'primary', size: 'sm', disabled: busy || dirtyCount === 0 || invalidCount > 0,
                title: invalidCount > 0 ? format(t('save.badNumber'), { keys: invalidLabels.join('、') }) : dirtyCount === 0 ? t('save.noChangesTitle') : undefined,
                onClick: function () { save(); },
            }, t('save.submit'))), h('div', { className: 'lyb-head-row lyb-tabs-row' }, h('div', { className: 'lyb-tabs', role: 'tablist', 'aria-label': t('settings.groupsLabel') }, h('span', { key: 'indicator', className: 'lyb-tabs-indicator', 'aria-hidden': 'true', ref: tabIndicatorRef }), tabs.map(function (item) {
                return h('button', {
                    key: item.value, type: 'button', role: 'tab', 'aria-selected': item.value === activeTab,
                    className: 'lyb-tab',
                    ref: function (node) { tabButtonRefs.current[item.value] = node; },
                    onClick: function () { setActiveTab(item.value); },
                }, item.label);
            }))), (error != null || notice !== '')
                ? h('div', { className: 'lyb-toast-wrap', 'aria-live': 'polite' }, h('button', {
                    className: 'lyb-toast-close', type: 'button',
                    'aria-label': t('toast.close'), title: t('toast.close'),
                    onClick: function () { setError(null); setNotice(''); },
                }, '×'), error != null ? h('p', { className: 'lyb-error', role: 'alert' }, t('status.error') + '：' + error) : null, notice !== '' ? h('div', { className: 'lyb-notice' }, h('p', { className: 'lyb-notice-main' }, notice), notice.indexOf(t('save.done')) === 0 ? h('p', { className: 'lyb-notice-sub' }, t('save.done.detail')) : null) : null)
                : null);
            var resetPreview = confirmReset ? resetPlan() : null;
            var resetPreviewCount = resetPreview == null ? 0 : Object.keys(resetPreview.patch).length;
            var modal = !confirmReset
                ? null
                : h('div', { className: 'lyb-modal-mask', role: 'dialog', 'aria-modal': 'true' }, h('div', { className: 'lyb-modal' }, h('p', { className: 'lyb-modal-text' }, t('confirm.resetDefaults')), h('div', { className: 'lyb-modal-meta' }, h(UI.Tag, { tone: 'warning' }, format(t('confirm.resetCount'), { count: resetPreviewCount }))), h('div', { className: 'lyb-actions lyb-modal-actions lyb-actions--danger' }, h(UI.Button, { variant: 'outline', size: 'sm', disabled: busy, onClick: function () { setConfirmReset(false); } }, t('confirm.cancel')), h(UI.Button, { variant: 'primary', size: 'sm', disabled: busy, onClick: function () { resetDefaults(); } }, t('confirm.ok')))));
            return h('div', { className: 'lyb-panel' }, headRow, h('div', { className: 'lyb-body' }, activeGroup != null ? renderGroup(activeGroup) : null), modal);
        }
        function SettingsSectionIcon(props) {
            var size = props != null && typeof props.size === 'number' ? props.size : 18;
            return React.createElement('svg', {
                viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
                strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false',
            }, [
                React.createElement('rect', { key: 'head', x: 4, y: 7, width: 16, height: 11, rx: 3 }),
                React.createElement('path', { key: 'antenna', d: 'M12 3.5v3.5' }),
                React.createElement('circle', { key: 'antennaDot', cx: 12, cy: 3, r: 1, fill: 'currentColor', stroke: 'none' }),
                React.createElement('circle', { key: 'eyeL', cx: 9, cy: 12.5, r: 1.1, fill: 'currentColor', stroke: 'none' }),
                React.createElement('circle', { key: 'eyeR', cx: 15, cy: 12.5, r: 1.1, fill: 'currentColor', stroke: 'none' }),
                React.createElement('path', { key: 'mouth', d: 'M9.5 15.5h5' }),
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
            var descriptors = [
                method('getSettings', [], 'SettingsSnapshot'),
                method('updateSettings', ['patch', 'expectedRevision'], 'SettingsSnapshot'),
                method('getAccessibilityState', [], 'AccessibilityState'),
                method('listWorkspaces', [], 'WorkspaceListResult'),
                method('restartHost', [], 'RestartResult'),
                method('getQqLoginState', [], 'QqLoginState'),
                method('refreshQqLoginQrcode', [], 'QqLoginState'),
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
            var remote = null;
            var remoteError = null;
            var unmountRemote = null;
            try {
                if (ctx.remote == null || typeof ctx.remote.$mount !== 'function')
                    throw new Error('client Remote 服务不可用');
                unmountRemote = await ctx.remote.$mount(SETTINGS_REMOTE);
                remote = ctx.get('remote.' + REMOTE_NAMESPACE);
                if (remote == null)
                    remoteError = 'lingyuSettings 远端命名空间挂载后不可用';
            }
            catch (cause) {
                remote = null;
                remoteError = describeError(cause);
            }
            var disposers = [];
            var renderPanel = function (props) {
                return React.createElement(SettingsPanel, Object.assign({}, props, { remote: remote, remoteError: remoteError, clientCtx: ctx }));
            };
            disposers.push(ctx.slots.inject('main', function () {
                return ctx.slots.register({ name: 'main', key: SIDEBAR_PANEL_ID, locale: NS }, renderPanel);
            }));
            disposers.push(ctx.slots.inject('sidebar.panellist', function () {
                return ctx.slots.register({ name: 'sidebar.panellist', id: SIDEBAR_PANEL_ID, order: SIDEBAR_PANEL_ORDER, label: function () { return t('section.title'); }, locale: NS }, SettingsSectionIcon);
            }));
            return function () {
                while (disposers.length > 0) {
                    var dispose = disposers.pop();
                    if (typeof dispose === 'function')
                        dispose();
                }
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
        exports.invalidNumberMap = invalidNumberMap;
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
