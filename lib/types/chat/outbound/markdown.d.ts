export type ReplySegment = {
    kind: 'card' | 'text';
    content: string;
};
/** 没有块级 md 结构就整条返回 text；有就返回前面的普通段、中间 md 卡段、后面的普通段。 */
export declare function splitMarkdownSegments(text: string): ReplySegment[];
