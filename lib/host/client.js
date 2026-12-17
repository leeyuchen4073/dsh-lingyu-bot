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
        var hostPrimitives = null;
        try {
            var primitiveModule = require(HOST_PRIMITIVES_ID);
            hostPrimitives = primitiveModule != null && typeof primitiveModule.Switch === 'function'
                ? primitiveModule
                : primitiveModule != null && primitiveModule.default != null && typeof primitiveModule.default.Switch === 'function'
                    ? primitiveModule.default
                    : null;
        }
        catch {
            hostPrimitives = null;
        }
        var PLUGIN_ID = 'dsh-lingyu-bot';
        var REMOTE_NAMESPACE = 'lingyuSettings';
        var NS = 'bot';
        var SIDEBAR_PANEL_ID = 'lingyu-bot';
        var SIDEBAR_PANEL_ORDER = 20;
        var WORKSPACE_RETRY_COOLDOWN_MS = 10_000;
        var TOAST_AUTO_DISMISS_MS = 4000;
        var EMPTY_META = { groups: [], notices: [], numberRange: {}, defaults: {}, secretKeys: [], noticeKeys: [] };
        var LOCALE_ZH = {
            'section.title': '灵雨机器人',
            'settings.title': '灵雨机器人',
            'settings.buildMarker': '面板构建标记',
            'settings.loading': '正在加载设置…',
            'settings.reload': '重新加载',
            'settings.reset': '恢复默认',
            'settings.restartHost': '重启 App',
            'settings.groupsLabel': '设置分组',
            'settings.busy': '有 {count} 个回合正在运行，保存会热应用新设置、不打断当前回合（可继续）',
            'restart.confirm': '再点一次确认',
            'restart.title': '整 App 重启（前后端一起刷新，几秒回来）',
            'restart.effect': '整个 App 会重启，几秒回来；在途回合会中断，会话映射和历史不受影响。',
            'restart.sent': '已发出重启，App 正在重启…',
            'save.submit': '保存设置',
            'save.done': '设置已保存',
            'save.done.detail': '即时生效，不打断会话',
            'save.noChanges': '没有需要保存的变更。',
            'save.badNumber': '数字字段不合法：{keys}',
            'save.dirtyBadge': '{count} 项未保存',
            'save.noChangesTitle': '没有未保存的修改',
            'effect.entryInactive': 'dsh-lingyu-bot 条目当前未激活，保存后可能无法生效，请检查插件加载状态。',
            'effect.entryInactiveTitle': '插件条目未激活，修改可能无法生效。',
            'secret.set': '已配置（脱敏，不回显）',
            'secret.unset': '未配置',
            'secret.clear': '清除已保存的 AccessToken',
            'secret.clearPending': '保存后清空',
            'secret.clearHint': '将清除已保存的值',
            'field.accessToken.securityHint': '令牌不回显（令牌：NapCat 的 WebUI → 网络配置→Token）',
            'conflict.title': '保存冲突：设置已被其他来源修改（revision 不一致），已重新拉取最新配置，请检查后重试。',
            'conflict.kept': '已保留 {count} 项未冲突的修改，请核对后重新保存。',
            'status.error': '出错',
            'revision.label': 'revision',
            'common.retry': '重试',
            'confirm.discardChanges': '将丢弃 {count} 项未保存修改，确定继续吗？',
            'confirm.resetDefaults': '将恢复默认值并保存到配置（QQ 号、管理员/白名单、唤醒词、记忆/提示词文件、工作区路径保留），确定继续吗？',
            'confirm.cancel': '取消',
            'confirm.ok': '确定',
            'field.numberInvalid': '必须是 {range} 的有限数字',
            'field.numberEmpty': '不能为空',
            'field.remoteOverwritten': '已被其他来源修改，已同步为最新值',
            'field.newSessionEffect': '新会话生效',
            'field.newSessionEffectTitle': '改完对之后新建的会话生效',
            'field.androidAccessibilityEnabled.state.checking': '系统状态：读取中…',
            'field.androidAccessibilityEnabled.state.on': '系统状态：已开启',
            'field.androidAccessibilityEnabled.state.off': '系统状态：已关闭',
            'field.androidAccessibilityEnabled.state.unknown': '系统状态：未知（没有 root 或读取失败）',
            'field.androidAccessibilityService.auto': '自动探测：',
            'field.androidAccessibilityService.none': '未探测到（可能没有 root、或当前不是 Android）',
            'field.androidAccessibilityService.source.enabled': '来源：已启用列表',
            'field.androidAccessibilityService.source.pmdump': '来源：pm dump',
            'field.androidAccessibilityService.source.config': '来源：手动配置（覆盖自动探测）',
            'field.stringArray.placeholder.default': '分割方式：逗号、顿号、换行',
            'workspace.fetchFailed': '本次拉取 workspace 列表失败，可直接输入路径。',
            'workspace.pick': '快速填入 workspace',
            'workspace.pickPlaceholder': '选择 workspace…',
            'workspace.pickTitle': '列出宿主 workspace 注册表中的工作区；选中后点「填入」写入路径输入框（只填值，保存仍走「保存设置」按钮）',
            'workspace.apply': '填入',
            'workspace.emptyAvailable': '暂无 workspace 记录，可直接输入路径。',
            'workspace.emptyUnavailable': '无法获取 workspace 列表（宿主未提供 workspace 注册表），可直接输入路径。',
            'notice.textAria': '{label}文案',
            'toast.close': '关闭提示',
            'remote.unavailable': '设置服务不可用（lingyuSettings 未挂载），请检查 settings-remote 插件行。',
            'group.session.desc': '新会话与工作区',
            'group.behavior.desc': '回复、限流与消息处理',
            'group.media.desc': '语音、图片与媒体限额',
            'group.diagnostics.desc': '日志与调试',
        };
        var LOCALE_EN = {
            'section.title': 'LingYu Bot',
            'settings.title': 'LingYu Bot',
            'settings.buildMarker': 'Panel build marker',
            'settings.loading': 'Loading settings…',
            'settings.reload': 'Reload',
            'settings.reset': 'Reset to defaults',
            'settings.restartHost': 'Restart app',
            'settings.groupsLabel': 'Setting groups',
            'settings.busy': '{count} turn(s) are running; saving/restarting will interrupt the current turn (you can continue)',
            'restart.confirm': 'Click again to confirm',
            'restart.title': 'Restart the app (UI and host refresh together; a few seconds)',
            'restart.effect': 'The whole app restarts and returns in a few seconds; in-flight turns are interrupted, session mappings and history are untouched.',
            'restart.sent': 'Restart requested; the app is restarting…',
            'save.submit': 'Save settings',
            'save.done': 'Settings saved',
            'save.done.detail': 'Applies immediately without interrupting the conversation',
            'save.noChanges': 'Nothing to save.',
            'save.badNumber': 'Invalid number field(s): {keys}',
            'save.dirtyBadge': '{count} unsaved',
            'save.noChangesTitle': 'No unsaved changes',
            'effect.entryInactive': 'The dsh-lingyu-bot entry is inactive; saving may not take effect. Check the plugin load state.',
            'effect.entryInactiveTitle': 'Plugin entry inactive; changes may not take effect.',
            'secret.set': 'Configured (redacted)',
            'secret.unset': 'Not configured',
            'secret.clear': 'Clear the saved AccessToken',
            'secret.clearPending': 'Cleared on save',
            'secret.clearHint': 'The saved value will be cleared',
            'field.accessToken.securityHint': 'The token is never shown again (NapCat WebUI → network settings → token).',
            'conflict.title': 'Save conflict: settings were changed elsewhere (revision mismatch). The latest config was reloaded; review and save again.',
            'conflict.kept': '{count} non-conflicting edit(s) kept; review then save again.',
            'status.error': 'Error',
            'revision.label': 'revision',
            'common.retry': 'Retry',
            'confirm.discardChanges': 'Discard {count} unsaved change(s)?',
            'confirm.resetDefaults': 'Reset to defaults and save them? QQ id, admins/allowlists, wake names, memory/prompt files and workspace paths are kept.',
            'confirm.cancel': 'Cancel',
            'confirm.ok': 'OK',
            'field.numberInvalid': 'Must be a finite number {range}',
            'field.numberEmpty': 'Required',
            'field.remoteOverwritten': 'Changed elsewhere; synced to the latest value',
            'field.newSessionEffect': 'New sessions',
            'field.newSessionEffectTitle': 'Applies to sessions created after saving',
            'field.androidAccessibilityEnabled.state.checking': 'System status: checking…',
            'field.androidAccessibilityEnabled.state.on': 'System status: enabled',
            'field.androidAccessibilityEnabled.state.off': 'System status: disabled',
            'field.androidAccessibilityEnabled.state.unknown': 'System status: unknown (no root or read failed)',
            'field.androidAccessibilityService.auto': 'Auto-detected: ',
            'field.androidAccessibilityService.none': 'Not detected (no root, or not Android)',
            'field.androidAccessibilityService.source.enabled': 'Source: enabled list',
            'field.androidAccessibilityService.source.pmdump': 'Source: pm dump',
            'field.androidAccessibilityService.source.config': 'Source: manual config (overrides auto-detect)',
            'field.stringArray.placeholder.default': 'Split by comma, enumeration comma, or newline',
            'workspace.fetchFailed': 'Failed to fetch the workspace list; type the path directly.',
            'workspace.pick': 'Pick a workspace',
            'workspace.pickPlaceholder': 'Choose a workspace…',
            'workspace.pickTitle': 'Workspaces from the host registry; Apply fills the path field (save still uses Save settings)',
            'workspace.apply': 'Apply',
            'workspace.emptyAvailable': 'No workspaces yet; type the path directly.',
            'workspace.emptyUnavailable': 'Workspace list unavailable (no workspace registry on this host); type the path directly.',
            'notice.textAria': '{label} text',
            'toast.close': 'Dismiss',
            'remote.unavailable': 'Settings service unavailable (lingyuSettings not mounted); check the settings-remote row.',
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
            if (field.type === 'secret')
                return '';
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
                return String(raw == null ? '' : raw).split(/[,\uFF0C\u3001\r\n]+/).map(function (item) { return item.trim(); }).filter(function (item) { return item !== ''; });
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
        function fillWorkspacePath(draft, path, key) {
            var next = Object.assign({}, draft == null ? {} : draft);
            next[key === undefined || key === '' ? 'workspacePath' : key] = String(path == null ? '' : path);
            return next;
        }
        function computePatch(draft, config, meta, opts) {
            var options = opts ?? {};
            var cfg = config ?? {};
            var patch = {};
            var invalidKeys = [];
            var byKey = fieldMap(meta);
            for (var field of renderedFields(meta)) {
                if (field.type === 'secret' || field.readOnly === true)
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
            var secretKey = options.secretKey !== undefined && options.secretKey !== '' ? options.secretKey : (meta.secretKeys != null && meta.secretKeys.length > 0 ? meta.secretKeys[0] : 'accessToken');
            if (options.clearSecret === true)
                patch[secretKey] = '';
            else if (typeof options.secretDraft === 'string' && options.secretDraft !== '')
                patch[secretKey] = options.secretDraft;
            return { patch: patch, invalidKeys: invalidKeys };
        }
        function computeDirtyKeys(draft, config, meta, opts) {
            return Object.keys(computePatch(draft, config, meta, opts).patch);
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
                if (field.type === 'secret') {
                    merged[field.key] = '';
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
        function fallbackUi() {
            var tag = function (props) { return h('span', { className: 'lyb-badge' + (props.tone === 'neutral' ? ' lyb-badge--strong' : '') }, props.children); };
            var button = function (props) {
                return h('button', { type: 'button', className: 'lyb-btn' + (props.variant === 'primary' ? ' lyb-btn--primary' : ''), disabled: props.disabled === true, title: props.title, onClick: props.onClick }, props.children);
            };
            var switchControl = function (props) {
                return h('button', {
                    type: 'button', role: 'switch', 'aria-checked': props.checked === true, 'aria-label': props.label,
                    className: 'lyb-switch', disabled: props.disabled === true, onClick: function () { if (props.disabled !== true)
                        props.onChange(!(props.checked === true)); },
                }, h('span', { className: 'lyb-switch-thumb' }));
            };
            var checkbox = function (props) {
                return h('label', { className: 'lyb-checkbox' }, h('input', { type: 'checkbox', checked: props.checked === true, disabled: props.disabled === true, onChange: function (event) { props.onChange(event.target.checked === true); } }), h('span', null, props.label));
            };
            var segmentedControl = function (props) {
                var options = Array.isArray(props.options) ? props.options : [];
                return h('div', { className: 'lyb-segmented', role: 'tablist', 'aria-label': props.label }, options.map(function (option) {
                    return h('button', {
                        key: option.value, type: 'button', role: 'tab', 'aria-selected': option.value === props.value,
                        className: 'lyb-segmented-tab', disabled: props.disabled === true, onClick: function () { if (props.disabled !== true)
                            props.onChange(option.value); },
                    }, option.label);
                }));
            };
            var input = function (props) {
                var rest = Object.assign({}, props);
                delete rest.className;
                return h('input', Object.assign({}, rest, { className: 'lyb-input', onChange: function (event) { props.onChange(event); } }));
            };
            return { Switch: switchControl, Checkbox: checkbox, Tag: tag, Button: button, SegmentedControl: segmentedControl, Input: input };
        }
        var UI = hostPrimitives != null
            ? { Switch: hostPrimitives.Switch, Checkbox: hostPrimitives.Checkbox, Tag: hostPrimitives.Tag, Button: hostPrimitives.Button, SegmentedControl: hostPrimitives.SegmentedControl, Input: hostPrimitives.Input }
            : fallbackUi();
        var CSS = [
            '.lyb-panel{--lyb-fg:var(--dsw-alias-label-primary,#17181a);--lyb-fg-secondary:var(--dsw-alias-label-secondary,#4b4f58);--lyb-fg-tertiary:var(--dsw-alias-label-tertiary,#7f8287);--lyb-hairline:var(--dsw-alias-border-l2,rgba(0,0,0,.1));--lyb-input-border:var(--dsw-alias-border-l4,rgba(0,0,0,.16));--lyb-input-bg:var(--dsw-alias-bg-layer-1,#fff);--lyb-well-bg:var(--dsw-alias-bg-module-platform,#f5f6f7);--lyb-focus:var(--dsw-alias-state-business-primary,#4176e6);--lyb-error:var(--dsw-alias-state-error-primary,#ec1313);--lyb-warn:var(--dsw-alias-state-warn-label,#dd8629);--lyb-radius-md:var(--dsw-radius-md,12px);--lyb-radius-sm:var(--dsw-radius-sm,8px);box-sizing:border-box;width:100%;max-width:960px;margin-inline:auto;height:100%;min-height:0;display:flex;flex-direction:column;color:var(--lyb-fg);font-size:13px;line-height:1.5}',
            'body[data-ds-dark-theme] .lyb-panel{background:#000}',
            '.lyb-head{position:relative;flex:none;display:flex;flex-direction:column;gap:12px;padding:28px 24px 0}',
            '.lyb-head-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}',
            '.lyb-title{margin:0;font-size:20px;font-weight:500;line-height:28px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.lyb-status-warn{color:var(--lyb-warn);font-size:12px;line-height:18px;white-space:nowrap}',
            '.lyb-status-warn--wrap{white-space:normal}',
            '.lyb-runtime-warn{margin:0;color:var(--lyb-warn);font-size:12px;line-height:18px;white-space:normal}',
            '.lyb-group--headerless>.lyb-runtime-warn:first-child{padding-top:0}',
            '.lyb-group--headerless>.lyb-runtime-warn+.lyb-field,.lyb-group--headerless>.lyb-runtime-warn+.lyb-pair{border-top:none;padding-top:8px}',
            '.lyb-group--headerless>.lyb-runtime-warn+.lyb-subgroup-title{margin-top:0;padding-top:8px;border-top:none}',
            '.lyb-meta-row{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 12px;min-width:0}',
            '.lyb-meta{color:var(--lyb-fg-tertiary);font-size:11px;line-height:16px;white-space:nowrap}',
            '.lyb-tabs-row{display:flex;min-width:0}',
            '.lyb-tabs{position:relative;display:flex;flex:1 1 auto;gap:2px;min-width:0;max-width:100%;padding:3px;border-radius:12px;background:var(--lyb-well-bg);box-sizing:border-box}',
            '.lyb-tabs-indicator{position:absolute;top:3px;bottom:3px;left:0;border-radius:9px;background:var(--lyb-input-bg);box-shadow:0 1px 2px rgba(0,0,0,.10),0 0 0 .5px rgba(0,0,0,.04);opacity:0;pointer-events:none;transition:transform .22s cubic-bezier(.2,.8,.2,1),width .22s cubic-bezier(.2,.8,.2,1);z-index:0}',
            '.lyb-tab{position:relative;z-index:1;flex:1 1 0;min-width:0;box-sizing:border-box;height:28px;padding:0 10px;border:0;border-radius:9px;background:transparent;color:var(--lyb-fg-secondary);font:inherit;font-size:13px;font-weight:400;line-height:20px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:color .16s ease}',
            '.lyb-tab:hover{color:var(--lyb-fg)}',
            '.lyb-tab[aria-selected=true]{color:var(--lyb-fg);font-weight:600}',
            '.lyb-tab:focus-visible{outline:none;box-shadow:0 0 0 2px color-mix(in srgb,var(--lyb-focus) 35%,transparent)}',
            '.lyb-body{position:relative;flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:16px;padding:20px 24px 32px;-webkit-overflow-scrolling:touch}',
            '.lyb-error{margin:0;color:var(--lyb-error);font-size:12px;line-height:18px;white-space:pre-wrap}',
            '.lyb-notice{display:flex;flex-direction:column;gap:2px;margin:0;white-space:pre-wrap}',
            '.lyb-notice-main{margin:0;color:var(--lyb-fg);font-size:13px;line-height:18px}',
            '.lyb-notice-sub{margin:0;color:var(--lyb-fg-tertiary);font-size:11px;line-height:16px}',
            '.lyb-toast-wrap{position:absolute;top:100%;left:24px;right:24px;margin-top:8px;z-index:60;display:flex;flex-direction:column;gap:6px;padding:10px 36px 10px 14px;border-radius:var(--lyb-radius-md);border:.5px solid rgba(255,255,255,.1);background:rgba(24,24,26,.94);backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);box-shadow:0 10px 28px rgba(0,0,0,.12);pointer-events:none}',
            '.lyb-toast-wrap .lyb-notice-main{color:#fff}',
            '.lyb-toast-wrap .lyb-notice-sub{color:rgba(255,255,255,.66)}',
            '.lyb-toast-wrap .lyb-error{color:#ff8a8a}',
            'body[data-ds-dark-theme] .lyb-toast-wrap{background:rgba(252,252,253,.95);border-color:rgba(0,0,0,.08);box-shadow:0 10px 28px rgba(0,0,0,.2)}',
            'body[data-ds-dark-theme] .lyb-toast-wrap .lyb-notice-main{color:#111}',
            'body[data-ds-dark-theme] .lyb-toast-wrap .lyb-notice-sub{color:rgba(0,0,0,.62)}',
            'body[data-ds-dark-theme] .lyb-toast-wrap .lyb-error{color:#c62828}',
            '.lyb-toast-close{position:absolute;top:7px;right:8px;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:999px;background:transparent;color:#fff;font-size:15px;line-height:1;cursor:pointer;opacity:.72;pointer-events:auto;-webkit-tap-highlight-color:transparent}',
            '.lyb-toast-close:hover,.lyb-toast-close:focus-visible{opacity:1;background:rgba(255,255,255,.16);outline:none}',
            'body[data-ds-dark-theme] .lyb-toast-close{color:#111}',
            'body[data-ds-dark-theme] .lyb-toast-close:hover,body[data-ds-dark-theme] .lyb-toast-close:focus-visible{background:rgba(0,0,0,.08)}',
            '.lyb-group{display:flex;flex-direction:column}',
            '.lyb-group-head{display:flex;align-items:baseline;gap:8px;padding-bottom:4px;flex-wrap:wrap}',
            '.lyb-group-title{margin:0;font-size:14px;font-weight:600;line-height:20px;color:var(--lyb-fg)}',
            '.lyb-group-desc{margin:0;color:var(--lyb-fg-secondary);font-size:12px;line-height:18px}',
            '.lyb-subgroup-title{margin:0 0 2px;padding-top:14px;font-size:13px;font-weight:600;line-height:20px;color:var(--lyb-fg);border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-subgroup-title:first-child{margin-top:0;padding-top:0;border-top:none}',
            '.lyb-group--headerless>.lyb-subgroup-title:first-child{margin-top:0;padding-top:0;border-top:none}',
            '.lyb-field{display:flex;flex-direction:column;gap:6px;padding:12px 0;border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 14px;align-items:start;padding:12px 0;border-top:.5px solid var(--lyb-hairline)}',
            '.lyb-pair>.lyb-field{border-top:none;padding:0;margin-top:0}',
            '.lyb-field--divider{border-top:1px solid var(--lyb-hairline);padding-top:16px;margin-top:4px}',
            '.lyb-field--nodivider{border-top:none;padding-top:0}',
            '.lyb-group-head+.lyb-field,.lyb-subgroup-title+.lyb-field,.lyb-group-head+.lyb-pair,.lyb-subgroup-title+.lyb-pair{border-top:none}',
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
            '.lyb-control>[role=tablist]{background:color-mix(in srgb,var(--lyb-input-bg) 68%,transparent);border:.5px solid var(--lyb-hairline);border-radius:var(--lyb-radius-md);backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4);box-shadow:0 4px 14px rgba(0,0,0,.06)}',
            '.lyb-control--narrow{display:flex;max-width:160px}',
            '.lyb-control>*{flex:1;min-width:0}',
            '.lyb-input{box-sizing:border-box;width:100%;height:32px;padding:0 8px;border:.5px solid var(--lyb-input-border);border-radius:var(--lyb-radius-md);background:var(--lyb-input-bg);color:var(--lyb-fg);font:inherit;font-size:13px;line-height:1.5}',
            '.lyb-input:focus-visible{outline:none;border-color:var(--lyb-focus)}',
            '.lyb-panel input:not([type=checkbox]):not([type=radio]),.lyb-panel textarea{font-size:13px!important;font-family:inherit!important;color:var(--lyb-fg)!important}',
            '.lyb-panel input::placeholder,.lyb-panel textarea::placeholder{color:var(--lyb-fg-tertiary);font-size:13px;opacity:1}',
            '.lyb-input:disabled{color:var(--lyb-fg-tertiary);cursor:default}',
            '.lyb-readonly input{color:var(--lyb-fg-tertiary)!important;-webkit-text-fill-color:var(--lyb-fg-tertiary);cursor:default}',
            '.lyb-textarea{box-sizing:border-box;width:100%;min-height:60px;resize:vertical;padding:7px 8px;border:.5px solid var(--lyb-input-border);border-radius:var(--lyb-radius-md);background:var(--lyb-input-bg);color:var(--lyb-fg);font:inherit;font-size:13px;line-height:1.5}',
            '.lyb-textarea:focus-visible{outline:none;border-color:var(--lyb-focus)}',
            '.lyb-textarea:disabled{color:var(--lyb-fg-tertiary)}',
            '.lyb-textarea--short{min-height:34px}',
            '.lyb-select{box-sizing:border-box;height:32px;max-width:420px;padding:0 8px;border:.5px solid var(--lyb-input-border);border-radius:var(--lyb-radius-md);background:var(--lyb-input-bg);color:var(--lyb-fg);font:inherit;font-size:13px}',
            '.lyb-workspace-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;min-width:0;padding:10px 12px;border-radius:var(--lyb-radius-md);background:var(--lyb-well-bg)}',
            '.lyb-workspace-row .lyb-hint{flex-basis:100%}',
            '.lyb-workspace-row>.lyb-control{flex-basis:100%;min-width:0}',
            '.lyb-workspace-row .lyb-control{max-width:none;width:100%}',
            '.lyb-workspace-row>.lyb-select{flex:1 1 160px;min-width:0;max-width:100%}',
            '.lyb-workspace-row>button{flex:none;font-size:12px!important;height:32px!important;min-height:0!important;padding:0 12px!important;box-sizing:border-box;-webkit-tap-highlight-color:transparent;background:rgba(255,255,255,.7)!important;border:1px solid rgba(0,0,0,.22)!important;color:var(--lyb-fg)!important;backdrop-filter:blur(6px) saturate(1.3);-webkit-backdrop-filter:blur(6px) saturate(1.3);box-shadow:0 4px 14px rgba(0,0,0,.10),inset 0 1px 0 rgba(255,255,255,.6);transition:background .12s ease,transform .12s ease}',
            '.lyb-workspace-row>button *{color:var(--lyb-fg)!important}',
            '.lyb-workspace-row>button:hover,.lyb-workspace-row>button:focus,.lyb-workspace-row>button:focus-visible{background:rgba(255,255,255,.86)!important;border-color:rgba(0,0,0,.34)!important;color:var(--lyb-fg)!important;outline:none!important}',
            '.lyb-workspace-row>button:active{background:rgba(255,255,255,.95)!important;transform:scale(.9)}',
            '.lyb-workspace-row>button:disabled{opacity:.6}',
            'body[data-ds-dark-theme] .lyb-workspace-row>button{background:rgba(0,0,0,.9)!important;border-color:rgba(255,255,255,.28)!important;color:var(--lyb-fg)!important;box-shadow:0 4px 14px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.1)}',
            'body[data-ds-dark-theme] .lyb-workspace-row>button *{color:var(--lyb-fg)!important}',
            'body[data-ds-dark-theme] .lyb-workspace-row>button:hover,body[data-ds-dark-theme] .lyb-workspace-row>button:focus,body[data-ds-dark-theme] .lyb-workspace-row>button:focus-visible{background:rgba(0,0,0,.95)!important;border-color:rgba(255,255,255,.42)!important;color:var(--lyb-fg)!important;outline:none!important}',
            'body[data-ds-dark-theme] .lyb-workspace-row>button:active{background:#000!important;transform:scale(.9)}',
            '.lyb-link-btn{cursor:pointer;border:none;background:none;color:var(--lyb-focus);padding:0 0 0 4px;font:inherit;font-size:12px;text-decoration:underline}',
            '.lyb-link-btn:disabled{opacity:.45;cursor:not-allowed;text-decoration:none}',
            '.lyb-actions{display:flex;align-items:center;gap:8px;flex:none;margin-left:auto;white-space:nowrap}',
            '.lyb-actions button{background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 78%,transparent),color-mix(in srgb,#2bb673 58%,transparent))!important;border:.5px solid color-mix(in srgb,var(--lyb-focus) 55%,transparent)!important;border-radius:var(--lyb-radius-md);color:#fff!important;backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4);box-shadow:0 6px 18px rgba(0,0,0,.16);-webkit-tap-highlight-color:transparent;transition:background .12s ease,transform .12s ease}',
            '.lyb-actions button *{color:#fff!important}',
            '.lyb-actions button:hover,.lyb-actions button:focus,.lyb-actions button:focus-visible{background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 78%,transparent),color-mix(in srgb,#2bb673 58%,transparent))!important;color:#fff!important;outline:none!important;box-shadow:0 6px 18px rgba(0,0,0,.16)!important}',
            '.lyb-actions button:active{background:linear-gradient(135deg,color-mix(in srgb,var(--lyb-focus) 92%,transparent),color-mix(in srgb,#2bb673 72%,transparent))!important;transform:scale(.9)}',
            '.lyb-actions button:disabled,.lyb-actions button:disabled *{opacity:.45;color:var(--lyb-input-bg)!important}',
            '.lyb-actions--danger button:last-child{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 82%,transparent),color-mix(in srgb,#b42318 62%,transparent))!important;border-color:color-mix(in srgb,#e5484d 60%,transparent)!important;color:#fff!important}',
            '.lyb-actions--danger button:last-child *{color:#fff!important}',
            '.lyb-actions--danger button:last-child:hover,.lyb-actions--danger button:last-child:focus,.lyb-actions--danger button:last-child:focus-visible{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 92%,transparent),color-mix(in srgb,#b42318 74%,transparent))!important;color:#fff!important}',
            '.lyb-actions--danger button:last-child:active{background:linear-gradient(135deg,color-mix(in srgb,#e5484d 100%,transparent),color-mix(in srgb,#8f1d15 82%,transparent))!important;transform:scale(.9)}',
            '.lyb-head .lyb-actions button{border-radius:999px!important}',
            '.lyb-modal-mask{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.32)}',
            '.lyb-modal{width:min(420px,86vw);padding:18px;border-radius:var(--lyb-radius-md);border:.5px solid color-mix(in srgb,var(--lyb-fg) 30%,transparent);background:color-mix(in srgb,var(--lyb-fg) 82%,transparent);-webkit-backdrop-filter:blur(24px) saturate(1.6);backdrop-filter:blur(24px) saturate(1.6);box-shadow:0 18px 48px rgba(0,0,0,.28);display:flex;flex-direction:column;gap:14px}',
            '.lyb-modal-text{margin:0;font-size:14px;line-height:1.6;color:var(--lyb-input-bg)}',
            '.lyb-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin:0}',
            '.lyb-switch{box-sizing:border-box;position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;background:var(--dsw-alias-border-l3,rgba(128,128,128,.4));cursor:pointer}',
            '.lyb-switch:disabled{cursor:default;opacity:.5}',
            '.lyb-switch[aria-checked=true]{background:var(--dsw-alias-label-secondary,#65676b)}',
            '.lyb-switch-thumb{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground,#fff);transition:transform .12s ease}',
            '.lyb-switch[aria-checked=true] .lyb-switch-thumb{transform:translate(16px)}',
            '@media (prefers-color-scheme: dark){.lyb-switch[aria-checked=true] .lyb-switch-thumb{background:#17181a}}',
            '.lyb-checkbox{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--lyb-fg);cursor:pointer}',
            '.lyb-checkbox input:disabled{cursor:default}',
            '.lyb-secret-row{display:flex;align-items:center;min-height:32px;margin-top:-6px}',
            '.lyb-badge{display:inline-flex;align-items:center;border:.5px solid var(--dsw-alias-border-l3,rgba(128,128,128,.4));border-radius:999px;padding:0 8px;font-size:11px;line-height:18px;color:var(--lyb-fg-secondary);white-space:nowrap}',
            '.lyb-badge--strong{background:var(--lyb-well-bg);border-color:transparent;color:var(--lyb-fg)}',
            '.lyb-btn{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:32px;padding:0 12px;border:0;border-radius:var(--lyb-radius-md);background:transparent;color:var(--lyb-fg);font:inherit;font-size:13px;line-height:20px;cursor:pointer;white-space:nowrap}',
            '.lyb-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12))}',
            '.lyb-btn:disabled{cursor:not-allowed;opacity:.4}',
            '.lyb-btn--primary{background:var(--dsw-alias-label-primary,#17181a);color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:500}',
            '.lyb-btn--primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,#3c3c3d)}',
            '@media (prefers-color-scheme: dark){.lyb-btn--primary{background:var(--dsw-alias-label-primary,#eceef2);color:var(--dsw-alias-label-primary-foreground,#17181a)}}',
            '.lyb-segmented{display:inline-flex;gap:2px;padding:3px;border-radius:var(--lyb-radius-md);background:var(--lyb-well-bg);max-width:100%}',
            '.lyb-segmented-tab{box-sizing:border-box;height:26px;padding:0 12px;border:0;border-radius:var(--lyb-radius-sm);background:transparent;color:var(--lyb-fg-secondary);font:inherit;font-size:13px;font-weight:500;line-height:20px;cursor:pointer;white-space:nowrap}',
            '.lyb-segmented-tab[aria-selected=true]{background:var(--lyb-input-bg);color:var(--lyb-fg);box-shadow:0 1px 2px rgba(0,0,0,.08)}',
            '.lyb-segmented-tab:disabled{cursor:default;opacity:.4}',
            '.lyb-s1{display:inline-flex;gap:2px;padding:3px;border-radius:12px;background:var(--lyb-well-bg);max-width:100%;box-sizing:border-box}',
            '.lyb-control>.lyb-s1{flex:0 1 auto;width:auto;background:var(--lyb-well-bg);border:0;border-radius:12px;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none}',
            '.lyb-s1-tab{box-sizing:border-box;height:26px;padding:0 12px;border:0;border-radius:8px;background:transparent;color:var(--lyb-fg-secondary);font:inherit;font-size:13px;font-weight:500;line-height:20px;cursor:pointer;white-space:nowrap}',
            '.lyb-s1-tab[aria-selected=true]{background:var(--lyb-input-bg);color:var(--lyb-fg);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.10)}',
            '.lyb-s1-tab:disabled{cursor:default;opacity:.4}',
            '@media (max-width: 560px){.lyb-head{padding:20px 16px 0}.lyb-body{padding:16px 16px 24px}.lyb-control,.lyb-control--narrow{max-width:none;width:100%}.lyb-control>[role=tablist]{display:flex;width:100%;box-sizing:border-box;overflow:hidden}.lyb-control>[role=tablist]>button{flex:1 1 0;min-width:0;padding:0 6px;font-size:12px;overflow:hidden;text-overflow:ellipsis}}',
        ].join('\n');
        function hasAccessibilityField(meta) {
            var map = fieldMap(meta);
            return map.androidAccessibilityEnabled != null || map.androidAccessibilityService != null;
        }
        function SettingsPanel(props) {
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
            var secretState = React.useState('');
            var secretDraft = secretState[0];
            var setSecretDraft = secretState[1];
            var clearSecretState = React.useState(false);
            var clearSecret = clearSecretState[0];
            var setClearSecret = clearSecretState[1];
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
            var workspacesState = React.useState({ loaded: false, available: false, items: [], selectedIds: {}, fetchFailed: false, retryBlocked: false });
            var workspaces = workspacesState[0];
            var setWorkspaces = workspacesState[1];
            var restartState = React.useState(false);
            var restartArmed = restartState[0];
            var setRestartArmed = restartState[1];
            var confirmState = React.useState(null);
            var confirmDiscard = confirmState[0];
            var setConfirmDiscard = confirmState[1];
            var clockState = React.useState(Date.now());
            var clockNow = clockState[0];
            var setClockNow = clockState[1];
            var mountedRef = React.useRef(true);
            var tabButtonRefs = React.useRef({});
            var tabIndicatorRef = React.useRef(null);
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
                    return t('field.androidAccessibilityEnabled.state.checking');
                if (accessibilityState.ok !== true)
                    return t('field.androidAccessibilityEnabled.state.unknown');
                return accessibilityState.hasOwn === true ? t('field.androidAccessibilityEnabled.state.on') : t('field.androidAccessibilityEnabled.state.off');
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
                if (field.key === 'androidAccessibilityService' && accessibilityState != null) {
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
            function fieldNoteOf(field) {
                if (field.key === 'androidAccessibilityEnabled')
                    return accessibilityNoteText();
                if (field.key === 'androidAccessibilityService') {
                    var note = accessibilityServiceNote();
                    if (note !== undefined)
                        return note;
                }
                return en ? (field.en != null && field.en.labelNote != null ? field.en.labelNote : field.labelNote) : field.labelNote;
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
            function fieldKeyForSecret() {
                return meta != null && meta.secretKeys != null && meta.secretKeys.length > 0 ? meta.secretKeys[0] : 'accessToken';
            }
            function refreshAccessibility(target) {
                var current = target !== undefined ? target : snapshot;
                if (remote == null || current == null || !hasAccessibilityField(current.meta) || typeof remote.getAccessibilityState !== 'function')
                    return;
                Promise.resolve(remote.getAccessibilityState()).then(function (result) {
                    if (!mountedRef.current)
                        return;
                    var state = unwrap(result);
                    setAccessibilityState(state);
                    setDraft(function (prev) { return prev == null ? prev : applyAccessibilityServiceAutoFill(prev, state); });
                }).catch(function () {
                    if (mountedRef.current)
                        setAccessibilityState({ ok: false, hasOwn: false, accessibilityEnabled: false, raw: '', reason: 'failed' });
                });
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
            function loadSnapshot(resetDraft) {
                if (remote == null) {
                    setError(remoteError != null ? remoteError : t('remote.unavailable'));
                    return;
                }
                setBusy(true);
                setError(null);
                Promise.resolve(remote.getSettings()).then(function (result) {
                    if (!mountedRef.current)
                        return;
                    var snap = unwrap(result);
                    setSnapshot(snap);
                    setDraft(function (prev) { return resetDraft || prev == null ? draftFromSnapshot(snap) : prev; });
                    setConflictKeys([]);
                    setSecretDraft('');
                    setClearSecret(false);
                    setActiveTab(function (prev) { return snap.meta.groups.some(function (g) { return g.id === prev; }) ? prev : (snap.meta.groups.length > 0 ? snap.meta.groups[0].id : 'connection'); });
                    refreshAccessibility(snap);
                    refreshWorkspaces();
                }).catch(function (cause) {
                    if (mountedRef.current)
                        setError(describeError(cause));
                }).then(function () {
                    if (mountedRef.current)
                        setBusy(false);
                });
            }
            function measureTabIndicator() {
                var button = tabButtonRefs.current != null ? tabButtonRefs.current[activeTab] : null;
                var indicator = tabIndicatorRef.current;
                if (button == null || indicator == null || typeof button.offsetLeft !== 'number' || typeof button.offsetWidth !== 'number')
                    return;
                indicator.style.transform = 'translateX(' + button.offsetLeft + 'px)';
                indicator.style.width = button.offsetWidth + 'px';
                indicator.style.opacity = '1';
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
                loadSnapshot(true);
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
                measureTabIndicator();
                if (typeof window === 'undefined' || typeof window.addEventListener !== 'function')
                    return undefined;
                var onResize = function () { measureTabIndicator(); };
                window.addEventListener('resize', onResize);
                return function () { window.removeEventListener('resize', onResize); };
            }, [activeTab, snapshot]);
            if (remote == null) {
                return h('div', { className: 'lyb-panel' }, h('div', { className: 'lyb-head' }, h('h2', { className: 'lyb-title' }, t('settings.title'))), h('div', { className: 'lyb-body' }, h('p', { className: 'lyb-error', role: 'alert' }, remoteError != null ? remoteError : t('remote.unavailable'))));
            }
            if (snapshot == null || draft == null) {
                return h('div', { className: 'lyb-panel' }, h('div', { className: 'lyb-head' }, h('h2', { className: 'lyb-title' }, t('settings.title'))), h('div', { className: 'lyb-body' }, error != null ? h('p', { className: 'lyb-error', role: 'alert' }, t('status.error') + '：' + error) : null, h('div', { className: 'lyb-actions' }, error != null ? h(UI.Button, { variant: 'outline', size: 'sm', disabled: busy, onClick: function () { loadSnapshot(true); } }, t('common.retry')) : h('span', { className: 'lyb-hint' }, t('settings.loading')))));
            }
            var byKey = fieldMap(meta);
            var config = snapshot.config ?? {};
            var computed = computePatch(draft, config, meta, { secretDraft: secretDraft, clearSecret: clearSecret, secretKey: fieldKeyForSecret(), softDefaults: accessibilitySoftDefaultsOf(accessibilityState) });
            var dirtyCount = Object.keys(computed.patch).length;
            var invalidNumbers = invalidNumberMap(draft, meta);
            var invalidKeys = Object.keys(invalidNumbers).concat(computed.invalidKeys.filter(function (key) { return invalidNumbers[key] == null; }));
            var invalidCount = invalidKeys.length;
            var invalidLabels = invalidKeys.map(function (key) {
                var field = byKey[key] != null ? byKey[key] : meta.groups.reduce(function (found, group) { return found != null ? found : (group.fields.filter(function (f) { return f.key === key; })[0] ?? null); }, null);
                return field != null ? fieldLabelOf(field) : key;
            });
            var effectKeys = deriveEffectKeys(draft, config, meta);
            var activeTurns = Array.isArray(snapshot.activeTurns) ? snapshot.activeTurns : [];
            var secretStateInfo = snapshot.secrets != null ? snapshot.secrets.filter(function (item) { return item.path != null && item.path[0] === fieldKeyForSecret(); })[0] : undefined;
            var secretSet = secretStateInfo != null && secretStateInfo.set === true;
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
            function onSecretChange(value) {
                clearTransient();
                var key = fieldKeyForSecret();
                setSecretDraft(value);
                setDraft(function (prev) { var next = Object.assign({}, prev); next[key] = value; return next; });
                setClearSecret(false);
            }
            function onClearSecretChange(next) {
                clearTransient();
                setClearSecret(next);
            }
            function selectWorkspace(fieldKey, id) {
                setWorkspaces(function (prev) {
                    var selectedIds = Object.assign({}, prev.selectedIds);
                    selectedIds[fieldKey] = id;
                    return Object.assign({}, prev, { selectedIds: selectedIds });
                });
            }
            function applyWorkspace(fieldKey) {
                var item = workspaces.items.filter(function (entry) { return String(entry.id) === String(workspaces.selectedIds[fieldKey] ?? ''); })[0];
                if (item == null)
                    return;
                clearTransient();
                setDraft(function (prev) { return fillWorkspacePath(prev, item.path, fieldKey); });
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
                    setSecretDraft('');
                    setClearSecret(false);
                    var text = t('save.done');
                    if (typeof next.accessibilityVerdict === 'string' && next.accessibilityVerdict !== '')
                        text += '（' + next.accessibilityVerdict + '）';
                    setNotice(text);
                    refreshAccessibility(next);
                }).catch(function (cause) {
                    if (!mountedRef.current)
                        return;
                    if (isConflictError(cause)) {
                        onConflict();
                        return;
                    }
                    setError(describeError(cause));
                }).then(function () { if (mountedRef.current)
                    setBusy(false); });
            }
            function resetDefaults() {
                if (busy || remote == null || snapshot == null || meta == null)
                    return;
                var defaultsDraft = draftFromDefaults(meta);
                var keepKeys = ['botQQ', 'adminUsers', 'allowAllUsers', 'allowAllGroups', 'allowFrom', 'groupAllowFrom', 'wakeNamesAdmin', 'wakeNamesMember', 'memoryFilesEnabled', 'memoryFiles', 'dmPromptFile', 'groupPromptFile', 'workspacePath', 'groupWorkspacePath'];
                var resetDraft = Object.assign({}, defaultsDraft);
                for (var keepKey of keepKeys) {
                    var keepField = byKey[keepKey];
                    if (keepField != null)
                        resetDraft[keepKey] = snapshotValueToDraft(keepField, config[keepKey]);
                }
                var resetComputed = computePatch(resetDraft, config, meta, { secretDraft: '', clearSecret: false, secretKey: fieldKeyForSecret(), softDefaults: accessibilitySoftDefaultsOf(accessibilityState) });
                setConfirmDiscard(null);
                setError(null);
                setNotice('');
                if (Object.keys(resetComputed.patch).length === 0) {
                    setDraft(resetDraft);
                    setSecretDraft('');
                    setClearSecret(false);
                    setConflictKeys([]);
                    return;
                }
                submitPatch(resetComputed.patch, function () { loadSnapshot(true); setError(t('conflict.title')); });
            }
            function runDiscard(action) {
                setConfirmDiscard(null);
                setError(null);
                setNotice('');
                if (action === 'reset') {
                    resetDefaults();
                    return;
                }
                loadSnapshot(true);
            }
            function requestDiscard(action) {
                if (dirtyCount > 0 || action === 'reset')
                    setConfirmDiscard(action);
                else
                    runDiscard(action);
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
                    return;
                }
                Promise.resolve(remote.getSettings()).then(function (result) {
                    if (!mountedRef.current)
                        return;
                    var fresh = unwrap(result);
                    var merged = mergeOnConflict(draft, snapshot.config, fresh.config, fresh.meta);
                    setSnapshot(fresh);
                    setDraft(merged.draft);
                    setConflictKeys(merged.conflictKeys);
                    setSecretDraft('');
                    setClearSecret(false);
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
            function renderWorkspacePicker(field) {
                var fieldKey = field.key;
                var selectedId = String(workspaces.selectedIds[fieldKey] ?? '');
                var items = Array.isArray(workspaces.items) ? workspaces.items : [];
                var control = h('div', { className: 'lyb-control' }, h(UI.Input, {
                    type: 'text', value: String(draft[fieldKey] == null ? '' : draft[fieldKey]), disabled: busy,
                    placeholder: fieldPlaceholder(field), 'aria-label': fieldLabelOf(field),
                    onChange: function (event) { onChange(field, event.target.value); },
                }));
                if (workspaces.loaded !== true)
                    return null;
                if (workspaces.fetchFailed === true) {
                    return h('div', { className: 'lyb-workspace-row', 'data-role': 'workspace-picker' }, control, h('p', { className: 'lyb-hint' }, t('workspace.fetchFailed'), h('button', { className: 'lyb-link-btn', type: 'button', disabled: workspaces.retryBlocked === true, onClick: function () { if (workspaces.retryBlocked !== true)
                            refreshWorkspaces(); } }, t('common.retry'))));
                }
                if (workspaces.available !== true || items.length === 0) {
                    return h('div', { className: 'lyb-workspace-row', 'data-role': 'workspace-picker' }, control, h('p', { className: 'lyb-hint' }, workspaces.available === true ? t('workspace.emptyAvailable') : t('workspace.emptyUnavailable')));
                }
                var selected = items.filter(function (item) { return String(item.id) === selectedId; })[0];
                return h('div', { className: 'lyb-workspace-row', 'data-role': 'workspace-picker' }, control, h('select', {
                    className: 'lyb-select', value: selectedId, disabled: busy, 'aria-label': t('workspace.pick'), title: t('workspace.pickTitle'),
                    onChange: function (event) { selectWorkspace(fieldKey, event.target.value); },
                }, h('option', { key: '', value: '' }, t('workspace.pickPlaceholder')), items.map(function (item) {
                    var label = String(item.path == null ? '' : item.path) + '（' + String(item.sessionCount == null ? 0 : item.sessionCount) + '）';
                    return h('option', { key: String(item.id), value: String(item.id) }, label);
                })), h(UI.Button, { variant: 'outline', size: 'sm', disabled: busy || selected == null, onClick: function () { applyWorkspace(fieldKey); } }, t('workspace.apply')));
            }
            function renderField(field) {
                if (!isFieldVisible(field, draft, byKey))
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
                if (field.readOnly === true) {
                    var shownValue = value;
                    if (field.countdown === true) {
                        var untilMs = Number(value);
                        var leftSec = Number.isFinite(untilMs) && untilMs > 0 ? Math.max(0, Math.ceil((untilMs - clockNow) / 1000)) : 0;
                        shownValue = Math.floor(leftSec / 60) + ':' + String(leftSec % 60).padStart(2, '0');
                        if (field.chatId != null && field.chatId !== '')
                            shownValue = String(shownValue) + ' ' + String(field.chatId).replace(/^(?:private|group):/, '');
                    }
                    return h('div', { className: rowClass, key: field.key }, head, h('div', { className: 'lyb-control lyb-readonly' }, h(UI.Input, { type: 'text', value: String(shownValue == null ? '' : shownValue), disabled: true, 'aria-label': label })), hintNode);
                }
                if (field.type === 'boolean') {
                    return h('div', { className: rowClass + ' lyb-field--row', key: field.key }, h('div', { className: 'lyb-field-text' }, head, hintNode), h(UI.Switch, { checked: value === true, onChange: function (next) { onChange(field, next === true); }, label: label, disabled: busy }));
                }
                var control = null;
                var extra = null;
                if (field.type === 'enum') {
                    var options = Array.isArray(field.options) ? field.options : [];
                    if (field.key === 'mode') {
                        control = h('div', { className: 'lyb-control' }, h('div', { className: 'lyb-s1', role: 'tablist', 'aria-label': label }, options.map(function (option) {
                            var selected = String(value == null ? '' : value) === option;
                            return h('button', {
                                key: option, type: 'button', role: 'tab', 'aria-selected': selected,
                                className: 'lyb-s1-tab', disabled: busy === true,
                                onClick: function () { if (busy !== true)
                                    onChange(field, option); },
                            }, optionLabel(field, option));
                        })));
                    }
                    else {
                        control = h('div', { className: 'lyb-control' }, h(UI.SegmentedControl, {
                            value: String(value == null ? '' : value),
                            options: options.map(function (option) { return { value: option, label: optionLabel(field, option) }; }),
                            onChange: function (next) { onChange(field, next); },
                            label: label, disabled: busy,
                        }));
                    }
                }
                else if (field.type === 'secret') {
                    var clearActive = clearSecret === true;
                    var secretStateText = clearActive && secretSet ? t('secret.clearPending') : secretSet ? t('secret.set') : t('secret.unset');
                    return [
                        h('div', { className: 'lyb-field', key: field.key }, h('div', { className: 'lyb-field-head' }, h('span', { className: 'lyb-label' }, label), h(UI.Tag, { tone: secretSet ? 'neutral' : 'quiet' }, secretStateText)), h('div', { className: 'lyb-control' }, h(UI.Input, {
                            type: 'password', autoComplete: 'new-password', value: String(value == null ? '' : value), disabled: busy,
                            placeholder: clearActive ? t('secret.clearHint') : t('field.accessToken.securityHint'),
                            'aria-label': label,
                            onChange: function (event) { onSecretChange(event.target.value); },
                        }))),
                        h('div', { className: 'lyb-secret-row', key: field.key + '-clear' }, h(UI.Checkbox, { checked: clearActive, disabled: busy, label: t('secret.clear'), onChange: function (next) { onClearSecretChange(next === true); } })),
                    ];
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
                    control = h('div', { className: field.fullWidth === true || field.pair === true ? 'lyb-control' : 'lyb-control lyb-control--narrow' }, h(UI.Input, {
                        type: 'text', value: String(value == null ? '' : value), disabled: busy,
                        placeholder: fieldPlaceholder(field),
                        onChange: function (event) { onChange(field, event.target.value); },
                        'aria-invalid': invalidNumbers[field.key] != null ? true : undefined,
                        'aria-label': label,
                    }));
                }
                else {
                    if (field.workspace === true) {
                        var picker = renderWorkspacePicker(field);
                        extra = h('div', { className: 'lyb-field lyb-field--nodivider', key: field.key + '-ws' }, picker);
                        return [
                            h('div', { className: rowClass, key: field.key }, head, hintNode),
                            extra,
                        ];
                    }
                    control = h('div', { className: 'lyb-control' }, h(UI.Input, {
                        type: 'text', value: String(value == null ? '' : value), disabled: busy,
                        placeholder: fieldPlaceholder(field),
                        onChange: function (event) { onChange(field, event.target.value); },
                        'aria-label': label !== '' ? label : String(field.key),
                    }));
                }
                return h('div', { className: rowClass, key: field.key }, head, control, hintNode);
            }
            function renderGroup(group) {
                var nodes = [];
                var indexByKey = {};
                for (var i = 0; i < group.fields.length;) {
                    var current = group.fields[i];
                    var next = i + 1 < group.fields.length ? group.fields[i + 1] : null;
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
                        if (Array.isArray(firstNode))
                            nodes.push(h(React.Fragment, { key: 'frag-' + current.key }, firstNode));
                        else {
                            indexByKey[current.key] = nodes.length;
                            nodes.push(firstNode);
                        }
                    }
                    i += 1;
                }
                var noticePolicy = draft.newMessagePolicy;
                var noticeBlocks = [];
                for (const noticeMeta of meta.notices) {
                    if ((noticeMeta.group != null ? noticeMeta.group : 'behavior') !== group.id)
                        continue;
                    if (noticeMeta.showIf != null && draft[noticeMeta.showIf.key] !== noticeMeta.showIf.value)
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
                if (group.sections != null && group.sections.length > 0) {
                    var arranged = [];
                    var used = new Set();
                    for (var section of group.sections) {
                        arranged.push(h('h4', { className: 'lyb-subgroup-title', key: 'sec-' + section.id }, en ? (section.enTitle != null ? section.enTitle : section.title) : section.title));
                        for (var sectionKey of section.keys) {
                            var sectionNode = indexByKey[sectionKey] != null ? nodes[indexByKey[sectionKey]] : undefined;
                            if (sectionNode != null && !used.has(sectionNode)) {
                                used.add(sectionNode);
                                arranged.push(sectionNode);
                            }
                        }
                    }
                    for (var leftover of nodes)
                        if (!used.has(leftover))
                            arranged.push(leftover);
                    nodes = arranged;
                }
                if (activeTurns.length > 0) {
                    nodes = [h('p', {
                            className: 'lyb-runtime-warn', role: 'status', 'data-active-turns': activeTurns.length,
                            title: format(t('settings.busy'), { count: activeTurns.length }), key: 'active-turns',
                        }, format(t('settings.busy'), { count: activeTurns.length }))].concat(nodes);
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
            var headRow = h('div', { className: 'lyb-head' }, h('div', { className: 'lyb-head-row' }, h('h2', { className: 'lyb-title' }, t('settings.title')), snapshot.entryActive === true ? null : h('span', { className: 'lyb-status-warn', title: t('effect.entryInactiveTitle') }, t('effect.entryInactive')), h('div', { className: 'lyb-actions' }, h(UI.Button, { variant: 'outline', size: 'sm', disabled: busy, onClick: function () { requestDiscard('reset'); } }, t('settings.reset')), h(UI.Button, { variant: 'outline', size: 'sm', disabled: busy, onClick: function () { requestDiscard('reload'); } }, t('settings.reload')), h(UI.Button, {
                variant: 'primary', size: 'sm', disabled: busy || dirtyCount === 0 || invalidCount > 0,
                title: invalidCount > 0 ? format(t('save.badNumber'), { keys: invalidLabels.join('、') }) : dirtyCount === 0 ? t('save.noChangesTitle') : undefined,
                onClick: function () { save(); },
            }, t('save.submit')))), h('div', { className: 'lyb-meta-row' }, h('span', { className: 'lyb-meta', title: t('settings.buildMarker') }, 'ui-native'), h('span', { className: 'lyb-meta' }, t('revision.label') + ' ' + String(snapshot.revision)), h('div', { className: 'lyb-actions lyb-actions--danger' }, dirtyCount > 0 ? h('span', { className: 'lyb-status-warn' }, format(t('save.dirtyBadge'), { count: dirtyCount })) : null, h(UI.Button, { variant: 'outline', size: 'sm', disabled: busy, title: restartArmed ? t('restart.effect') : t('restart.title'), onClick: function () { handleRestart(); } }, restartArmed ? t('restart.confirm') : t('settings.restartHost')))), h('div', { className: 'lyb-head-row lyb-tabs-row' }, h('div', { className: 'lyb-tabs', role: 'tablist', 'aria-label': t('settings.groupsLabel') }, h('span', { key: 'indicator', className: 'lyb-tabs-indicator', 'aria-hidden': 'true', ref: tabIndicatorRef }), tabs.map(function (item) {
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
            var modal = confirmDiscard === null
                ? null
                : h('div', { className: 'lyb-modal-mask', role: 'dialog', 'aria-modal': 'true' }, h('div', { className: 'lyb-modal' }, h('p', { className: 'lyb-modal-text' }, confirmDiscard === 'reset' ? t('confirm.resetDefaults') : format(t('confirm.discardChanges'), { count: dirtyCount })), h('div', { className: 'lyb-actions lyb-modal-actions lyb-actions--danger' }, h(UI.Button, { variant: 'outline', size: 'sm', disabled: busy, onClick: function () { setConfirmDiscard(null); } }, t('confirm.cancel')), h(UI.Button, { variant: 'primary', size: 'sm', disabled: busy, onClick: function () { runDiscard(confirmDiscard); } }, t('confirm.ok')))));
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
            ];
            return { package: PLUGIN_ID, descriptors: descriptors };
        }
        var SETTINGS_REMOTE = remoteContribution();
        var inject = ['slots', 'locale', 'remote'];
        async function apply(ctx) {
            ctx.effect(function () {
                var tag = document.createElement('style');
                tag.dataset.plugin = PLUGIN_ID;
                tag.textContent = CSS;
                document.head.appendChild(tag);
                return function () { tag.remove(); };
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
        exports.computeDirtyKeys = computeDirtyKeys;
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
        exports.fillWorkspacePath = fillWorkspacePath;
        exports.applyAccessibilityServiceAutoFill = applyAccessibilityServiceAutoFill;
        exports.accessibilitySoftDefaultsOf = accessibilitySoftDefaultsOf;
        exports.isConflictError = isConflictError;
        exports.unwrap = unwrap;
        exports.format = format;
        return module.exports;
    },
});
