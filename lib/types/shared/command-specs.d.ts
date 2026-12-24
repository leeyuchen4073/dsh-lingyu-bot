/** 斜杠命令的单一来源：命令名、别名、分组、帮助文案。命令处理器在 actions/commands.ts。 */
export declare const COMMAND_SPECS: readonly [{
    readonly name: "help";
    readonly group: "常用";
    readonly help: "本帮助";
}, {
    readonly name: "status";
    readonly group: "常用";
    readonly help: "会话全景";
}, {
    readonly name: "stop";
    readonly group: "常用";
    readonly help: "停止当前生成";
}, {
    readonly name: "steer";
    readonly group: "常用";
    readonly help: "向运行中的任务补充指令（后面直接写内容，原样发送）";
}, {
    readonly name: "session";
    readonly group: "常用";
    readonly help: "[序号] 查看/切回历史会话";
}, {
    readonly name: "new";
    readonly group: "常用";
    readonly help: "开启新会话（清空上下文）";
}, {
    readonly name: "goal";
    readonly group: "DSH";
    readonly help: "[目标|clear] 宿主目标（长任务）";
}, {
    readonly name: "plan";
    readonly group: "DSH";
    readonly help: "[off|内容] 宿主计划模式";
}, {
    readonly name: "compact";
    readonly group: "DSH";
    readonly help: "压缩当前会话历史（无参数）";
}, {
    readonly name: "permission";
    readonly group: "DSH";
    readonly help: "[w|f|预设名|序号] 切换权限预设（w=工作区可写+需审批，f=全盘+免审批）";
}, {
    readonly name: "model";
    readonly group: "DSH";
    readonly help: "[--default] <provider> <model> 切换模型（--default 改部署默认；无参两级序号列表）";
}, {
    readonly name: "workspace";
    readonly group: "会话";
    readonly help: "[路径|序号|list] 查看或切换工作区";
}, {
    readonly name: "preset";
    readonly group: "会话";
    readonly help: "[id|序号] 查看/切换 agent 预设";
}, {
    readonly name: "retry";
    readonly group: "操作";
    readonly help: "重跑上一条";
}, {
    readonly name: "ocr";
    readonly group: "操作";
    readonly help: "识别最近一张图片";
}, {
    readonly name: "silent";
    readonly group: "操作";
    readonly help: "[分钟] 临时免打扰（默认 30 分钟，期间普通消息攒成留言、到期按原时间补投；再次 /silent 提前解除）";
}, {
    readonly name: "doctor";
    readonly aliases: readonly ["healthcheck"];
    readonly group: "查询";
    readonly help: "[export [参考号]|test] 运行体检（export [参考号] 导出脱敏诊断包；test 一键自测收发链路）";
}, {
    readonly name: "id";
    readonly group: "查询";
    readonly help: "会话标识（session/chat）";
}, {
    readonly name: "ver";
    readonly group: "查询";
    readonly help: "插件版本";
}, {
    readonly name: "initiative";
    readonly group: "查询";
    readonly help: "[条数] 主动开口记录（默认 10 条）";
}, {
    readonly name: "mode";
    readonly group: "输出";
    readonly help: "[interim|instant] 出站模式（合并卡片/逐条即时）";
}];
export type CommandSpecName = (typeof COMMAND_SPECS)[number]['name'];
