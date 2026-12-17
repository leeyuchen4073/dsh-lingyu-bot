<div align="center">

<h1 align="center">
  <img src="https://raw.githubusercontent.com/leeyuchen4073/dsh-lingyu-bot/main/assets/icon-plugin.svg" width="56" height="56" align="absmiddle" style="vertical-align:middle;margin-right:10px" alt="dsh-lingyu-bot">dsh-lingyu-bot
</h1>

把 QQ 私聊和群聊接进 DSH：一个 chat 一个独立会话，设置页里改，大多数保存即生效。  
基于上游 [dsh-onebot](https://github.com/mario841859784/dsh-onebot) 重构。

**DeepSeek Harness 的 QQ 机器人插件**  
OneBot 11 · NapCat / SnowLuma · Android / PC

[![License](https://img.shields.io/badge/license-BSD--3--Clause-blue.svg)](LICENSE)
![OneBot](https://img.shields.io/badge/OneBot-11-6f42c1)
![Platform](https://img.shields.io/badge/platform-Android%20%7C%20PC-success)

</div>

## 安装

GitHub main（默认跟最新版；想固定版本，加提交号 `#<commit>`）：

```sh
dsh plugin --profile <profile> add github:leeyuchen4073/dsh-lingyu-bot
```

npm（当前 0.2.0；想固定版本可加 `@0.2.0`）：

```sh
dsh plugin --profile <profile> add dsh-lingyu-bot
```

本地目录：

```sh
dsh plugin --profile <profile> add ./dsh-lingyu-bot
```

GitHub Release 压缩包：

```sh
dsh plugin --profile <profile> add ./dsh-lingyu-bot-0.2.0.tgz
```

下载地址：https://github.com/leeyuchen4073/dsh-lingyu-bot/releases/download/v0.2.0/dsh-lingyu-bot-0.2.0.tgz

装完在设置页填连接地址、botQQ、管理员 QQ 等；收录进插件市场后，也能从市场里搜到并一键装。

### 手机端

手机（Android 上的 DSH）要先有 Debian/Linux 环境，在里面装 LinuxQQ 和 NapCat 或 SnowLuma（OneBot 11），再把插件连到它的正向/反向 WS 地址。这些工具自己找教程，或者直接在 DSH 里跟它说一声让它帮你弄。挂好之后手机可以 24 小时在线。

## 支持

| 能力 | 说明 |
| --- | --- |
| <strong style="white-space:nowrap">Bot 互相私聊</strong> | 另一个 bot 可以用注入身份发私聊或群里 @ 对方，两个 bot 能自己聊，不经过真群。 |
| <strong style="white-space:nowrap">手机 + PC 双端</strong> | 手机上的 DSH 和电脑上的 DSH 都能跑，手机挂后台可以 24 小时在线。 |
| <strong style="white-space:nowrap">聊天</strong> | 私聊、群聊；白名单、@ 触发、旁观插话、唤醒词、戳一戳叫醒 |
| <strong style="white-space:nowrap">会话互通注入</strong> | 往 `data/qq-inject.jsonl` 写一行本地事件，插件监听到新行就送进对应 chat 的入站管线；dry-run 模式下出站全被拦下，不惊动真 QQ。仅调试用，默认关闭（关闭时不占监听）。 |
| <strong style="white-space:nowrap">会话</strong> | 每个 chat 独立会话、工作区，可挂提示词文件和记忆文件 |
| <strong style="white-space:nowrap">消息</strong> | 收发文字、图片、语音、视频、文件；连发合并、分段发送、引用回复 |
| <strong style="white-space:nowrap">QQ 工具</strong> | 发消息 / 图片 / 语音 / 视频 / 文件、合并转发、分段、戳一戳、撤回、群历史、搜聊天记录、贴图（素材目录找图）、会话互注、NapCat 扩展、静音 |
| <strong style="white-space:nowrap">卡片与转写</strong> | 提问卡、审批卡只在管理员私聊里推卡并结算；语音转文字；文字转图片 |
| <strong style="white-space:nowrap">主动与静音</strong> | 主动开口（主动唤醒）、不想说话（静音） |

## 斜杠命令

管理员可用 `/help` 看完整列表。常用的：

| 命令 | 作用 |
| --- | --- |
| `/new` | 开新会话 |
| `/stop` / `/steer` | 停止生成 / 插话 |
| `/silent [分钟]` | 手动静音 |
| `/initiative [条数]` | 看主动开口记录 |

主动开口的开关、间隔在设置页「通用」；「不想说话」用 `qq_silent` 工具或 `/silent` 命令临时静音。

## 设置页（7 个板块）

改完要重启插件或新建会话才生效的项，改动后（和已保存值不同时）会显示「重启生效」/「新会话生效」徽标；保存或改回去就消失，其余大多数保存即生效。

| 板块 | 功能 |
| --- | --- |
| <strong style="white-space:nowrap">连接</strong> | OneBot 连接方式（正向 WS / 反向 WS）、地址和 AccessToken；NapCat 扩展 API 的放行动作、本机文件目录、内网地址放行。 |
| <strong style="white-space:nowrap">通用</strong> | 主动开口全套；机器人 QQ、管理员；私聊记忆和提示词 / 记忆文件；提问卡、审批卡转发；首条按 User 注入、会话标题同步。 |
| <strong style="white-space:nowrap">会话</strong> | 启动恢复会话、强制会话 ID、新会话问候 / 聊天续接、智能体预设、工作区路径、空闲淘汰、消息格式。 |
| <strong style="white-space:nowrap">权限</strong> | 私聊 / 群聊白名单；@ 触发、唤醒词、旁听插话、被引用 / @全体唤醒、戳一戳、@ 表情回执；非管理员受限前缀；工具调用权限。 |
| <strong style="white-space:nowrap">行为</strong> | 分条气泡与分段间隔、连发合并、消息频率上限、超时与入站排队、出站清洗和敏感词、中间消息与撤回、宿主轮静默、未知命令处理等。 |
| <strong style="white-space:nowrap">媒体</strong> | 自定义素材目录、GIF 分帧、语音转写引擎 / 模型、长文转图片卡片与字体、各类媒体大小上限。 |
| <strong style="white-space:nowrap">诊断</strong> | 无障碍服务、动作审计、决策 trace、入站事件录制与脱敏、事件注入（仅调试，含 dry-run）、日志级别。 |

## 聊天记录搜索

插件在每个会话自己的目录里留一份本地聊天记录：`~/.dsh/lingyu-bot/history/private-<QQ号>.jsonl`、`group-<群号>.jsonl`（超过 4MB 轮转；只保留最近 7 天，过期记录在启动和写入时自动清理）。只记 QQ 消息本身（文件名已带会话账号，行内不再重复 chatId，私聊也不再重复对方 QQ），图片/语音/文件只存标签，不记提示词和工具调用；入站消息放行后即记（含群里没 @ 的、静音时收到的和戳一戳），出站消息发送成功后记，斜杠命令和注入消息不记。

用 `qq_history_search`（`keyword`、`sender`、`from`、`to`、`chat_id`、`limit`、`offset`）按关键词、发送者和时间范围搜当前会话；不给条件时列出最近的消息。关键词空格分隔多个词要全部命中，不区分大小写，也会匹配昵称和 QQ；`sender` 按 QQ 精确或昵称包含筛；`from`/`to` 按本机时区、含起止点（只写日期表示当天起/当天结束），可省略关键词；管理员可传 `chat_id` 跨会话，成员只能搜当前会话；返回从新到旧，带 `more` 可翻页。私聊显示 `[时间] 正文`，群聊显示 `[时间] 昵称(QQ)：正文`，我发的显示机器人 QQ 昵称（取不到时回落 `我`）。

## 主动开口

隔一阵自己醒一次，不用谁先说话。到点后从候选（跟随的管理员私聊 + 手动目标）里挑一个没在忙、没刚聊过、也不在安静时段的 chat，往会话里塞一句 `<念头>` 叫醒它。塞的话默认是「这是插件的自动唤醒，没有具体的事；你想说什么、做什么，自己定。」；设置里也可以自己填。醒一次后进入随机冷却。
