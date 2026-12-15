/**
 * 20 个管理员斜杠命令（含 healthcheck→doctor 别名）：入站只产出 InboundCommand，这里执行并返回是否消费。
 * 会话/回合/出站走 chat 公开接口；宿主能力（模型目录、预设、工作区、/plan、/permission、体检、版本）走注入的 HostPorts（不 import host）。
 * /new 忙时拒；/retry 用 TurnBlock.retry；/stop 用 TurnBlock.stop；/session 按 SessionSwitchOutcome.reason 区分并清理 stale 条目。
 */
import type { Agent, ModelSelection } from '@deepseek-ai/dsh-agent';
import type { SessionId } from '@deepseek-ai/dsh-session';
import type { ChatId, ChatRegistry, ChatTails, CommandCatalogLike, InboundCommand, OutboundBlock, SessionLog, TurnBlock } from '../chat/index.js';
import type { ActionMedia, ActionsConfig, OneBotApi } from './ports.js';
export interface WorkspaceView {
    id: string;
    path: string;
    sessionIds: readonly string[];
}
export interface SessionPreviewEvent {
    type?: string;
    data?: unknown;
}
export interface SessionPreviewHandle {
    readonly header: {
        createdAt?: number;
        agentPreset?: string;
    };
    read(offset?: number, limit?: number): Promise<{
        events: readonly SessionPreviewEvent[];
    }>;
    close(): Promise<void>;
}
export interface PluginInfo {
    name?: string;
    version?: string;
    commit?: string;
}
export interface HostPorts {
    llmCatalog?: {
        listProviders(): Array<{
            id: string;
        }>;
        listModels(provider: string): Promise<Array<{
            id: string;
        }>>;
    };
    defaultModel?: {
        currentSelection(): ModelSelection | undefined;
        saveSelection(next: ModelSelection): Promise<void>;
    };
    agentPresets?: {
        readonly defaultId: string;
        resolve(id?: string): Promise<{
            id: string;
        }>;
    };
    workspaceRegistry?: {
        resolveByPath(path: string): Promise<WorkspaceView | undefined>;
        list?(): WorkspaceView[];
    };
    commands?: {
        execute(agent: Agent, line: string, attachments: readonly unknown[], signal: AbortSignal): Promise<unknown>;
    };
    health?: {
        report(): Promise<string> | string;
        exportDiagnostics(triggerRef?: string): Promise<string> | string;
    };
    sessionPersistence?: {
        open(id: SessionId, access: 'read'): Promise<SessionPreviewHandle>;
    };
    pluginInfo?: () => PluginInfo;
    dshHome?: string;
}
export interface CommandContext {
    config: ActionsConfig;
    registry: ChatRegistry;
    turn: TurnBlock;
    outbound: OutboundBlock;
    connection: OneBotApi;
    media: Pick<ActionMedia, 'dir' | 'resolve'>;
    tails?: ChatTails;
    host: HostPorts;
    log: SessionLog;
    refForError?: (chatId: ChatId, detail: string) => string | undefined;
    now(): number;
    send(chatId: ChatId, text: string): Promise<void>;
}
export type CommandDeps = Omit<CommandContext, 'send'>;
export interface CommandSender {
    userId: string;
    nickname: string;
}
export interface CommandDefinition {
    name: string;
    aliases?: readonly string[];
    adminOnly: boolean;
    help: string;
    group?: string;
    handler(ctx: CommandContext, chatId: ChatId, arg: string, sender: CommandSender): Promise<void>;
}
declare const COMMANDS: CommandDefinition[];
export { COMMANDS };
export declare const COMMAND_NAMES: readonly string[];
export declare function helpText(): string;
export interface CommandRouter {
    catalog: CommandCatalogLike;
    onCommand(command: InboundCommand): Promise<boolean>;
}
export declare function createCommandRouter(deps: CommandDeps): CommandRouter;
export declare const SILENT_DEFAULT_MINUTES = 30;
export declare const SILENT_MAX_MINUTES: number;
export declare const SESSION_PREVIEW_MAX_CHARS = 40;
export declare function isRealUserMessageSource(source: {
    kind?: string;
} | undefined): boolean;
export declare function truncatePreview(text: string, maxLength: number): string;
export declare function sessionPreviewFromEvents(events: readonly SessionPreviewEvent[], maxLength?: number): string;
export declare function shortSessionId(id: string): string;
