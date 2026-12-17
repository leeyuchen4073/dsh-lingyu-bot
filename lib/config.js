import z from '@deepseek-ai/schemastery';
import { homedir } from 'node:os';
import { join } from 'node:path';
const ENV = (name) => process.env[name] ?? '';
function homeDir() {
    return ENV('HOME') !== '' ? ENV('HOME') : (homedir() || '/tmp');
}
function expandPath(raw, fallback) {
    const value = raw.trim();
    if (value === '' || value === '~')
        return fallback;
    if (value.indexOf('~/') === 0)
        return join(homeDir(), value.slice(2));
    if (value.indexOf('$DSH_HOME/') === 0)
        return join(dshHome(), value.slice('$DSH_HOME/'.length));
    return value;
}
export function resolveMediaDir(raw) {
    return expandPath(raw, defaultMediaDir());
}
export function resolveAssetDir(raw) {
    return expandPath(raw, defaultAssetDir());
}
export function defaultPluginRoot() {
    return join(dshHome(), 'lingyu-bot');
}
export function defaultMediaDir() {
    return join(defaultPluginRoot(), 'media');
}
export function defaultAssetDir() {
    return join(defaultPluginRoot(), 'stickers');
}
export function defaultStateDir() {
    return join(defaultPluginRoot(), 'data');
}
export function defaultHistoryDir() {
    return join(defaultPluginRoot(), 'history');
}
export function resolveStateDir(raw) {
    return expandPath(raw, defaultStateDir());
}
export function dshHome() {
    return ENV('DSH_HOME') !== '' ? ENV('DSH_HOME') : join(homedir() || '/tmp', '.dsh');
}
const DEFAULT_NAPCAT_API_ALLOW = [
    'get_group_member_list',
    'get_group_member_info',
    'get_stranger_info',
    'get_forward_msg',
    'get_record',
    'get_file',
    'upload_group_file',
    'upload_private_file',
    'get_group_root_files',
    'get_group_files_by_folder',
    'get_group_file_url',
    'get_private_file_url',
    'ocr_image',
    'get_ai_characters',
    'send_group_ai_record',
    'delete_msg',
];
const INBOUND_IMAGE_MAX_PX = 2048;
const OUTBOUND_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
const INBOUND_FILE_MAX_BYTES = 20 * 1024 * 1024;
const VOICE_MAX_BYTES = 15 * 1024 * 1024;
const MEDIA_MAX_BYTES = 20 * 1024 * 1024;
/** 反向 WS 默认监听地址（与旧默认 host 127.0.0.1 + port 8643 等价）。 */
export const DEFAULT_REVERSE_URL = 'ws://127.0.0.1:8643';
const DEFAULT_REVERSE_HOST = '127.0.0.1';
const DEFAULT_REVERSE_PORT = 8643;
export const Config = z.object({
    mode: z.union([z.const('forward'), z.const('reverse')]).default('forward')
        .description('连接模式：forward = 本插件主动连接 NapCat 的 ws 服务；reverse = NapCat ws-reverse 拨入（本插件监听 reverseUrl）。设置页「连接」组改，保存即生效（会重连）。'),
    reverseUrl: z.string().default(DEFAULT_REVERSE_URL)
        .description('reverse 模式监听地址：必须是 ws://主机:端口（如 ws://127.0.0.1:8643）；跨机部署（NapCat 从其他机器拨入）改成 ws://0.0.0.0:8643 或本机局域网 IP；IPv6 用 ws://[::1]:8643；路径会被忽略'),
    url: z.string().default('ws://127.0.0.1:3001')
        .description('forward 模式的 NapCat ws 地址'),
    accessToken: z.string().role('secret').default('')
        .description('OneBot access_token（reverse 校验 / forward 发送 Authorization: Bearer）'),
    reconnectMaxAttempts: z.number().default(100)
        .description('forward 模式重连上限：连续失败达到该次数后放弃重连并打印恢复指引；0 = 无限重试（退避间隔封顶 60s）'),
    botQQ: z.string().default('')
        .description('机器人自身 QQ 号；建议手动填写。留空只能等 meta 事件自动学习，可能影响 @/引用识别、合并转发 uin 与启动期回补'),
    requireMention: z.boolean().default(true)
        .description('群聊是否仅在 @机器人（或回复其消息）时响应'),
    pokeEnabled: z.boolean().default(true)
        .description('戳一戳唤醒：收到“戳一戳”notice 时转为伪消息唤醒机器人——私聊直接响应，群聊补 @机器人 段过 @ 门；仅响应戳机器人本人的戳一戳，同一发起者 3 秒内只响应一次；false=忽略全部戳一戳'),
    replyCountsAsMention: z.boolean().default(false)
        .description('引用即叫：群聊中回复任意消息（不限于机器人自己的消息）也算 @机器人并跳过引用作者核实；默认关闭=仅回复机器人的消息才唤醒'),
    atAllCountsAsMention: z.boolean().default(false)
        .description('@全体唤醒：@全体成员也算叫醒机器人；默认关'),
    reactionOnMention: z.boolean().default(false)
        .description('群聊 @ 表情回执：群里被显式 @ 后，回合启动时给那条消息贴一个表情（set_msg_emoji_like 扩展 action；仅 NapCat/SnowLuma 支持，其他实现静默跳过）；默认关'),
    reactionEmoji: z.number().default(178)
        .description('回执表情 ID（set_msg_emoji_like 的 emoji_id）；默认 178（微笑）'),
    wakeNamesAdmin: z.array(z.string()).default([])
        .description('管理员唤醒词：群聊消息以任一唤醒词开头即视为 @机器人（仅对管理员生效）；留空=不启用'),
    wakeNamesMember: z.array(z.string()).default([])
        .description('成员唤醒词：群聊消息以任一唤醒词开头即视为 @机器人（仅对成员生效）；留空=不启用'),
    gifFramesEnabled: z.boolean().default(true)
        .description('GIF 分帧：开启后入站 .gif 附件旁边附一张 2 列 × 最多 3 行的分帧拼图（竖排），让只看得到静帧的模型看明白动图发生了什么；依赖 gifuct-js（optionalDependencies，未安装时静默降级不报错）；默认开，关掉等于回到不附分帧图的旧行为'),
    promptStyle: z.union([z.const('tag'), z.const('plain')]).default('tag')
        .description('消息格式：tag（缺省，和以前一样）给模型的每条消息包在 <msg> 标记里，群消息前面是 [HH:MM 昵称(QQ)·档位] 前缀；plain 改成自然语言——一行顶格的抬头（如「[#12] 19:36 昵称:QQ号 私聊你：」），下面原话每行缩进两个全角空格，引用写「[引用 原话作者] 原话」、合并转发写「一段合并转发（编号 …）：」，引用/转发块后续行缩进两格；系统提示词、旁观回顾跟着换写法，出站清洗两种格式的复读都认。设置页「会话」组可改，保存即生效'),
    unknownCommand: z.union([z.const('intercept'), z.const('passthrough')]).default('passthrough')
        .description('未知斜杠处理：passthrough（默认）=不像命令就当普通消息交给模型（比如聊 /tmp 目录）；intercept=把不认识的 /word 拦下来回一条提示。只有命令表里的名字/别名才算命令，不做模糊建议'),
    newMessagePolicy: z.union([z.const('queue'), z.const('steer')]).default('steer')
        .description('任务运行中的新消息处理策略（P1）：steer（默认）=插话——运行中收到的新普通纯文字消息作为补充指令加入当前任务（模型在下一步读取）并回复提交提示；queue=排队——新消息在当前任务结束后按序处理为后续回合，等待期间至多提示一次；图片/文件/语音/带引用消息与 [受限用户] 消息两种模式下都按排队处理，/steer 命令两种模式下均可用'),
    autoSteerPolicy: z.union([z.const('admin'), z.const('all')]).default('admin')
        .description('steer 模式下自动插话的发送者资格：admin（默认）=仅管理员可自动插话；all=所有非受限发送者均可。不具备资格的消息按排队处理；/steer 命令始终仅管理员、不受本项影响；queue 模式行为不变'),
    deferredTimeoutMs: z.number().default(600_000)
        .description('等待模型回复超时阈值：回合超过该时长没有任何模型输出时提示超时并登记补发跟踪，任务完成后向原聊天自动补发最终文字（走既有出站管线）；发送明确失败最多尝试 3 次（退避），结果不确定时保留记录停止自动重试；/stop 终止该聊天的补发跟踪；0=关闭超时补发'),
    inboxQueueEnabled: z.boolean().default(true)
        .description('入站串行排队：开启后每个会话一条串行链（先到先答，带图慢消息不再插队），斜杠命令不合并、注入消息不合并直接串行；全局积压超过 50 条丢弃一条并记警告；默认开——关掉就回到「不排队」的路径'),
    inboundMergeEnabled: z.boolean().default(false)
        .description('连发合并：true=同会话紧挨的几条消息并成一条投递（按发送者分组，群里只并同一个人的连发；斜杠命令不合并）；false（默认）=只串行排队、一条一条投递。合并后每条消息自带时间戳这件事还没做，先别开'),
    inboxQueueDelayMs: z.number().default(600)
        .description('连发合并窗口：同会话最后一条消息进来后等这么久再合并投递，从首条算起最多按 inboxQueueMaxWaitMs（默认 3000ms）封顶；仅在 inboundMergeEnabled 开启时生效；0=立即投递（等同关闭合并，串行链仍生效）'),
    inboxQueueMaxWaitMs: z.number().default(3000)
        .description('连发合并总封顶（毫秒）：同会话从第一条消息算起最多等待这么久就合并投递，避免持续发消息一直顺延；仅在 inboundMergeEnabled 开启时生效；0=不封顶（仅等合并窗口）；默认 3000'),
    bystanderEnabled: z.boolean().default(false)
        .description('群聊旁观：开启后未被 @ 的群消息进每群旁听缓冲，命中触发条件（提到唤醒词/话题词/明显提问/群内持续活跃）时开一次「回顾回合」，机器人可插话也可沉默（[[不回]]）；默认关'),
    bystanderCapacity: z.number().default(50)
        .description('群聊旁观：每群旁听缓冲条数上限（超出淘汰最旧）；默认 50'),
    bystanderTopics: z.array(z.string()).default([])
        .description('群聊旁观：话题词表，消息包含任一词即触发回顾（子串匹配，大小写不敏感）；默认空'),
    bystanderCooldownMinutes: z.number().default(45)
        .description('群聊旁观：每群两次回顾回合的最小间隔（分钟）；默认 45，防刷屏'),
    bystanderDailyLimit: z.number().default(20)
        .description('群聊旁观：每群每日回顾回合上限（按本地日期重置）；默认 20，防刷屏'),
    dmPolicy: z.union([z.const('open'), z.const('allowlist')]).default('open')
        .description('私聊策略：由 allowAllUsers 推导（开=open，关=allowlist）；保留键用于兼容与落盘。'),
    groupPolicy: z.union([z.const('open'), z.const('allowlist')]).default('allowlist')
        .description('群聊策略：由 allowAllGroups 推导（开=open，关=allowlist）；保留键用于兼容与落盘。'),
    allowFrom: z.array(z.string()).default([])
        .description('私聊白名单：dmPolicy=allowlist 时允许私聊的 QQ 号'),
    groupAllowFrom: z.array(z.string()).default([])
        .description('群聊白名单：groupPolicy=allowlist 时允许的群号'),
    adminUsers: z.array(z.string()).default([])
        .description('管理员 QQ 号（也可用环境变量 ONEBOT_ALLOWED_USERS 逗号分隔指定）'),
    allowAllUsers: z.boolean().default(true)
        .description('放行所有用户（仅开发用；也可用 ONEBOT_ALLOW_ALL_USERS=true）'),
    allowAllGroups: z.boolean().default(false)
        .description('允许所有群聊（对应「允许所有私聊」）：打开后所有群都放行，不再看群聊白名单与 groupPolicy；关闭（默认）时按 groupPolicy 走（allowlist=仅群聊白名单，open=所有群）。设置页「群聊策略」组可改，打开时隐藏群聊白名单'),
    ignoreSelf: z.boolean().default(true)
        .description('忽略机器人自己发出的消息（防自循环）'),
    interimMessages: z.boolean().default(true)
        .description('是否把模型每步（含工具调用之间的中间回复）的文本立即发出；false 则只发最终回复。true 时：中间消息实时可见、每条在 interimRecallMs 后自动单独撤回、回合结束先发一张整轮 t2i 小结卡再发最终回复'),
    interimRecallMs: z.number().default(90_000)
        .description('中间消息各自发送完成后多久自动单独撤回（毫秒；QQ 撤回时限约 2 分钟，建议 ≤110000）'),
    interimRecall: z.boolean().default(false)
        .description('中间消息撤回开关：false（默认）=只发不撤——中间消息照常实时发出但保留在聊天里：不排自动撤回定时器、回合结束不发小结卡也不撤回原消息，只发最终回复；true=每条中间消息在 interimRecallMs 后自动撤回，回合结束先发整轮 t2i 小结卡再立即撤回原消息'),
    sendErrorNotice: z.boolean().default(false)
        .description('一轮运行出错时向用户发送 ⚠️ 错误提示'),
    notices: z.object({
        steerAccepted: z.union([z.boolean(), z.string()]).default(false)
            .description('steer 模式下补充指令受理后的自动回执文案：false=不发自动回执；true/缺省=默认文案；非空 string=自定义文案（/steer 命令确认同样改用，false 时不影响命令确认）；空串=不发'),
        queue: z.union([z.boolean(), z.string()]).default(false)
            .description('消息排队提示文案（每个运行回合至多一条）：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        newSession: z.union([z.boolean(), z.string()]).default(false)
            .description('/new 后的提示文案：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        answerAccepted: z.union([z.boolean(), z.string()]).default(true)
            .description('问题回答回执（✔ 已提交回答）文案：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        approvalAccepted: z.union([z.boolean(), z.string()]).default(true)
            .description('权限审批回执（✅ 已放行 / 已拒绝）文案：false=不发；true/缺省=按结果发默认文案；非空 string=自定义文案；空串=不发'),
        deferredTimeout: z.union([z.boolean(), z.string()]).default(true)
            .description('等待模型回复超时提示文案：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
        rateLimited: z.union([z.boolean(), z.string()]).default(true)
            .description('消息太频繁频控提示文案（每窗口至多一条）：false=不发；true/缺省=默认文案；非空 string=自定义文案；空串=不发'),
    }).default({})
        .description('自动回执开关/自定义文案集合；缺省全部为默认文案开启（与 0.9.x 行为一致）'),
    segments: z.object({
        enabled: z.boolean().default(false)
            .description('qq_send_segments 分段发送工具开关：true=工具可用；false（默认）=工具下线（模型不可见，无法调用；正文仍按空行自动分条）'),
        intervalMs: z.number().min(0).max(3000).default(0)
            .description('分段消息相邻两段的发送间隔（毫秒，0–3000，默认 0）：0 = 自动跟随正文分条节奏（按下一段字数算、带随机抖动）；大于 0 = 固定间隔；qq_send_segments 的 intervalMs 参数可按次临时覆盖（同样截断到 0–3000）'),
    }).default({})
        .description('qq_send_segments 分段发送配置；缺省 = 工具关闭、相邻两段隔 1 秒'),
    bubblesEnabled: z.boolean().default(true)
        .description('正文按空行分条：true（默认）=一条回复按自然段拆成多条气泡依次发；false=整条一次发送（节奏参数随它隐藏）'),
    bubbleGapBaseMs: z.number().min(1).max(2000).default(150)
        .description('正文分条：下一条气泡的等待基数（毫秒 × 该条字数）；默认 150'),
    bubbleGapJitter: z.number().min(0).max(1).default(0.25)
        .description('正文分条：等待随机幅度（0 = 不抖；0.25 = ±25%）；默认 0.25'),
    bubbleGapMinMs: z.number().min(0).max(60000).default(400)
        .description('正文分条：单条最短等待（毫秒，钳制下限）；默认 400'),
    bubbleGapMaxMs: z.number().min(0).max(60000).default(6000)
        .description('正文分条：单条最长等待（毫秒，钳制上限）；默认 6000'),
    rateLimitPerMinute: z.number().default(30)
        .description('每 chat 每分钟允许的普通消息条数上限（60 秒滑动窗口）；命令消息不计入也不受限；超限时每窗口最多提示一次；0=禁用频控'),
    restrictedMemberPrefix: z.boolean().default(true)
        .description('群聊非管理员消息注入 [受限用户] 前缀（软限制）：标记只表示身份，具体限制由平台说明讲清'),
    sensitivePatterns: z.array(z.string()).default([])
        .description('出站敏感内容审计正则（默认内置 rm -rf/关机/删库/密钥 等模式；留空用默认）'),
    napcatApiAllow: z.array(z.string()).default([...DEFAULT_NAPCAT_API_ALLOW])
        .description('qq_napcat_api 放行的 OneBot 动作名；缺省 = 原先写死的那份（行为与工具说明不变）；写 * 表示禁区以外全部放行。禁区写死在代码里、配置打不开：取登录凭据和密钥（get_cookies / get_credentials / get_clientkey / get_csrf_token / request_decrypt_key）、发原始协议包（send_packet）、让协议端退出或重启（bot_exit / set_restart）、.handle_quick_operation；比较时忽略大小写、前导点和 nc_ 前缀。改了以后模型可以用 action: "list" 查看当前放行规则'),
    napcatApiFileRoots: z.array(z.string()).default([])
        .description('qq_napcat_api 本机文件放行目录：配置后，参数里像本机文件的值（绝对路径、file:// 地址，含 CQ 码里的）必须按 realpath 落在这些目录内且存在，网络共享 / 设备路径 / NTFS 流 / 相对路径一律拒绝；空数组（缺省）= 不检查，与以前一致。放开白名单（尤其 *）时建议配上'),
    mediaDirEnabled: z.boolean().default(false)
        .description('自定义媒体目录开关：关（默认）= 用默认目录 <dsh-home>/lingyu-bot/media，下面的路径不生效；开 = 用下面配置的目录'),
    mediaDir: z.string().default('~/.dsh/lingyu-bot/media')
        .description('媒体文件目录（收下来的图/语音/视频/文件，按类型分子目录）；留空默认 <dsh-home>/lingyu-bot/media'),
    assetDirEnabled: z.boolean().default(false)
        .description('自定义表情包目录开关：关（默认）= 用 <dsh-home>/lingyu-bot/stickers；开 = 用下面配置的文件夹，Bot 发贴图、找图都从这里找'),
    assetDir: z.string().default('')
        .description('Bot 自己的表情包文件夹（~/ 和 $DSH_HOME/ 会展开；留空默认 <dsh-home>/lingyu-bot/stickers）'),
    stateDir: z.string().default('~/.dsh/lingyu-bot/data')
        .description('状态文件目录（会话映射、已见、尾巴、回复 id、退休名单、trace/inbox 这些 json）；留空默认 <dsh-home>/lingyu-bot/data。只能在启动前改：直接改 settings.json 后重启 App，运行中设置接口会拒绝改这个键'),
    tempTtlHours: z.number().default(6)
        .description('入站临时媒体文件保留时长（小时），到期自动清理'),
    outboundImageMaxBytes: z.number().default(OUTBOUND_IMAGE_MAX_BYTES)
        .description('出站图片大小上限（字节）'),
    inboundImageMaxPx: z.number().default(INBOUND_IMAGE_MAX_PX)
        .description('入站图片长边上限（像素）；超过则等比压缩后交给视觉模型，<=0 禁用'),
    maxVoiceBytes: z.number().default(VOICE_MAX_BYTES)
        .description('出站语音大小上限（字节）'),
    maxFileBytes: z.number().default(MEDIA_MAX_BYTES)
        .description('出站视频/文件大小上限（字节）'),
    sttEnabled: z.boolean().default(true)
        .description('入站语音是否转写（需要 ffmpeg 和 whisper CLI；失败时降级为 [语音] 占位）'),
    sttEngine: z.union([z.const('auto'), z.const('openai'), z.const('whisper-cpp'), z.const('custom'), z.const('dsh')]).default('auto')
        .description('STT 引擎：auto 自动探测 whisper-cli / whisper / mlx_whisper；dsh = 宿主语音转写服务（实验性语音转写插件提供，宿主未启用时降级）'),
    sttCommand: z.string().default('')
        .description('custom 引擎的程序名/路径'),
    sttArgs: z.array(z.string()).default([])
        .description('custom 引擎参数模板，{file} 与 {out} 会被替换'),
    sttModel: z.string().default('small')
        .description('whisper.py 用的模型：small/base/medium... 或 .pt 路径'),
    sttModelCpp: z.string().default('small')
        .description('whisper.cpp 用的模型名或 .bin 绝对路径'),
    sttTimeoutMs: z.number().default(60_000)
        .description('单次转写超时（毫秒，默认 60000）；超时后占位即终态，不追加转写'),
    textImageThreshold: z.number().default(350)
        .description('回复正文超过该长度（字符数）时渲染为文字图卡片发送；<=0 禁用卡片路径'),
    textImageEnabled: z.boolean().default(true)
        .description('文字图卡片总开关：false = 一律走纯文本，便于复制'),
    cardFooter: z.string().default('灵雨机器人')
        .description('文字图卡片页脚品牌文字（"Powered by <brand>"）'),
    fontFiles: z.array(z.string()).default([])
        .description('t2i 渲染器注册的字体文件路径（Linux/自定义字体；macOS 自动用系统字体）'),
    fontFamilies: z.array(z.string()).default([])
        .description('t2i 渲染器优先使用的字体家族名（覆盖平台默认）'),
    monoFamilies: z.array(z.string()).default([])
        .description('t2i 渲染器代码文本优先使用的等宽字体家族名（优先于 fontFamilies 与平台默认，如 Cascadia Code / Consolas）'),
    agentPreset: z.string().default('standard')
        .description('QQ 会话加入的 agent 预设 id；默认 standard，留空则用部署默认（settings 的 agent-presets.default）。创建时总是解析有效预设并写入会话 header，Web 界面可见；resume 优先恢复会话自己记录的预设'),
    agentPresetGroup: z.string().default('')
        .description('权限分档：群聊会话的 agent 预设 id（粗档）——设置后群聊优先使用它，私聊仍用 agentPreset；留空 = 群私同源'),
    memberTools: z.union([z.const('none'), z.const('all')]).default('none')
        .description('成员档位（非管理员）的工具权限：none=只用聊天那几手（发消息/图片/语音/文件/分段/戳一戳/群历史；撤回只限机器人自己发的消息；合并转发可自查、发送仅管理员；默认）；all=放开全部 qq_* 工具（整群信任时用；提示词会跟着改口）'),
    askCardRelayEnabled: z.boolean().default(true)
        .description('提问卡转发：模型用 ask_user_question 提问时，把提问卡推到 QQ 并按你的回复结算（默认开）；关掉 = 由宿主 Web 面板弹出选项卡，QQ 里看不到'),
    approvalRelayEnabled: z.boolean().default(true)
        .description('权限审批转发：宿主要求批准敏感操作时，把审批卡推到 QQ，回「允许/拒绝」结算（默认开）；关掉 = 由宿主 Web 面板弹出审批卡'),
    workspacePath: z.string().default('')
        .description('QQ 会话的工作区目录（写入会话 cwd，并自动归入该工作区，不存在则创建）；留空时使用宿主进程工作目录并在启动时告警提醒（宿主未提供可编程查询的默认工作区），单聊 /workspace 覆盖优先且已持久化到会话映射文件，重启/恢复失败均不丢失'),
    groupWorkspacePath: z.string().default('')
        .description('群工作区目录：设置后群聊会话默认落在该独立目录（自动归入该工作区），私聊不受影响；单聊 /workspace 覆盖仍最优先；留空 = 群聊与私聊同源 workspacePath（默认，维持现行为）'),
    startupResumeEnabled: z.boolean().default(true)
        .description('启动恢复会话（#61 建议 2）：插件启动时按映射文件（chat-sessions.json）恢复各 chat 的上次会话（默认开，与既有行为一致）。设为 false 后每次重启都开全新会话——启动不 resume、不 retire 旧会话、也不把映射条目留作重试载体，每个 chat 的首条消息走新建路径（映射随之更新为新会话 id），旧会话日志文件保留不动。设置页「会话」组可改，保存即生效'),
    dmPromptFile: z.string().default('~/.dsh/lingyu-bot/prompts/dm.md')
        .description('私聊附加设定文件路径：默认 .md，也可以填 .txt 等任意纯文本文档（读的是文件内容，不按扩展名挑）；支持 ~/ 展开；文件内容（剥行首尾空白）注入私聊会话 system prompt 的「本会话附加设定」段，文件编辑后即时生效（mtime 缓存失效）；留空 = 不注入'),
    groupPromptFile: z.string().default('~/.dsh/lingyu-bot/prompts/group.md')
        .description('群聊附加设定文件路径：同 dmPromptFile，只对群聊（group:）会话生效；留空 = 不注入（默认）'),
    memoryFilesEnabled: z.boolean().default(true)
        .description('记忆文件开关：开启后把 memoryFiles 列表里的文件内容注入私聊会话 system prompt（单文件超过 512KB 按大小跳过，正常文件原样拼接、不截断；群聊不喂记忆）；默认开'),
    memoryFiles: z.array(z.string()).default([])
        .description('记忆文件路径列表：支持 ~/ 展开；仅在 memoryFilesEnabled 开启且私聊会话生效'),
    chatTailsEnabled: z.boolean().default(true)
        .description('上下文尾巴开关：开启后 /new 把上一会话最后几句带进新会话，模型开场先接上一段话头；默认开（关掉则 /new 就是纯新会话）'),
    chatTailsMaxMessages: z.number().min(1).max(50).default(8)
        .description('续接条数上限（默认 8，1–50）：每个 chat 保留最近几条消息供 /new 续接；每条另按 300 字符截断，落盘 stateDir/chat-tails.json'),
    newSessionGreeting: z.boolean().default(true)
        .description('/new 之后让模型先说一句：带上上一会话的最后几句，别一睁眼干等着；默认开'),
    firstMessageAsUser: z.boolean().default(true)
        .description('会话第一条按 user 注入：宿主只认这个来源才会自动起标题，插件建的会话就不会一直叫「未命名」；默认开，只认第一条'),
    forceSessionId: z.string().default('')
        .description('强制绑定的私聊会话 id：形如 onebot-private-<QQ>-<id>，只作用于该 QQ 的私聊（其它私聊照常自动会话 ID）；留空或下面的开关关着 = 照常读 chat-sessions.json；新会话也按这个 id 走（有旧会话就恢复，没有就按它新建）'),
    forceSessionEnabled: z.boolean().default(false)
        .description('强制绑定开关：关（默认）时 forceSessionId 填了也不生效，完全走自动会话 id + 自动恢复；开时只对 id 里 QQ 的私聊强制用填的那个 id'),
    titleSyncEnabled: z.boolean().default(false)
        .description('会话标题同步：开启后每条 QQ 用户消息派发回合后触发宿主会话标题刷新（一次小 LLM 调用，等价宿主自动标题 all-prompts 的原行为——QQ 消息的来源标记不会触发宿主自动标题，本开关补上）；用户在宿主里手动钉住的标题永不覆盖；标题服务未部署或刷新失败时静默降级（仅告警日志）；默认关闭；保存即生效'),
    inboundFileMaxBytes: z.number().default(INBOUND_FILE_MAX_BYTES)
        .description('QQ 入站文件最大字节数（直链/base64 拉取，0 = 不限制）'),
    allowPrivateHosts: z.boolean().default(true)
        .description('下载 SSRF 防护逃生门：true（默认）=允许解析到私网/环回/链路本地地址的下载目标（NapCat 文件服务器或反代部署在本机/内网的场景）；false=拒绝私网/环回/链路本地目标（协议仅 http/https、重定向逐跳复检仍生效）'),
    fileRefRoots: z.array(z.string()).default([])
        .description('允许复制的 file:// 源根目录列表；空数组（默认）拒绝所有入站 file:// ref；路径按 realpath 校验，必须在这些根目录内'),
    allowCidrs: z.array(z.string()).default([])
        .description('可选 CIDR 白名单（IPv4/IPv6，如 100.64.0.0/10、fd7a:115c:a1e0：/48）：只放行这些私网段，其他私网/环回仍拒绝；空数组保持原行为'),
    chatIdleEvictDays: z.number().default(0)
        .description('会话空闲淘汰天数：chat 超过该天数无任何活动时，在下一条入站消息处理前清理其 agent（会话先落盘 flush、映射保留，之后同一 chat 的消息可 resume 恢复原会话）；0 = 禁用'),
    dedupWindowSeconds: z.number().default(300)
        .description('入站消息去重窗口：同一会话内相同 message_id 在该窗口内重投（断线重连重放等）只处理第一条，后续静默跳过并记 debug；仅对会触发回复处理的消息事件生效（notice/meta 类不经过此闸）；0 = 禁用去重'),
    actionRatePerMinute: z.number().default(20)
        .description('主动写操作每分钟全桥合计上限：约束 qq_send_image/voice/video/file/segments 与 qq_send_forward 等工具发起的主动发送（回合内的被动回复/interim/通知不受此闸，由 rateLimitPerMinute 与离线队列上限约束）；超限拒发并记 warn 与审计；0 = 禁用分钟限额'),
    actionRatePerDay: z.number().default(500)
        .description('主动写操作每日（本地自然日）全桥合计上限：口径同 actionRatePerMinute；超限拒发并记 warn 与审计，次日自动恢复；0 = 禁用日限额'),
    actionAuditEnabled: z.boolean().default(true)
        .description('主动写审计：每次主动写（成功/失败）与拒发事件追加写一行 JSON 到 stateDir/qq-actions.log（含 ts/chatId/action/ok/reason）；写失败仅 warn 不影响发送'),
    outboundDefenseEnabled: z.boolean().default(true)
        .description('出站防御（默认开）：回复正文先经 cleanOutboundText 清洗——砍复读（同一小段连着 8 次以上或整行连着 5 行以上）、切掉模型复读出来的 <msg> 信封尾巴、剥半截 DSML/收尾标记，残留的 [[reply…]]/[[qq_forward]] 歪写标记兜底删除，正文里的 [[at:QQ号]] 换成真 at 段；独立成行的 URL 保留不删'),
    asideOnlySilentEnabled: z.boolean().default(true)
        .description('旁白静默：整条回复只剩括号旁白（如「（嗯……）」）时静默不发送；默认开（关掉则照常发送旁白）'),
    hostTurnSilent: z.boolean().default(false)
        .description('宿主轮静默：网页、定时任务、其它插件注入这类不是 QQ 发起的轮，回复默认也会推到 QQ；打开后这些轮的回复不再推 QQ（做宿主侧对话测试时打开，免得和网页里的内容重复），要回用户得靠 qq_* 工具'),
    traceEnabled: z.boolean().default(false)
        .description('链路追踪：为每条入站消息生成 traceId 并贯穿入站→模型回合→出站，决策事件（含限流/去重/白名单/@ 门控/闸门拒发与每个静默丢弃分支的中文 reason）逐行 JSON 落盘 stateDir/qq-trace.jsonl（1MiB 改名轮转，保留 qq-trace.1–4.jsonl，共 5 个文件；同一原因 5 分钟限频）；默认关闭——关闭时不生成 traceId、不落盘、决策行为与 0.6.0 完全一致'),
    traceLevel: z.union([z.const('debug'), z.const('warn')]).default('debug')
        .description('追踪事件级别：debug=记录全部决策事件；warn=仅记录 ok:false（被拒/失败/丢弃）事件'),
    recordInbound: z.boolean().default(false)
        .description('入站录制：把收到的每条入站事件（含被门控跳过的，附当时决策 reason）按可回放形状逐行 JSON 追加写 stateDir/qq-inbox.jsonl（2MiB 改名轮转，保留 qq-inbox.1/2.jsonl；注入的帧不会被二次录制）；纯旁路：写失败仅 warn 限频，绝不影响回复管线；默认关闭——零文件零开销'),
    inboxRedact: z.boolean().default(true)
        .description('录制脱敏：落盘前把帧中 6 位以上的数字串（QQ 号/群号等）脱敏为前 3 位+****（数字型 id 字段一并处理），便于把录制文件发给别人离线回放；默认开启'),
    injectEnabled: z.boolean().default(false)
        .description('事件注入通道（仅调试用——信任边界：注入是调试通道，勿在生产开启）：开启后监听 stateDir/qq-inject.jsonl，有新行就喂进真实入站管线（trace 事件标 stage=inject）；启动时已存在的历史行跳过并记一条说明；默认关闭'),
    injectDryRun: z.boolean().default(true)
        .description('注入干跑：true（默认）=注入回合触发的全部出站写操作（发消息/撤回等，含异步模型回合的最终回复——拦截点在出站动作层）被拦截计数、原文进 trace 事件、绝不真发 QQ；false=注入内容会真实发送，仅限隔离环境实验'),
    androidAccessibilityEnabled: z.boolean().default(true)
        .description('Android 无障碍补回：宿主每次重启，系统都会把 dsh 的设备控制无障碍服务从 enabled_accessibility_services 里踢掉；开启后插件挂载时用 root 静默补回（幂等、只补不删）；没有 root/没授权/写失败一律只记 debug、不影响启动；默认开（Android 主平台；没有 root/没授权时内部会降级，不影响启动）'),
    androidAccessibilityService: z.string().default('')
        .description('Android 无障碍服务组件：留空 = 自动探测。手填时必须填本宿主自己的无障碍服务（包名要和宿主包名一致），填别的会被忽略。格式：包名/服务类名。探测顺序：已启用列表里属于本宿主包名的项 → pm dump 本宿主包 → 这里手填 → 都没有就跳过，绝不猜一个写进系统设置；宿主包名解析不出来时手填是唯一线索，会被当成自己的（日志标「宿主包名未知」）'),
    initiativeEnabled: z.boolean().default(false)
        .description('主动开口：隔一阵自己起个话头（注入该 chat 的会话，不走 QQ 信封）'),
    initiativeFollowPrivate: z.boolean().default(true)
        .description('跟随私聊：自动跟管理员的私聊 chat（换新会话也跟，不用改配置）'),
    initiativeChatIds: z.string().default('')
        .description('手动目标 chat id（private:QQ / group:群号；逗号、顿号或换行分隔；群聊必须写这里）'),
    initiativeIntervalMinutes: z.number().default(10)
        .description('检查间隔（分钟）：冷却到点会精确触发；条件不满足（忙/刚聊过/安静时段）时隔这么久再检查一次'),
    initiativeCooldownMinMinutes: z.number().default(10)
        .description('冷却最短（分钟，0–60）：成功开口后，下次间隔在最短–最长之间随机'),
    initiativeCooldownMaxMinutes: z.number().default(30)
        .description('冷却最长（分钟，0–60）'),
    initiativeSkipAfterChatMinutes: z.number().default(10)
        .description('刚聊过跳过：该 chat 最后一条真实消息距今不到这么多分钟就先不搭话；0 = 不管'),
    initiativeSkipAfterChatJitter: z.number().default(0.25)
        .description('刚聊过跳过的随机幅度（0–1）：每次判定在 ±幅度 内抖动跳过分钟数；0 = 不抖'),
    initiativeQuietStart: z.number().default(23)
        .description('安静开始（时，0–23）；与结束相同 = 不启用'),
    initiativeQuietEnd: z.number().default(8)
        .description('安静结束（时，0–23）'),
    initiativeText: z.string().default('')
        .description('附加念头：主动开口时塞进念头里的自定义内容；空着用自动唤醒提示'),
    logLevel: z.union([z.const('debug'), z.const('info'), z.const('warn'), z.const('error')]).default('info')
        .description('控制台日志级别门槛（debug < info < warn < error）：低于该级别的日志不输出。debug=全部输出（含「session 事件早退」等调试行）；info=常规信息（启动、连接建立、meta 事件等，默认）；warn=仅警告与错误；error=仅错误'),
});
/**
 * 解析反向 WS 监听地址（只接受 ws://host:port，端口 0–65535，IPv6 用 [::1]）。
 * 返回 `{ error }` 或 `{ host, port }`；供校验与监听解析共用，永不抛错。
 */
function parseReverseListenUrl(raw) {
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (text === '')
        return { error: '必须是 ws://host:port 形式的地址' };
    const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//.exec(text);
    if (scheme === null)
        return { error: '必须是 ws://host:port 形式的地址' };
    if (scheme[1].toLowerCase() !== 'ws')
        return { error: '只支持 ws:// 协议（不支持 wss:// 等）' };
    const rest = text.slice(scheme[0].length);
    if (rest.includes('@'))
        return { error: '不支持用户名/密码' };
    const authority = rest.split(/[/?#]/, 1)[0] ?? '';
    if (authority === '')
        return { error: '缺少主机地址' };
    let host = '';
    let portText = '';
    let bracketed = false;
    if (authority.startsWith('[')) {
        bracketed = true;
        const close = authority.indexOf(']');
        if (close < 0)
            return { error: 'IPv6 地址缺少右方括号（如 ws://[::1]:8643）' };
        host = authority.slice(1, close);
        const tail = authority.slice(close + 1);
        if (tail === '')
            return { error: '必须带端口' };
        if (!tail.startsWith(':'))
            return { error: '主机地址不合法' };
        portText = tail.slice(1);
    }
    else {
        const colon = authority.lastIndexOf(':');
        if (colon < 0)
            return { error: '必须带端口' };
        host = authority.slice(0, colon);
        portText = authority.slice(colon + 1);
        if (host === '')
            return { error: '缺少主机地址' };
        if (host.includes(':'))
            return { error: `IPv6 地址需用方括号包裹（如 ws://[::1]:8643）` };
        if (!/^[A-Za-z0-9._-]+$/.test(host))
            return { error: '主机地址不合法' };
    }
    if (host === '')
        return { error: '缺少主机地址' };
    if (bracketed && (!host.includes(':') || !/^[0-9a-fA-F:.]+$/.test(host)))
        return { error: `IPv6 地址不合法（如 ws://[::1]:8643）` };
    if (portText === '')
        return { error: '必须带端口' };
    if (!/^\d+$/.test(portText))
        return { error: '端口必须是 0–65535 的数字' };
    const port = Number(portText);
    if (!Number.isInteger(port) || port < 0 || port > 65535)
        return { error: '端口必须是 0–65535 的数字' };
    return { host, port };
}
/** 校验反向 WS 监听地址；合法返回 undefined，非法返回中文原因（不抛错）。 */
export function reverseListenUrlError(raw) {
    const parsed = parseReverseListenUrl(raw);
    return 'error' in parsed ? parsed.error : undefined;
}
/** 解析反向 WS 监听 host/port；无效（含空串/非字符串）回退默认 127.0.0.1:8643，永不抛错。 */
export function reverseListenAddress(raw) {
    const parsed = parseReverseListenUrl(raw);
    return 'error' in parsed ? { host: DEFAULT_REVERSE_HOST, port: DEFAULT_REVERSE_PORT } : parsed;
}
/** 校验正向 WS 连接地址（ws:// 或 wss://，端口可省略）；合法返回 undefined，非法返回中文原因。 */
export function forwardUrlError(raw) {
    if (typeof raw !== 'string' || raw.trim() === '')
        return '必须是 ws:// 或 wss:// 地址（如 ws://127.0.0.1:3001）';
    let url;
    try {
        url = new URL(raw.trim());
    }
    catch {
        return '必须是 ws:// 或 wss:// 地址（如 ws://127.0.0.1:3001）';
    }
    if (url.protocol !== 'ws:' && url.protocol !== 'wss:')
        return '只支持 ws:// 或 wss:// 协议';
    if (url.hostname === '')
        return '缺少主机地址';
    if (url.username !== '' || url.password !== '')
        return '不支持用户名/密码';
    return undefined;
}
export function unknownConfigKeys(config) {
    const dict = Config.dict ?? {};
    const known = new Set(Object.keys(dict));
    if (config === null || typeof config !== 'object' || Array.isArray(config))
        return [];
    return Object.keys(config).filter(key => !known.has(key)).sort();
}
export const SETTINGS_GROUPS = [
    { id: 'connection', title: '连接', enTitle: 'Connection', headerless: true, fields: ['mode', 'url', 'reverseUrl', 'accessToken', 'napcatApiAllow', 'napcatApiFileRoots', 'allowPrivateHosts'] },
    { id: 'general', title: '通用', enTitle: 'General', headerless: true, fields: ['initiativeEnabled', 'initiativeFollowPrivate', 'initiativeChatIds', 'initiativeIntervalMinutes', 'initiativeCooldownMinMinutes', 'initiativeCooldownMaxMinutes', 'initiativeSkipAfterChatMinutes', 'initiativeSkipAfterChatJitter', 'initiativeQuietStart', 'initiativeQuietEnd', 'initiativeText', 'botQQ', 'adminUsers', 'memoryFilesEnabled', 'memoryFiles', 'dmPromptFile', 'groupPromptFile', 'firstMessageAsUser', 'titleSyncEnabled', 'askCardRelayEnabled', 'approvalRelayEnabled'] },
    { id: 'session', title: '会话', enTitle: 'Session', headerless: true, fields: ['startupResumeEnabled', 'forceSessionEnabled', 'forceSessionId', 'newSessionGreeting', 'chatTailsEnabled', 'chatTailsMaxMessages', 'agentPreset', 'agentPresetGroup', 'workspacePath', 'groupWorkspacePath', 'chatIdleEvictDays', 'promptStyle'] },
    {
        id: 'permissions', title: '权限', enTitle: 'Permissions', headerless: true, fields: ['allowFrom', 'allowAllUsers', 'allowAllGroups', 'groupAllowFrom', 'requireMention', 'bystanderEnabled', 'bystanderCapacity', 'bystanderCooldownMinutes', 'bystanderDailyLimit', 'bystanderTopics', 'wakeNamesAdmin', 'wakeNamesMember', 'replyCountsAsMention', 'atAllCountsAsMention', 'reactionOnMention', 'reactionEmoji', 'pokeEnabled', 'restrictedMemberPrefix', 'memberTools'],
        sections: [
            { id: 'dm', title: '私聊策略', enTitle: 'DM policy', keys: ['allowAllUsers', 'allowFrom'] },
            { id: 'group', title: '群聊策略', enTitle: 'Group chats', keys: ['allowAllGroups', 'groupAllowFrom', 'wakeNamesAdmin', 'wakeNamesMember', 'requireMention', 'bystanderEnabled', 'bystanderCapacity', 'bystanderCooldownMinutes', 'bystanderDailyLimit', 'bystanderTopics', 'pokeEnabled', 'atAllCountsAsMention', 'reactionOnMention', 'reactionEmoji', 'replyCountsAsMention', 'restrictedMemberPrefix', 'memberTools'] },
        ],
    },
    { id: 'behavior', title: '行为', enTitle: 'Behavior', headerless: true, fields: ['bubblesEnabled', 'bubbleGapBaseMs', 'bubbleGapJitter', 'bubbleGapMinMs', 'bubbleGapMaxMs', 'segments.enabled', 'segments.intervalMs', 'inboundMergeEnabled', 'inboxQueueDelayMs', 'inboxQueueMaxWaitMs', 'rateLimitPerMinute', 'deferredTimeoutMs', 'inboxQueueEnabled', 'outboundDefenseEnabled', 'asideOnlySilentEnabled', 'hostTurnSilent', 'ignoreSelf', 'interimMessages', 'interimRecall', 'interimRecallMs', 'sendErrorNotice', 'unknownCommand', 'newMessagePolicy', 'autoSteerPolicy', 'sensitivePatterns'] },
    { id: 'media', title: '媒体', enTitle: 'Media', headerless: true, fields: ['assetDirEnabled', 'assetDir', 'gifFramesEnabled', 'sttEnabled', 'sttEngine', 'sttCommand', 'sttArgs', 'sttModel', 'sttModelCpp', 'textImageEnabled', 'textImageThreshold', 'cardFooter', 'fontFiles', 'fontFamilies', 'outboundImageMaxBytes', 'inboundImageMaxPx', 'maxVoiceBytes', 'inboundFileMaxBytes', 'maxFileBytes'] },
    { id: 'diagnostics', title: '诊断', enTitle: 'Diagnostics', headerless: true, fields: ['androidAccessibilityEnabled', 'androidAccessibilityService', 'actionAuditEnabled', 'traceEnabled', 'recordInbound', 'inboxRedact', 'injectEnabled', 'injectDryRun', 'logLevel'] },
];
export const SETTINGS_FIELDS = {
    mode: { label: '连接模式', labelNote: '（连 NapCat 的通道）', hint: '正向=插件以 WebSocket 连 NapCat；反向=NapCat 连本插件', optionLabels: { forward: '正向', reverse: '反向' }, en: { label: 'Connection mode', labelNote: ' (how it links to NapCat)', hint: 'Forward = this plugin connects out to NapCat; reverse = NapCat dials into this plugin', optionLabels: { forward: 'Forward', reverse: 'Reverse' } } },
    reverseUrl: { label: '反向 WS 监听地址', showIf: { key: 'mode', value: 'reverse' }, placeholder: 'NapCat 网络配置里的 WebSocket 客户端地址', en: { label: 'Reverse WS listen address', placeholder: 'WebSocket client address in NapCat network settings' } },
    url: { label: '正向 WS 服务器地址', showIf: { key: 'mode', value: 'forward' }, placeholder: 'NapCat 网络配置里的 WebSocket 服务端地址', en: { label: 'Forward WS server address', placeholder: 'WebSocket server address from NapCat settings' } },
    accessToken: { label: '访问令牌（AccessToken）', hint: '反向模式必填；正向按 NapCat 配置', en: { label: 'Access token (AccessToken)', hint: 'Required in reverse mode; forward follows NapCat settings' } },
    napcatApiAllow: { label: 'NapCat API 放行动作', hint: 'qq_napcat_api 可调用的动作；* = 禁区外全放行。禁区：cookie/凭据/密钥、原始协议包、退出或重启协议端、.handle_quick_operation（写了也不放行）', placeholder: '动作名，逗号、顿号或换行分隔；或只写 *', en: { label: 'NapCat API allowed actions', hint: 'Actions qq_napcat_api may call; * = all outside the deny zone. Deny: cookies/credentials/keys, raw packets, exiting or restarting the protocol end, .handle_quick_operation (never allowed)', placeholder: 'Action names separated by commas, enumeration commas, or newlines; or just *' } },
    napcatApiFileRoots: { label: 'NapCat API 本机文件目录', hint: 'qq_napcat_api 传本机文件时，必须落在这些目录内；留空不检查，放开动作（尤其 *）时建议填上', placeholder: '一行一个绝对路径', en: { label: 'NapCat API local file roots', hint: 'Local files passed to qq_napcat_api must sit inside these directories; empty = not checked. Recommended when widening actions (especially *)', placeholder: 'One absolute path per line' } },
    allowPrivateHosts: { label: '允许下载本机/内网地址', hint: '默认开（允许本机/内网）；关闭则拦内网/回环链接', en: { label: 'Allow localhost/private-network downloads', hint: 'On by default (allows localhost/private addresses); off blocks private/loopback download links' } },
    botQQ: { label: '机器人 QQ 号', placeholder: '机器人自己的 QQ 号（请手动填写）', en: { label: 'Bot QQ id', placeholder: 'The bot\'s own QQ id (enter it manually)' } },
    adminUsers: { label: '管理员 ID', labelNote: '谁能触发与使用', oneLine: true, placeholder: '逗号、顿号或换行分隔', en: { label: 'Admin IDs', labelNote: 'Who can trigger it', placeholder: 'Separate with commas, enumeration commas, or newlines' } },
    memoryFilesEnabled: { label: '私聊记忆', labelNote: '文件内容并入提示词；保存即生效', en: { label: 'DM memory', labelNote: 'File contents are merged into the prompt; takes effect immediately' } },
    dmPromptFile: { label: '私聊提示词文件', placeholder: '~/.dsh/lingyu-bot/prompts/dm.md', en: { label: 'DM prompt file' } },
    groupPromptFile: { label: '群聊提示词文件', placeholder: '~/.dsh/lingyu-bot/prompts/group.md', en: { label: 'Group prompt file' } },
    memoryFiles: { label: '记忆文件', hideLabel: true, showIf: { key: 'memoryFilesEnabled', value: true }, placeholder: '文件绝对路径；分割方式：逗号、顿号、换行', en: { label: 'Memory files', placeholder: 'Absolute file paths; split by comma, enumeration comma, or newline' } },
    firstMessageAsUser: { label: '首条按 User 注入', hint: '开启后首条消息按 User 注入，宿主可自动命名会话；关闭则保持默认名', en: { label: 'Inject first message as User', hint: 'The first message is injected as User so the host can auto-name the session; off = keep the default name' } },
    titleSyncEnabled: { label: 'QQ 会话标题同步', hint: '每条消息后让宿主刷新会话标题（一次小 LLM 调用）；手动命名的标题不覆盖', en: { label: 'QQ session title sync', hint: 'Let the host refresh session titles after each message (one small LLM call); manually named titles are kept' } },
    askCardRelayEnabled: { label: '提问卡转发', hintByValue: { true: '将提问卡推到 QQ，按提示回复作答', false: '由宿主 Web 面板弹出选项卡，在面板里作答' }, en: { label: 'Ask-card relay', hintByValue: { true: 'Push the question card to QQ and answer by the prompt', false: 'The host Web panel shows the option card; answer there' } } },
    approvalRelayEnabled: { label: '权限审批转发', hintByValue: { true: '将审批卡推到 QQ，按提示回复「允许」或「拒绝」', false: '由宿主 Web 面板弹出审批卡，等用户在那里选择' }, en: { label: 'Approval relay', hintByValue: { true: 'Push the approval card to QQ and reply allow / reject', false: 'The host Web panel shows the approval card; choose there' } } },
    startupResumeEnabled: { label: '启动恢复会话', appliesOn: 'restart', hint: '启动时恢复各聊天上次的会话；关闭则重启开新会话（旧记录保留）。改完重启插件生效', en: { label: 'Resume sessions on startup', hint: 'Rejoin each chat\'s last session on startup; off = new sessions after restart (old records kept). Applies after a plugin restart' } },
    forceSessionEnabled: { label: '强制会话 ID 绑定', appliesOn: 'newSession', labelNote: '仅私聊（id 里 QQ 对应的那个）；关闭或留空走自动会话 ID', en: { label: 'Forced session id binding', labelNote: 'Private chats only (the one whose QQ is in the id); off or empty = automatic session id' } },
    forceSessionId: { label: '强制会话 ID', appliesOn: 'newSession', hideLabel: true, showIf: { key: 'forceSessionEnabled', value: true }, placeholder: '固定私聊会话 ID（onebot-private-<QQ>-<id>；留空 = 不强制）', en: { label: 'Force session id', placeholder: 'Fixed private-chat session id (onebot-private-<QQ>-<id>; empty = no force)' } },
    newSessionGreeting: { label: '新会话主动开口', hint: '/new 之后让模型先开口；会参考最近的聊天记录', en: { label: 'Greet on new sessions', hint: 'After /new the model speaks first; uses recent chat history' } },
    chatTailsEnabled: { label: '聊天续接', labelNote: '主动开口时，参考最近 8 条聊天记录', showIf: { key: 'newSessionGreeting', value: true }, en: { label: 'Chat carry-over', labelNote: 'Include the last 8 messages when greeting' } },
    chatTailsMaxMessages: { label: '续接条数', hideLabel: true, showIf: { key: 'chatTailsEnabled', value: true }, placeholder: '条数，默认 8', en: { label: 'Carry-over lines', placeholder: 'lines, default 8' } },
    agentPreset: { label: '新会话智能体预设', appliesOn: 'newSession', placeholder: '两个智能体预设项留空则用宿主预设，默认：standard', en: { label: 'Agent preset for new sessions', placeholder: 'standard' } },
    agentPresetGroup: { label: '群聊智能体预设', appliesOn: 'newSession', labelNote: '留空跟私聊走', placeholder: 'standard, code, minimal, cordis, redteam, unrestricted', en: { label: 'Agent preset for group sessions', labelNote: 'Empty = same as DM' } },
    workspacePath: { label: '私聊默认工作区路径', appliesOn: 'newSession', labelNote: '私聊新会话的默认目录', workspace: true, en: { label: 'Default DM workspace path', labelNote: 'Default directory for new DM sessions' } },
    groupWorkspacePath: { label: '群聊默认工作区路径', appliesOn: 'newSession', labelNote: '新会话默认目录，留空跟私聊走', workspace: true, en: { label: 'Default group workspace path', labelNote: 'Default directory for new group sessions; empty = same as DM' } },
    chatIdleEvictDays: { label: '会话空闲淘汰', labelNote: '超时卸载会话，历史保留', placeholder: '天：0 = 不淘汰', range: [0], en: { label: 'Idle-session eviction', labelNote: 'Unload idle sessions from memory (history kept, resumes on return)', placeholder: 'days: 0 = never evict' } },
    promptStyle: { label: '消息格式', hintByValue: { tag: '按标记写：谁、在哪儿、编号都在前缀行，正文包在 <msg> 里', plain: '按自然语言写：一行抬头写时间、谁、在哪儿，原话缩进两格' }, optionLabels: { tag: '标记（默认）', plain: '自然语言' }, en: { label: 'Message format', hintByValue: { tag: 'Tags: sender, place and id sit on the prefix line; body is wrapped in <msg>', plain: 'Plain text: one header line (time, sender, where), body indented' }, optionLabels: { tag: 'Tags (default)', plain: 'Natural language' } } },
    initiativeEnabled: { label: '主动开口', hint: '隔一阵自己起个话头，走这个 chat 的会话；总开关', en: { label: 'Initiative chat', hint: 'Start a conversation on your own after a while, in the chat\'s session; master switch' } },
    initiativeFollowPrivate: { label: '跟随私聊', labelNote: '自动跟管理员的私聊，换新会话也不用改', showIf: { key: 'initiativeEnabled', value: true }, en: { label: 'Follow private chat', labelNote: 'Auto-follows admin private chats; new sessions keep working without config' } },
    initiativeChatIds: { label: '手动目标', labelNote: 'chat id：private:QQ / group:群号', showIf: { key: 'initiativeEnabled', value: true }, placeholder: 'group:123456, private:123456', en: { label: 'Manual targets', labelNote: 'chat ids: private:QQ / group:id', placeholder: 'group:123456, private:123456' } },
    initiativeIntervalMinutes: { label: '检查间隔', labelNote: '（分钟）；冷却到点精确触发，条件不满足时隔这么久再看', showIf: { key: 'initiativeEnabled', value: true }, range: [1, 1440], placeholder: '10', en: { label: 'Check interval', labelNote: ' (minutes); cooldown fires exactly, retry this often when blocked', placeholder: '10' } },
    initiativeCooldownMinMinutes: { label: '冷却最短', labelNote: '（分钟）', pair: true, noDivider: true, showIf: { key: 'initiativeEnabled', value: true }, range: [0, 60], placeholder: '10', en: { label: 'Cooldown min', labelNote: ' (minutes)', placeholder: '10' } },
    initiativeCooldownMaxMinutes: { label: '冷却最长', labelNote: '（分钟）', pair: true, noDivider: true, showIf: { key: 'initiativeEnabled', value: true }, range: [0, 60], placeholder: '30', en: { label: 'Cooldown max', labelNote: ' (minutes)', placeholder: '30' } },
    initiativeSkipAfterChatMinutes: { label: '刚聊过跳过', labelNote: '（分钟）', pair: true, noDivider: true, showIf: { key: 'initiativeEnabled', value: true }, range: [0, 1440], placeholder: '10', en: { label: 'Skip after chat', labelNote: ' (minutes)', placeholder: '10' } },
    initiativeSkipAfterChatJitter: { label: '随机幅度', labelNote: '（0–1）', pair: true, noDivider: true, showIf: { key: 'initiativeEnabled', value: true }, range: [0, 1], placeholder: '0.25', en: { label: 'Skip jitter', labelNote: ' (0–1)', placeholder: '0.25' } },
    initiativeQuietStart: { label: '安静开始', labelNote: '（时）', pair: true, noDivider: true, showIf: { key: 'initiativeEnabled', value: true }, range: [0, 23], placeholder: '23', en: { label: 'Quiet start', labelNote: ' (hour)', placeholder: '23' } },
    initiativeQuietEnd: { label: '安静结束', labelNote: '（时）', pair: true, noDivider: true, showIf: { key: 'initiativeEnabled', value: true }, range: [0, 23], placeholder: '8', en: { label: 'Quiet end', labelNote: ' (hour)', placeholder: '8' } },
    initiativeText: { label: '附加念头', showIf: { key: 'initiativeEnabled', value: true }, placeholder: '心里冒出来的那句话', en: { label: 'Extra thought', placeholder: 'The thought that just popped into your head' } },
    allowFrom: { label: '私聊白名单', labelNote: '留空 = 只有管理员', oneLine: true, placeholder: '逗号、顿号或换行分隔', showIf: { key: 'allowAllUsers', value: false }, en: { label: 'DM allowlist', labelNote: 'Empty = admins only', placeholder: 'Separate with commas, enumeration commas, or newlines' } },
    allowAllUsers: { label: '允许所有私聊', en: { label: 'Allow all users' } },
    allowAllGroups: { label: '允许所有群聊', en: { label: 'Allow all groups' } },
    groupAllowFrom: { label: '群聊白名单', labelNote: '填群号；留空 = 只有管理员能触发', oneLine: true, placeholder: '逗号、顿号或换行分隔', showIf: { key: 'allowAllGroups', value: false }, en: { label: 'Group allowlist', labelNote: 'Group ids; empty = admins only', placeholder: 'Separate with commas, enumeration commas, or newlines' } },
    requireMention: { label: '群聊 @ 机器人', en: { label: 'Group @ gate' } },
    bystanderEnabled: { label: '群聊旁观', showIf: { key: 'requireMention', value: true }, hint: '未 @ 的消息进旁听缓冲，满足条件时插话', en: { label: 'Group lurking', hint: 'Un-@ed messages feed a per-group buffer; a matching trigger adds one remark' } },
    bystanderCapacity: { label: '旁听缓冲条数', showIf: { key: 'bystanderEnabled', value: true }, range: [5, 500], en: { label: 'Buffer size (entries)' } },
    bystanderCooldownMinutes: { label: '回顾间隔（分钟）', showIf: { key: 'bystanderEnabled', value: true }, range: [5, 1440], en: { label: 'Review cooldown (minutes)' } },
    bystanderDailyLimit: { label: '每日回顾上限', showIf: { key: 'bystanderEnabled', value: true }, range: [1, 200], en: { label: 'Daily review cap' } },
    bystanderTopics: { label: '话题词表', showIf: { key: 'bystanderEnabled', value: true }, placeholder: '一行一个词', split: 'line', en: { label: 'Topic keywords', placeholder: 'One keyword per line' } },
    wakeNamesAdmin: { label: '管理员唤醒词', oneLine: true, placeholder: '逗号、顿号或换行分隔', en: { label: 'Admin wake names', placeholder: 'Separate with commas, enumeration commas, or newlines' } },
    wakeNamesMember: { label: '成员唤醒词', labelNote: '（群成员和白名单用户）', oneLine: true, placeholder: '逗号、顿号或换行分隔', en: { label: 'Member wake names', labelNote: ' (group members and allowlisted users)', placeholder: 'Separate with commas, enumeration commas, or newlines' } },
    replyCountsAsMention: { label: '被引用唤醒', labelNote: '引用别人的消息也算叫我', en: { label: 'Quoted-message wakes', labelNote: 'Quoting someone else\'s message also wakes me' } },
    atAllCountsAsMention: { label: '@全体唤醒', labelNote: '@全体成员叫醒', en: { label: '@-all wakes', labelNote: '@-ing everyone also counts as a wake' } },
    reactionOnMention: { label: '@ 表情回执', hint: '群里被 @ 时贴表情回执；仅 NapCat/SnowLuma 支持，其他实现跳过', en: { label: '@ reaction receipt', hint: 'React to a message when @-ed in a group; only NapCat/SnowLuma support this, others skip' } },
    reactionEmoji: { label: '回执表情 ID', labelNote: '默认 178（微笑）', showIf: { key: 'reactionOnMention', value: true }, range: [0], en: { label: 'Receipt emoji id', labelNote: 'Default 178 (smile)' } },
    pokeEnabled: { label: '戳一戳叫醒', en: { label: 'Poke wakes' } },
    restrictedMemberPrefix: { label: '非管理员加受限前缀', hint: '非管理员消息带 [受限用户] 标记：只答题、不代操作文件/配置；聊天、图片照旧；关掉一视同仁', en: { label: 'Restricted prefix for non-admins', hint: 'Non-admin messages carry a [restricted user] marker: answer questions only, no file/config actions; chat and images as usual; off = treat everyone the same' } },
    memberTools: { label: '工具调用权限', hintByValue: { none: '非管理员的回合只放行：发消息、图片、贴图、语音、视频、文件、分条、戳一戳、群历史、搜聊天记录；合并转发可自查（qq_napcat_api 的 get_forward_msg），发送合并转发仅管理员；撤回可走 qq_recall，或 qq_napcat_api(delete_msg) 按 message_id 撤（均限机器人自己发的消息）。本地媒体只能发 mediaDir、自定义素材目录与会话工作区内的文件；戳一戳限当前群/当前私聊。', all: '非管理员的回合放开全部插件工具，含 qq_napcat_api 白名单里的动作；整群信任才开，提示词会跟着改口。' }, optionLabels: { none: '基础工具', all: '全部工具' }, en: { label: 'Tool permissions', hintByValue: { none: 'A non-admin turn may only send messages, images, stickers, voice, video, files, split segments, pokes, read group history, or search chat history; merged-forward content can be inspected via qq_napcat_api(get_forward_msg), while sending forwards stays admin-only; recalling can go through qq_recall, or qq_napcat_api(delete_msg) with a message_id (both limited to messages the bot itself sent). Local media is limited to files inside mediaDir, the custom material directory, and the chat workspace. Pokes are limited to the current group/private chat. ', all: 'A non-admin turn may call every plugin tool, including the actions in the qq_napcat_api allowlist. Only for fully trusted groups; the prompt follows. ' }, optionLabels: { none: 'Basic tools', all: 'All tools' } } },
    bubblesEnabled: { label: '分条气泡', hint: '开启后一条回复按自然段拆成多条气泡依次发', en: { label: 'Split into bubbles', hint: 'Split a reply into one message per paragraph' } },
    bubbleGapBaseMs: { label: '分段间隔基数', labelNote: '（毫秒/字）', pair: true, noDivider: true, showIf: { key: 'bubblesEnabled', value: true }, placeholder: '150 = 按字数×150ms 等', en: { label: 'Bubble gap base (ms/char)' } },
    bubbleGapJitter: { label: '随机幅度', labelNote: '（0–1）', pair: true, noDivider: true, showIf: { key: 'bubblesEnabled', value: true }, placeholder: '0.25 = ±25% 抖动', en: { label: 'Gap jitter (0-1)' } },
    bubbleGapMinMs: { label: '最短等待', labelNote: '（毫秒）', pair: true, noDivider: true, showIf: { key: 'bubblesEnabled', value: true }, placeholder: '400', en: { label: 'Min gap (ms)' } },
    bubbleGapMaxMs: { label: '最长等待', labelNote: '（毫秒）', pair: true, noDivider: true, showIf: { key: 'bubblesEnabled', value: true }, placeholder: '6000', en: { label: 'Max gap (ms)' } },
    'segments.enabled': { label: '分段发送', labelNote: '给模型一个主动调用支持分条发送的工具', standalone: true, en: { label: 'Split replies into segments', labelNote: 'Gives the model a tool to send segmented messages on its own' } },
    'segments.intervalMs': { label: '分段间隔', labelNote: '（毫秒，0–3000；0 = 跟分条气泡节奏）', standalone: true, showIf: { key: 'segments.enabled', value: true }, placeholder: '0 = 按下一段字数自动等', en: { label: 'Segment interval (ms)', labelNote: ' (ms, 0-3000; 0 = follow bubble pacing)' } },
    rateLimitPerMinute: { label: '每分钟消息频率上限', pair: true, range: [0], en: { label: 'Per-minute message rate cap' } },
    deferredTimeoutMs: { label: '等待模型回复超时（毫秒）', pair: true, range: [0], en: { label: 'Model reply wait timeout (ms)' } },
    inboxQueueEnabled: { label: '入站串行排队', labelNote: '同一会话一条一条来，慢消息不插队', en: { label: 'Inbound serial queue', labelNote: 'One message at a time per session; slow messages do not jump the line' } },
    inboundMergeEnabled: { label: '连发合并', labelNote: '紧挨着发的几条并成一条投递', en: { label: 'Merge rapid inbound messages', labelNote: 'Burst-sent messages are delivered as one' } },
    inboxQueueDelayMs: { label: '合并等待窗口（毫秒）', pair: true, placeholder: '最后一条后等多久；0 = 立即', showIf: { key: 'inboundMergeEnabled', value: true }, range: [0], en: { label: 'Merge wait window (ms)', placeholder: 'Wait after last message; 0 = immediate' } },
    inboxQueueMaxWaitMs: { label: '合并总封顶上限（毫秒）', pair: true, placeholder: '从首条起最多等多久；0 = 不封顶', showIf: { key: 'inboundMergeEnabled', value: true }, range: [0], en: { label: 'Max merge wait cap (ms)', placeholder: 'Max wait from first message; 0 = unlimited' } },
    outboundDefenseEnabled: { label: '出站清洗', labelNote: '切掉复读、信封尾巴、半截标记', en: { label: 'Outbound defense (strip leaks)', labelNote: 'Cuts repeats, envelope tails, and half-written markers' } },
    asideOnlySilentEnabled: { label: '只有旁白时不发', labelNote: '只剩括号旁白时静默', en: { label: 'Silence aside-only replies', labelNote: 'Stays silent when the reply is only parenthesised asides' } },
    hostTurnSilent: { label: '宿主轮静默', labelNote: '网页/定时/注入等非 QQ 轮次不再推 QQ（做宿主测试时避免重复）', en: { label: 'Silence host-triggered turns', labelNote: 'Web/scheduled/injected non-QQ turns stop pushing to QQ (avoids duplicates when testing)' } },
    ignoreSelf: { label: '忽略自己发的消息', labelNote: '机器人自己的回声不处理', en: { label: 'Ignore own messages', labelNote: 'The bot\'s own echo is left alone' } },
    interimMessages: { label: '中间消息', hint: '回合中发中间消息', en: { label: 'Interim messages', hint: 'Send interim messages during a turn' } },
    interimRecall: { label: '自动撤回中间消息', showIf: { key: 'interimMessages', value: true }, en: { label: 'Auto-recall interim messages' } },
    interimRecallMs: { label: '中间消息保留时长（毫秒）', showIf: { key: 'interimRecall', value: true }, range: [0], en: { label: 'Interim message retention (ms)' } },
    sendErrorNotice: { label: '发送错误通知', en: { label: 'Send error notices' } },
    unknownCommand: { label: '未知命令处理', optionLabels: { intercept: '拦截', passthrough: '透传' }, en: { label: 'Unknown command handling', optionLabels: { intercept: 'Intercept', passthrough: 'Pass through' } } },
    newMessagePolicy: { label: '任务运行中的新消息', optionLabels: { queue: '排队', steer: '插话' }, en: { label: 'New messages while a task runs', optionLabels: { queue: 'Queue', steer: 'Steer' } } },
    autoSteerPolicy: { label: '自动插话资格', noDivider: true, showIf: { key: 'newMessagePolicy', value: 'steer' }, optionLabels: { admin: '仅管理员', all: '所有成员' }, en: { label: 'Auto-steer eligibility', optionLabels: { admin: 'Admins only', all: 'All members' } } },
    sensitivePatterns: { label: '出站敏感词正则', split: 'line', placeholder: '正则，一行一个；留空用内置', en: { label: 'Outbound sensitive-word regex', placeholder: 'One regex per line; empty = built-in list' } },
    assetDirEnabled: { label: '自定义素材目录', labelNote: 'Bot 自己的素材文件夹', en: { label: 'Custom material directory', labelNote: 'The bot\'s own material folder' } },
    assetDir: { label: '素材目录', hideLabel: true, showIf: { key: 'assetDirEnabled', value: true }, placeholder: '~/.dsh/lingyu-bot/stickers；~/ 和 $DSH_HOME/ 会展开', en: { label: 'Material directory', placeholder: '~/.dsh/lingyu-bot/stickers; ~/ and $DSH_HOME/ are expanded' } },
    gifFramesEnabled: { label: 'GIF 动图分帧', labelNote: '收到 GIF 时另附最多 6 帧分帧拼图', en: { label: 'GIF frame splitting', labelNote: 'Attach a strip of up to 6 frames to received GIFs' } },
    sttEnabled: { label: '语音转写', labelNote: '语音消息先转成文字', en: { label: 'Speech-to-text', labelNote: 'Transcribe voice messages to text first' } },
    sttEngine: { label: '语音转写引擎', labelNote: 'DSH 原生不参与自动探测', showIf: { key: 'sttEnabled', value: true }, optionLabels: { auto: '自动', openai: 'openai', 'whisper-cpp': 'whisper', custom: '自定义', dsh: 'DSH 原生' }, en: { label: 'Speech-to-text engine', labelNote: 'DSH native is not auto-detected', optionLabels: { auto: 'Auto', openai: 'openai', 'whisper-cpp': 'whisper', custom: 'Custom', dsh: 'DSH native' } } },
    sttCommand: { label: '自定义转写程序', labelNote: '程序名或绝对路径（留空用 whisper）', showIf: { key: 'sttEngine', value: 'custom' }, noDivider: true, en: { label: 'Custom transcription program', labelNote: 'Program name or absolute path (empty = whisper)' } },
    sttArgs: { label: '转写参数模板', split: 'line', placeholder: '一行一个；{file} 和 {out} 会被替换', showIf: { key: 'sttEngine', value: 'custom' }, noDivider: true, en: { label: 'Transcription argument template', placeholder: 'One per line; {file} and {out} are substituted' } },
    sttModel: { label: '转写模型', labelNote: 'small/base/medium…', showIf: { key: 'sttEngine', value: 'openai' }, noDivider: true, en: { label: 'Transcription model', labelNote: 'small/base/medium…' } },
    sttModelCpp: { label: '转写模型', labelNote: '模型名或 .bin 路径', showIf: { key: 'sttEngine', value: 'whisper-cpp' }, noDivider: true, en: { label: 'Transcription model', labelNote: 'model name or .bin path' } },
    textImageEnabled: { label: '长文转图片卡片', en: { label: 'Long text as image card' } },
    textImageThreshold: { label: '转卡片的字数阈值', showIf: { key: 'textImageEnabled', value: true }, pair: true, noDivider: true, placeholder: '0–10000；0 = 不转卡片', range: [0, 10000], en: { label: 'Text-length threshold for cards', placeholder: '0-10000; 0 = never card' } },
    cardFooter: { label: '卡片页脚角标', pair: true, showIf: { key: 'textImageEnabled', value: true }, placeholder: '灵雨机器人', en: { label: 'Card footer badge', placeholder: 'Lingyu Bot' } },
    fontFiles: { label: '卡片字体文件', oneLine: true, showIf: { key: 'textImageEnabled', value: true }, noDivider: true, placeholder: '逗号、顿号或换行分隔；留空用系统字体', en: { label: 'Card font files', placeholder: 'Separate with commas, enumeration commas, or newlines; empty = system fonts' } },
    fontFamilies: { label: '卡片字体家族名', split: 'line', placeholder: '一行一个；留空用平台默认', showIf: { key: 'textImageEnabled', value: true }, noDivider: true, en: { label: 'Card font family names', placeholder: 'One family name per line; empty = platform default' } },
    outboundImageMaxBytes: { label: '出站图片大小上限（字节）', pair: true, dividerBefore: true, placeholder: '默认 8388608（8MB）；最高 104857600（100MB）', range: [1, 104857600], en: { label: 'Outbound image size cap (bytes)', placeholder: 'Default 8388608 (8MB); max 104857600 (100MB)' } },
    inboundImageMaxPx: { label: '入站图片长边上限（像素）', pair: true, placeholder: '推荐 1440 以上', range: [0], en: { label: 'Inbound image max long edge (px)', placeholder: 'Default 2048; 1440+ recommended' } },
    maxVoiceBytes: { label: '出站语音大小上限（字节）', pair: true, placeholder: '默认 15728640（15MB）；最高 52428800（50MB）', range: [1, 52428800], en: { label: 'Outbound voice size cap (bytes)', placeholder: 'Default 15728640 (15MB); max 52428800 (50MB)' } },
    inboundFileMaxBytes: { label: '入站文件大小上限（字节）', pair: true, placeholder: '默认 20971520（20MB）；0 = 不限', range: [0], en: { label: 'Inbound file size cap (bytes)', placeholder: 'Default 20971520 (20MB); 0 = unlimited' } },
    maxFileBytes: { label: '出站文件/视频大小上限（字节）', fullWidth: true, placeholder: '默认 20971520（20MB）；最高 4294967296（4G）', range: [1, 4294967296], en: { label: 'Outbound file/video size cap (bytes)', placeholder: 'Default 20971520 (20MB); max 4294967296 (4G)' } },
    androidAccessibilityEnabled: { label: '无障碍服务', labelNote: '系统状态：读取中…', en: { label: 'Accessibility service', labelNote: 'System status: checking…' } },
    androidAccessibilityService: { label: '无障碍服务组件', showIf: { key: 'androidAccessibilityEnabled', value: true }, placeholder: '包名/服务类（留空 = 自动探测）', hint: '手填只认本宿主服务，填别的会被忽略', en: { label: 'Accessibility service component', placeholder: 'package/class (empty = auto-detect)', hint: 'Manual entry accepts only this host\'s service; others are ignored' } },
    actionAuditEnabled: { label: '主动写审计', hint: '发送动作记一行审计', en: { label: 'Action audit', hint: 'Log one audit line per send action' } },
    traceEnabled: { label: '决策追踪（trace）', hint: '写决策日志，排查用', en: { label: 'Decision trace', hint: 'Write decision logs for troubleshooting' } },
    recordInbound: { label: '入站事件录制', hint: '录制收到的消息', en: { label: 'Record inbound events', hint: 'Record received messages' } },
    inboxRedact: { label: '录制脱敏', hint: '录制时给号码打码', showIf: { key: 'recordInbound', value: true }, en: { label: 'Redact recordings', hint: 'Mask ids when recording' } },
    injectEnabled: { label: '事件注入（仅调试）', hint: '离线注入消息，调试用', en: { label: 'Event injection (debug only)', hint: 'Inject messages offline for debugging' } },
    injectDryRun: { label: '注入 dry-run', hint: '注入不真发，仅测试', showIf: { key: 'injectEnabled', value: true }, en: { label: 'Injection dry-run', hint: 'Injection does not really send; testing only' } },
    logLevel: { label: '日志级别', labelNote: '（全量/常规/警告/错误）', optionLabels: { debug: 'debug', info: 'info', warn: 'warn', error: 'error' }, en: { label: 'Log level', labelNote: ' (full/normal/warnings/errors)', optionLabels: { debug: 'debug', info: 'info', warn: 'warn', error: 'error' } } },
};
export const SETTINGS_NOTICES = [
    { key: 'steerAccepted', label: '插话提示', enLabel: 'Steer notice', afterField: 'autoSteerPolicy', noDivider: true, def: '✅ 已作为补充指令提交，模型下一步读取。' },
    { key: 'queue', label: '排队提示', enLabel: 'Queue notice', afterField: 'newMessagePolicy', def: '⏳ 当前任务运行中，新消息已排队，结束后依次处理。' },
    { key: 'newSession', label: '新会话提示', enLabel: 'New-session notice', group: 'session', afterField: 'chatTailsMaxMessages', def: '✅ 已开启新会话，下一条消息进入新会话；旧对话保留。' },
    { key: 'answerAccepted', label: '回答提示', enLabel: 'Answer notice', group: 'general', labelNote: '答完提问后回一句确认；只在提问卡转发开着时出现', afterField: 'askCardRelayEnabled', showIf: { key: 'askCardRelayEnabled', value: true }, def: '✔ 已提交回答' },
    { key: 'approvalAccepted', label: '审批提示', enLabel: 'Approval notice', group: 'general', labelNote: '回复审批卡后回一句确认；只在审批转发开着时出现', afterField: 'approvalRelayEnabled', showIf: { key: 'approvalRelayEnabled', value: true }, def: '✅ 已放行，这次执行照常进行。' },
    { key: 'rateLimited', label: '限流提示', enLabel: 'Rate-limit notice', beforeField: 'rateLimitPerMinute', def: '⏳ 消息太频繁，请稍后再试。' },
    { key: 'deferredTimeout', label: '超时补发提示', enLabel: 'Timeout notice', beforeField: 'deferredTimeoutMs', def: '⏳ 等待模型回复超时（约 X 秒），任务仍在后台运行；完成后自动补发，发 /stop 可停止。' },
];
function schemaNodeOf(key) {
    const dict = Config.dict;
    if (dict === undefined)
        return undefined;
    if (key.startsWith('segments.'))
        return dict['segments']?.dict?.[key.slice('segments.'.length)];
    return dict[key];
}
/** 可经 remote 读写的键 = Config schema 的全部键（新增键不会漏；设置页只渲染分组里列出的字段）。 */
export function isValidRegex(pattern) {
    if (typeof pattern !== 'string')
        return false;
    try {
        new RegExp(pattern, 'i');
        return true;
    }
    catch {
        return false;
    }
}
export function settingsKeys() {
    return Object.keys(Config.dict ?? {});
}
/** 有效默认值：直接让 schema 填一遍，避免与 Config 定义漂移。 */
export function settingsDefaults() {
    return Config({});
}
export function settingsKindOf(key) {
    const type = schemaNodeOf(key)?.type;
    if (type === 'union')
        return 'enum';
    if (type === 'number' || type === 'boolean' || type === 'string' || type === 'array' || type === 'object') {
        return type === 'array' ? 'stringArray' : type;
    }
    return undefined;
}
export function settingsEnumOf(key) {
    const node = schemaNodeOf(key);
    if (node?.type !== 'union')
        return undefined;
    return (node.list ?? []).map(item => String(item.value ?? ''));
}
/** 嵌套对象（notices / segments）的键；来自 schema 的 dict。 */
export function settingsSubKeys(key) {
    const node = schemaNodeOf(key);
    return node?.dict !== undefined ? Object.keys(node.dict) : [];
}
/** 数值字段的校验范围：元数据显式范围优先，其次 schema min/max，再无则下限 0。 */
export function settingsNumberRange(key) {
    const ui = SETTINGS_FIELDS[key];
    if (ui?.range !== undefined)
        return ui.range;
    const meta = schemaNodeOf(key)?.meta;
    if (meta?.min !== undefined || meta?.max !== undefined)
        return [meta.min ?? 0, meta.max];
    return [0];
}
export function settingsSecretKeys() {
    const dict = Config.dict ?? {};
    return Object.keys(dict).filter(key => dict[key]?.meta?.role === 'secret').sort();
}
