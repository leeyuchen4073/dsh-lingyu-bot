export declare const DEFAULT_NAPCAT_WEBUI_URL = "http://127.0.0.1:6099";
export declare const TOOL_SPECS: readonly [{
    readonly tool: "qq_send_text";
    readonly memberKey: "memberToolSendText";
    readonly globalKey: "toolSendText";
    readonly label: "发消息";
    readonly en: "Send message";
}, {
    readonly tool: "qq_send_image";
    readonly memberKey: "memberToolSendImage";
    readonly globalKey: "toolSendImage";
    readonly label: "发图片";
    readonly en: "Send image";
}, {
    readonly tool: "qq_sticker";
    readonly memberKey: "memberToolSticker";
    readonly globalKey: "toolSticker";
    readonly label: "发贴图";
    readonly en: "Send sticker";
}, {
    readonly tool: "qq_send_voice";
    readonly memberKey: "memberToolSendVoice";
    readonly globalKey: "toolSendVoice";
    readonly label: "发语音";
    readonly en: "Send voice";
}, {
    readonly tool: "qq_send_video";
    readonly memberKey: "memberToolSendVideo";
    readonly globalKey: "toolSendVideo";
    readonly label: "发视频";
    readonly en: "Send video";
}, {
    readonly tool: "qq_send_file";
    readonly memberKey: "memberToolSendFile";
    readonly globalKey: "toolSendFile";
    readonly label: "发文件";
    readonly en: "Send file";
}, {
    readonly tool: "qq_send_segments";
    readonly memberKey: "memberToolSendSegments";
    readonly globalKey: "segments.enabled";
    readonly label: "分段发送";
    readonly en: "Send as segments";
    readonly globalOn: false;
    readonly memberNote: "须在工具开关开启分段发送";
    readonly memberEnNote: "Requires the global switch";
}, {
    readonly tool: "qq_poke";
    readonly memberKey: "memberToolPoke";
    readonly globalKey: "toolPoke";
    readonly label: "戳一戳";
    readonly en: "Poke";
}, {
    readonly tool: "qq_group_history";
    readonly memberKey: "memberToolGroupHistory";
    readonly globalKey: "toolGroupHistory";
    readonly label: "群历史";
    readonly en: "Group history";
}, {
    readonly tool: "qq_history_search";
    readonly memberKey: "memberToolHistorySearch";
    readonly globalKey: "toolHistorySearch";
    readonly label: "搜聊天记录";
    readonly en: "Search chat history";
}, {
    readonly tool: "qq_react";
    readonly memberKey: "memberToolReact";
    readonly globalKey: "toolReact";
    readonly label: "贴表情";
    readonly en: "React to messages";
}, {
    readonly tool: "qq_recall";
    readonly memberKey: "memberToolRecall";
    readonly globalKey: "toolRecall";
    readonly label: "消息撤回";
    readonly en: "Message recall";
}, {
    readonly tool: "qq_send_forward";
    readonly memberKey: "memberToolSendForward";
    readonly globalKey: "toolSendForward";
    readonly label: "合并转发";
    readonly en: "Send merged forwards";
}, {
    readonly tool: "qq_silent";
    readonly memberKey: "memberToolSilent";
    readonly globalKey: "toolSilent";
    readonly label: "临时免打扰";
    readonly en: "Temporary silent";
}, {
    readonly tool: "qq_inject";
    readonly memberKey: "memberToolInject";
    readonly globalKey: "toolInject";
    readonly label: "会话互聊";
    readonly en: "Session chat";
}, {
    readonly tool: "qq_napcat_api";
    readonly memberKey: "memberToolNapcatApi";
    readonly globalKey: "toolNapcatApi";
    readonly label: "NapCat API 调用";
    readonly en: "NapCat API";
    readonly memberNote: "放行动作在下方编辑";
    readonly memberEnNote: "Allowed actions below";
}];
export type ToolSpec = (typeof TOOL_SPECS)[number];
export declare const BILI_TOOL_SPECS: readonly [{
    readonly tool: "bili_whoami";
    readonly key: "biliToolWhoami";
    readonly label: "查登录态";
    readonly en: "Check login";
    readonly defaultOff: false;
}, {
    readonly tool: "bili_search";
    readonly key: "biliToolSearch";
    readonly label: "搜索";
    readonly en: "Search";
    readonly defaultOff: false;
}, {
    readonly tool: "bili_recommend";
    readonly key: "biliToolRecommend";
    readonly label: "推荐流";
    readonly en: "Recommendations";
    readonly defaultOff: false;
}, {
    readonly tool: "bili_hot";
    readonly key: "biliToolHot";
    readonly label: "热门";
    readonly en: "Hot";
    readonly defaultOff: false;
}, {
    readonly tool: "bili_rank";
    readonly key: "biliToolRank";
    readonly label: "排行";
    readonly en: "Rank";
    readonly defaultOff: false;
}, {
    readonly tool: "bili_video_info";
    readonly key: "biliToolVideoInfo";
    readonly label: "视频详情";
    readonly en: "Video info";
    readonly defaultOff: false;
}, {
    readonly tool: "bili_subtitle";
    readonly key: "biliToolSubtitle";
    readonly label: "字幕";
    readonly en: "Subtitles";
    readonly defaultOff: false;
}, {
    readonly tool: "bili_comments";
    readonly key: "biliToolComments";
    readonly label: "评论";
    readonly en: "Comments";
    readonly defaultOff: false;
}, {
    readonly tool: "bili_danmaku";
    readonly key: "biliToolDanmaku";
    readonly label: "弹幕";
    readonly en: "Danmaku";
    readonly defaultOff: true;
}, {
    readonly tool: "bili_cover";
    readonly key: "biliToolCover";
    readonly label: "封面";
    readonly en: "Cover";
    readonly defaultOff: false;
}, {
    readonly tool: "bili_frames";
    readonly key: "biliToolFrames";
    readonly label: "画面分帧";
    readonly en: "Video frames";
    readonly defaultOff: false;
}];
export declare const BILI_TOOL_FIELD_KEYS: readonly string[];
export declare const TIEBA_TOOL_SPECS: readonly [{
    readonly tool: "tieba_search_forum";
    readonly key: "tiebaToolSearchForum";
    readonly label: "搜索贴吧";
    readonly en: "Search forums";
}, {
    readonly tool: "tieba_search_post";
    readonly key: "tiebaToolSearchPost";
    readonly label: "搜索帖子";
    readonly en: "Search posts";
}, {
    readonly tool: "tieba_threads";
    readonly key: "tiebaToolThreads";
    readonly label: "帖子列表";
    readonly en: "Thread list";
}, {
    readonly tool: "tieba_posts";
    readonly key: "tiebaToolPosts";
    readonly label: "帖子详情";
    readonly en: "Thread posts";
}, {
    readonly tool: "tieba_comments";
    readonly key: "tiebaToolComments";
    readonly label: "楼中楼";
    readonly en: "Sub-replies";
}, {
    readonly tool: "tieba_add_post";
    readonly key: "tiebaToolAddPost";
    readonly label: "回帖";
    readonly en: "Reply";
}];
export declare const TIEBA_TOOL_FIELD_KEYS: readonly string[];
export interface SettingsFieldText {
    label?: string;
    labelNote?: string;
    noteByValue?: Record<string, string>;
    hint?: string;
    hintByValue?: Record<string, string>;
    placeholder?: string;
    optionLabels?: Record<string, string>;
}
export interface SettingsFieldUi extends SettingsFieldText {
    label: string;
    /** 仅喂给宿主 Config schema 的 description；UI 不显示 */
    desc?: string;
    showIf?: {
        key: string;
        value: string | boolean | readonly (string | boolean)[];
    };
    split?: 'line';
    oneLine?: boolean;
    pair?: boolean;
    dividerBefore?: boolean;
    noDivider?: boolean;
    hideLabel?: boolean;
    standalone?: boolean;
    workspace?: boolean;
    modeKey?: string;
    scanKey?: string;
    asTitle?: boolean;
    capsule?: boolean;
    passwordInput?: boolean;
    /** 标题小字里的 {count} 取哪个同组字段的当前值 */
    noteCountKey?: string;
    /** 分条气泡实时示例用的四个参数键（基数、抖动、最短、最长） */
    noteSampleKeys?: string[];
    /** 生效时机徽标：改动后与已保存值不同时显示；缺省不设 */
    appliesOn?: 'newSession';
    /** 显式校验范围；缺省时数值字段取 schema 的 min/max，再无则 ≥0 */
    range?: readonly [number, number?];
    en?: SettingsFieldText;
}
export interface SettingsSectionMeta {
    id: string;
    title: string;
    enTitle: string;
    keys: readonly string[];
    collapsible?: boolean;
    capsuleKey?: string;
    modeGroups?: {
        restricted: readonly string[];
        global: readonly string[];
    };
}
export interface SettingsGroupMeta {
    id: string;
    title: string;
    enTitle: string;
    headerless?: boolean;
    notices?: boolean;
    noticeExtraKeys?: readonly string[];
    sections?: readonly SettingsSectionMeta[];
    fields: readonly string[];
}
export interface SettingsNoticeMeta {
    key: string;
    label: string;
    enLabel: string;
    def: string;
    labelNote?: string;
}
export declare const SETTINGS_GROUPS: readonly SettingsGroupMeta[];
/** 恢复默认时保留当前值的键（身份/白名单/记忆/工作区/连接/资源目录）。 */
export declare const SETTINGS_RESET_KEEP_KEYS: readonly string[];
export declare const SETTINGS_FIELDS: Readonly<Record<string, SettingsFieldUi>>;
export declare const SETTINGS_NOTICES: readonly SettingsNoticeMeta[];
