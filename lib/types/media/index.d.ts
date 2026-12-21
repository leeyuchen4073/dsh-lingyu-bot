/** media 公共出口。 */
export type { FileToBase64Options, HashResolver, MediaKind, MediaLog, MediaRef, MediaStoreOptions, ResolvedMedia } from './transfer.js';
export { MEDIA_SUBDIRS, MediaStore, extForInboundName, extForKind, extForUrl, fileToBase64, isUrl, matchImageExt, mediaSubdirForExt, resolveContainedPath, sniffImageExt, } from './transfer.js';
export { MAX_DECODE_EDGE, shrinkImage, webpToPngBase64 } from './image-shrink.js';
export { MAX_DIMENSION, MAX_FILE_BYTES, MAX_FRAMES, gifFramesNote, gifSheet } from './gif-sheet.js';
export type { GifFramesNoteOptions, GifSheetResult } from './gif-sheet.js';
export { VOICE_SAMPLE_RATE, decodeToWav, findCommand, isSilkData, pcm16ToWav, runProcess, writeSilkWav } from './audio.js';
export type { DecodeAudioOptions } from './audio.js';
