/** 主动开口回复里的自定唤醒指令。 */
export interface InitiativeCommand {
    kind: 'next' | 'pause';
    delayMs: number;
}
export declare function takeInitiativeCommands(text: string): {
    text: string;
    command?: InitiativeCommand;
};
