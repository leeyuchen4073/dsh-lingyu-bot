/**
 * asr 公共出口：音频文件 → 文字（识别引擎 + 串行调度），不读配置，options 由调用方按 stt* 键组装：
 * - chat 入站：语音落盘后按 `sttEnabled` 决定是否 transcribe(path)；成功且非空时用 transcriptLabel
 *   拼「（语音转写：…）」，空文本 / 抛错都降级为 [语音] 占位（失败原因由调用方记日志 / trace）。
 * - chat 回合 / replay / 测试：同一 Transcriber 实例可复用；哑实例用 enabled:false 构造。
 * - host 设置页：只改 config 的 stt* 键，不直接调用本模块。
 *
 * dsh 引擎接线示例（服务是可选实验插件，读取失败按不可用降级）：
 * `getSpeechToText: () => { try { return ctx.get('speechToText') as SpeechToTextLike | undefined } catch { return undefined } }`
 */
export { Transcriber, transcriptLabel } from './recognize.js';
export type { AsrEngine, SpeechToTextLike, TranscriberOptions } from './recognize.js';
