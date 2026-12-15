/**
 * 设置页前端（client NS `bot`）：侧边栏常驻本插件入口（main + sidebar.panellist 同 id 成对注册），点开即本设置页；
 * 不注册插件页设置面板，也没有入口开关（入口常驻）。键表、分组、标签、控件、显示条件全部来自 remote 快照的
 * meta（config 单源），这里只做通用渲染与保存/冲突/重启/在途回合警告。
 */
declare const window: any;
declare const document: any;
