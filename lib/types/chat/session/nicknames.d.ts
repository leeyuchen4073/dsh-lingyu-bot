export declare const NICKNAMES_FILE = "chat-nicknames.json";
export declare class NicknameStore {
    private readonly file;
    private readonly chats;
    private loaded;
    private dirty;
    private timer;
    constructor(file: string);
    get(chatId: string, userId: string): string;
    remember(chatId: string, userId: string, nickname: string): void;
    flush(): void;
    stop(): void;
    private load;
    private touch;
    private clearTimer;
}
