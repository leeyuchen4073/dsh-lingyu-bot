<div align="center">

<h1 align="center">
  <img src="https://raw.githubusercontent.com/leeyuchen4073/dsh-lingyu-bot/main/assets/icon-plugin.svg" width="56" height="56" align="absmiddle" style="vertical-align:middle;margin-right:10px" alt="dsh-lingyu-bot">dsh-lingyu-bot
</h1>

把 QQ 私聊和群聊接进 DSH：支持安卓和PC，每个 chat 一个独立会话，手机挂着 24 小时在线，设置页保存即生效。  
GitHub 仓库：[灵雨机器人](https://github.com/leeyuchen4073/dsh-lingyu-bot)，基于上游 [dsh-onebot](https://github.com/mario841859784/dsh-onebot) 重构。

**DeepSeek Harness 的 QQ 机器人插件**  
OneBot 11 · NapCat / SnowLuma · Android / PC

[![License](https://img.shields.io/badge/license-BSD--3--Clause-blue.svg)](LICENSE)
![OneBot](https://img.shields.io/badge/OneBot-11-6f42c1)
![Platform](https://img.shields.io/badge/platform-Android%20%7C%20PC-success)

</div>

## 先看这里：前置条件

这个插件只负责把 DSH 和 QQ 连起来，**不会替你登录 QQ**。装它之前，先准备好一个 OneBot 11 实现：

这些工具怎么装，自己找教程，或者直接在 DSH 里跟它说一声让它帮你弄；插件装好后在设置页填连接地址、AccessToken、botQQ、管理员 QQ。

### 手机端

手机（Android 上的 DSH）要先有 Debian/Linux 环境，在里面装 LinuxQQ 和 NapCat 或 SnowLuma（OneBot 11），再把插件连到它的正向/反向 WS 地址。这些工具自己找教程，或者直接在 DSH 里跟它说一声让它帮你弄。挂好之后手机可以 24 小时在线。

### PC端

装好 QQ（LinuxQQ 等）和 [NapCat](https://napcat.napneko.icu/)（或 SnowLuma），登录 QQ 账号，开好正向/反向 WS。

## 安装

需要 DSH 0.2.0-rc.1 或更新版本（旧版 DSH 不提供所需的设置页 UI 组件，不支持）。

npm（当前 0.4.4；想固定版本可加 `@版本号`）：

```sh
dsh plugin --profile <profile> add dsh-lingyu-bot
```

GitHub main（默认跟最新版；想固定版本加提交号 `#<commit>`）：

```sh
dsh plugin --profile <profile> add github:leeyuchen4073/dsh-lingyu-bot
```

## NapCat 连接

正向是插件主动连 NapCat，反向是 NapCat 主动连插件；两边选一种，配置成对即可。改完保存后会按新配置重连。

| 连接模式 | 协议端（NapCat）怎么配 | 插件设置页「连接」怎么填 |
| --- | --- | --- |
| 正向 | 网络配置里新建「WebSocket 服务器」，端口如 `3001`；同机监听 `127.0.0.1`，跨机监听 `0.0.0.0` | 连接模式选「正向」；正向 WS 服务器地址填 `ws://127.0.0.1:3001`（跨机改成 NapCat 所在机器的 IP） |
| 反向 | 网络配置里新建「WebSocket 客户端」，URL 填 `ws://127.0.0.1:8643`（跨机填插件所在机器的 IP） | 连接模式选「反向」；反向 WS 监听地址填 `ws://127.0.0.1:8643`（跨机可监听 `ws://0.0.0.0:8643`） |

- 两边 AccessToken 保持一致；插件填在「连接」组的 AccessToken，NapCat 填在网络配置的 Token。
- 同一台手机/电脑用 `127.0.0.1`；跨机器时，正向填 NapCat 机器的局域网 IP，反向让协议端连插件机器的局域网 IP。
- 需要 QQ 登录二维码和在线状态查询时，再填「WebUI 地址」（默认 `http://127.0.0.1:6099`）和「WebUI Token」；这部分仅 NapCat 支持，SnowLuma 不需要。

## 功能支持

- **在 QQ 里直接聊，也直接干活**：私聊、群聊都接，会发文字、图片、语音、视频、文件，能引用回复、分条气泡、合并转发、贴图、贴表情、戳一戳、撤回，也能翻群历史、搜聊天记录。
- **每个会话独立**：一个 QQ chat 对应一个 DSH 会话，各有自己的工作区、会话上下文和提示词/记忆（支持文件路径或目录自动扫描挂载），互不混淆。
- **住在手机里**：Android 和 PC 都能跑，手机挂后台可以 24 小时在线，消息直接进你正在用的 DSH。
- **会开口，也懂安静**：可以主动找你搭话；发 `/silent` 或临时静音，消息攒着到期补投，不打扰。
- **审批和提问送到 QQ**：提问卡、审批卡只在管理员私聊里推卡并结算，直接在 QQ 里回，不用守着电脑。
- **会话互通**：bot 之间能互相注入消息（`qq_inject` / `data/qq-inject.jsonl`），两个 DSH 会话也能经由 QQ 互聊，不经过真群；注入 dry-run 时只拦注入回合触发的出站写操作，不惊动真 QQ。
- **聊天策略**：私聊 / 群聊白名单、@ 触发、旁观插话、唤醒词、被引用 / @全体唤醒、戳一戳叫醒，可按会话分别设。
- **听得懂也看得清**：语音转文字、长文转图片卡片、GIF 分帧，声音和图片都能接住。
- **QQ 工具齐全**：发消息 / 图片 / 语音 / 视频 / 文件、合并转发、分段、戳一戳、撤回、贴表情、贴图（素材目录找图）、群历史、搜聊天记录、会话互注、NapCat 扩展、静音；另有斜杠命令可用。
- **设置都在设置页**：连接、权限、行为、媒体等常用开关点点就改，大多数保存即生效。

## 斜杠命令

仅管理员可用，发 `/help` 也能看完整列表：

| 命令 | 作用 |
| --- | --- |
| `/help` | 查看完整命令帮助 |
| `/new` | 开启新会话（清空上下文） |
| `/stop` | 停止当前生成 |
| `/steer <补充内容>` | 向运行中的任务补充指令 |
| `/retry` | 重跑上一条 |
| `/silent [分钟]` | 临时免打扰（默认 30 分钟，期间普通消息攒成留言、到期按原时间补投；再次 `/silent` 提前解除） |
| `/initiative [条数]` | 看主动开口记录（默认 10 条） |
| `/model [--default] <provider> <model>` | 切换模型（`--default` 改部署默认；无参看两级序号列表） |
| `/workspace [路径\|序号\|list]` | 查看或切换工作区 |
| `/preset [id\|序号]` | 查看或切换 agent 预设 |
| `/session [序号]` | 查看 / 切回历史会话 |
| `/permission [w\|f\|预设名\|序号]` | 切换权限预设（`w`=工作区可写+需审批，`f`=全盘+免审批） |
| `/mode [interim\|instant]` | 出站模式（合并卡片 / 逐条即时） |
| `/plan [off\|内容]` | 宿主计划模式 |
| `/goal [目标\|clear]` | 目标记录 |
| `/compact` | 压缩当前会话历史 |
| `/status` | 会话全景 |
| `/id` | 会话标识（session / chat） |
| `/ver` | 插件版本 |
| `/ocr` | 识别最近一张图片 |
| `/doctor [export [参考号]\|test]` | 体检（`export` 导出脱敏诊断包；`test` 一键自测收发链路；别名 `/healthcheck`） |

只有命令表里的名字/别名才算命令；打错一个字母或未知斜杠默认当普通消息交给模型。
