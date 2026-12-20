import type { Context as CordisContext } from '@deepseek-ai/cordis';
import type { Config as ConfigShape } from './config.js';
import type { SessionTitlePort } from './bridge.js';
export declare const name = "dsh-lingyu-bot";
export declare const inject: string[];
export declare const Config: Z<ConfigShape>;
export type Config = ConfigShape;
export declare function resolveSessionTitle(ctx: unknown): SessionTitlePort | undefined;
export declare function apply(ctx: CordisContext, _hostConfig?: Config): void;
