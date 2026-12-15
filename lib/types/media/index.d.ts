/**
 * media 公共出口：取回/落盘（URL / base64 / file:// / hash 回调）、SSRF 与大小上限、TTL 清理、路径边界、
 * 图片压缩、GIF 分帧、音频解码。不读配置、不 import chat/actions/host、不直接调 OneBot。
 * 使用方：
 * - chat 入站：按 config 构造 MediaStore（目录用解析后的 mediaDir、ttlHours=tempTtlHours、imageMaxSize=inboundImageMaxPx、
 *   maxBytes=inboundFileMaxBytes、allowPrivateHosts/fileRefRoots/allowCidrs 同名）；resolve(ref, resolveHash)
 *   的 resolveHash 里调 get_image / get_record；downloadUrl / freshPath / cleanupExpired；gifFramesNote(path, { enabled })。
 * - actions：fileToBase64(path, { maxBytes, allowedRoots })、resolveContainedPath、isUrl、extForInboundName；
 *   放行哪些目录由 actions 的发送权限策略决定。
 * - asr：decodeToWav(input, wav, { timeoutMs })、findCommand、runProcess（引擎、超时、串行在 asr）。
 */
export type { FileToBase64Options, HashResolver, MediaKind, MediaLog, MediaRef, MediaStoreOptions, ResolvedMedia } from './transfer.js';
export { MEDIA_SUBDIRS, MediaStore, extForInboundName, extForKind, extForUrl, fileToBase64, isUrl, matchImageExt, mediaSubdirForExt, resolveContainedPath, sniffImageExt, } from './transfer.js';
export { MAX_DECODE_EDGE, shrinkImage } from './image-shrink.js';
export { MAX_DIMENSION, MAX_FILE_BYTES, MAX_FRAMES, gifFramesNote, gifSheet } from './gif-sheet.js';
export type { GifFramesNoteOptions, GifSheetFn, GifSheetResult } from './gif-sheet.js';
export { VOICE_SAMPLE_RATE, decodeToWav, findCommand, isSilkData, pcm16ToWav, runProcess, writeSilkWav } from './audio.js';
export type { DecodeAudioOptions } from './audio.js';
