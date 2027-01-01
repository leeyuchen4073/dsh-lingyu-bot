import type { TiebaState } from '../types.js';
export declare function hasTiebaCredential(stateDir: string): boolean;
export declare function getTiebaState(stateDir: string): Promise<TiebaState>;
export declare function importTiebaCookie(stateDir: string, raw: string): Promise<TiebaState>;
export declare function logoutTieba(stateDir: string): TiebaState;
