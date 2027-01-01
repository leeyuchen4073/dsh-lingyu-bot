import type { TiebaCredential } from '../types.js';
export declare function tiebaCredentialFile(stateDir: string): string;
export declare function parseTiebaCookie(raw: string): TiebaCredential;
export declare function saveTiebaCredential(stateDir: string, credential: TiebaCredential): string;
export declare function readTiebaCredential(stateDir: string): TiebaCredential | undefined;
