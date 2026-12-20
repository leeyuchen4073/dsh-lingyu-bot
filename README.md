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

## 先看这里：前置条件

这个插件只负责把 DSH 和 QQ 连起来，**不会替你登录 QQ**。装它之前，先准备好一个 OneBot 11 实现：

- **PC**：装好 QQ（LinuxQQ 等）和 [NapCat](https://napcat.napneko.icu/)（或 SnowLuma），登录 QQ 账号，开好正向/反向 WS。
- **Android**：要先有 Debian/Linux 环境，在里面装 LinuxQQ + NapCat（或 SnowLuma）当 OneBot 11 端，再把插件连到它的正向/反向 WS 地址。
- 这些工具怎么装，自己找教程，或者直接在 DSH 里跟它说一声让它帮你弄；插件装好后在设置页填连接地址、AccessToken、botQQ、管理员 QQ。

## 安装

GitHub main（默认跟最新版；想固定版本，加提交号 `#<commit>`）：

```sh
dsh plugin --profile <profile> add github:leeyuchen4073/dsh-lingyu-bot
```

npm（当前 0.2.3；想固定版本可加 `@0.2.3`）：

```sh
dsh plugin --profile <profile> add dsh-lingyu-bot
```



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
| <strong style="white-space:nowrap">会话</strong> | 每个 chat 独立会话、工作区，可按文件路径或目录自动扫描挂提示词与记忆 |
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

改完要新建会话才生效的项，改动后（和已保存值不同时）会显示「新会话生效」徽标；保存或改回去就消失，其余大多数保存即生效。

| 板块 | 功能 |
| --- | --- |
| <strong style="white-space:nowrap">连接</strong> | OneBot 连接方式（正向 WS / 反向 WS）、地址和 AccessToken；NapCat 扩展 API 的放行动作、本机文件目录、内网地址放行。 |
| <strong style="white-space:nowrap">通用</strong> | 主动开口全套；机器人 QQ、管理员；私聊 / 群聊提示词与记忆；提问卡、审批卡转发。 |
| <strong style="white-space:nowrap">会话</strong> | 首条按 User 注入、QQ 会话标题同步、新会话问候 / 聊天续接、智能体预设、工作区路径、空闲淘汰、消息格式。 |
| <strong style="white-space:nowrap">权限</strong> | 私聊 / 群聊白名单；@ 触发、唤醒词、旁听插话、被引用 / @全体唤醒、戳一戳、@ 表情回执；非管理员受限前缀；工具调用权限。 |
| <strong style="white-space:nowrap">行为</strong> | 分条气泡与分段间隔、连发合并、消息频率上限、超时与入站排队、出站清洗和敏感词、中间消息与撤回、宿主轮静默、未知命令处理等。 |
| <strong style="white-space:nowrap">媒体</strong> | 自定义素材目录、GIF 分帧、语音转写引擎 / 模型、长文转图片卡片与字体、各类媒体大小上限。 |
| <strong style="white-space:nowrap">诊断</strong> | 无障碍服务、动作审计、决策 trace、入站事件录制与脱敏、事件注入（仅调试，含 dry-run）、日志级别。 |

### 提示词与记忆

在「通用」页：

- **私聊提示词与记忆**：只注入私聊会话的 system prompt（「# 关于你」段）；
- **群聊提示词与记忆**：只注入群聊会话，私聊和群聊互不混用。

每个字段右侧的胶囊可以切换两种填写方式，两边各自记住自己的值，切回来不会清空：

- **文件路径**（默认）：填一个或多个文件路径，用逗号、顿号或换行分隔；默认私聊是 `~/.dsh/lingyu-bot/prompts/dm.md`，群聊是 `~/.dsh/lingyu-bot/prompts/group.md`。支持 `~/` 展开，PC 上的 `C:/...`、`C:\...` 也能识别；这里只认文件，填目录会被跳过并记一条 warn。文件按填写顺序拼接。
- **自动扫描**：填一个或多个目录路径；只读取每个目录**第一层**的 `.md`、`.markdown`、`.txt` 文档，不递归，跳过隐藏文件、软链接、子目录和其他扩展名；目录内按文件名排序。自动扫描没有默认目录，需要自己指定，建议私聊和群聊各用单独目录，避免把两边的提示词混在一起。

补充：

- 首次启动会自动创建默认的 `~/.dsh/lingyu-bot/prompts/dm.md` 和 `group.md` 空文件（已存在不覆盖），可以直接打开编辑；自定义路径不会自动创建。
- 单个文件超过 512KB 会跳过并记 warn，正常文件不截断；多个文件之间用 `---` 分隔。
- 保存即生效；修改文件内容后下一条消息会重新读取。
