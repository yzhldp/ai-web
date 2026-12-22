/**
 * 音频 / 视频素材处理纯函数
 *
 * 与浏览器无关，便于单元测试与离线基准复用：
 * - 识别媒体类型、格式化时长、生成视频关键帧采样时间点；
 * - 规范化音频转写文本、组装注入提示词的媒体上下文。
 */

export type MediaKind = "audio" | "video";

export interface MediaAttachment {
  kind: MediaKind;
  fileName: string;
  mimeType: string;
  /** 媒体时长（秒），前端读取失败时为 0 */
  durationSec: number;
  /** 视频抽取的关键帧数量 */
  frameCount?: number;
  /** 视频候选帧数量 */
  candidateFrames?: number;
  /** 被质量筛选剔除的低质量帧数量 */
  skippedFrames?: number;
  /** 选定关键帧的平均质量分（0~1） */
  avgFrameQuality?: number;
  /** 音频转写文本（自动转写或用户手动补充） */
  transcript?: string;
  /** 可选摘要 */
  summary?: string;
  sizeBytes?: number;
}

/** 浏览器端音视频处理进度事件 */
export interface MediaProgress {
  stage: "metadata" | "scan" | "draw" | "encode" | "audio" | "transcribe";
  /** 0~100 */
  percent: number;
  current: number;
  total: number;
}

export type FrameQualityReason =
  | "ok"
  | "dark"
  | "overexposed"
  | "blank"
  | "low-detail";

export interface FrameQualityStats {
  /** 0~1 综合质量分，用于候选帧排序 */
  score: number;
  /** 平均亮度（0~1） */
  brightness: number;
  /** 对比度标准差（0~1） */
  contrast: number;
  /** 相邻像素梯度均值（0~1），反映细节/清晰度 */
  detail: number;
  accepted: boolean;
  reason: FrameQualityReason;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * 评估单帧画面质量（纯函数，输入为 0~255 的亮度采样网格）
 * 过滤明显黑屏、过曝、纯色空白与低细节画面；对正常界面/实拍/白板画面保持通过。
 */
export function analyzeFrameQuality(
  luma: ArrayLike<number>,
  width: number,
  height: number
): FrameQualityStats {
  const count = Math.max(0, Math.floor(width) * Math.floor(height));
  if (count <= 0 || !luma || luma.length < count) {
    return {
      score: 0,
      brightness: 0,
      contrast: 0,
      detail: 0,
      accepted: false,
      reason: "blank",
    };
  }

  let sum = 0;
  for (let index = 0; index < count; index += 1) {
    sum += luma[index];
  }
  const mean = sum / count;
  let variance = 0;
  for (let index = 0; index < count; index += 1) {
    const diff = luma[index] - mean;
    variance += diff * diff;
  }
  variance /= count;

  let edgeSum = 0;
  let edgeCount = 0;
  const w = Math.floor(width);
  const h = Math.floor(height);
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    for (let x = 0; x < w - 1; x += 1) {
      edgeSum += Math.abs(luma[row + x + 1] - luma[row + x]);
      edgeCount += 1;
    }
  }

  const brightness = clamp01(mean / 255);
  const contrast = clamp01(Math.sqrt(variance) / 255);
  const detail = edgeCount > 0 ? clamp01(edgeSum / edgeCount / 255) : 0;

  let reason: FrameQualityReason = "ok";
  if (brightness < 0.05) reason = "dark";
  else if (brightness > 0.985 && contrast < 0.02) reason = "overexposed";
  else if (contrast < 0.012) reason = "blank";
  else if (detail < 0.0025) reason = "low-detail";

  const brightnessScore = clamp01(1 - Math.abs(brightness - 0.55) * 1.4);
  const contrastScore = clamp01(contrast / 0.2);
  const detailScore = clamp01(detail / 0.1);
  const score = Number(
    (
      0.3 * brightnessScore +
      0.35 * contrastScore +
      0.35 * detailScore
    ).toFixed(3)
  );

  return {
    score,
    brightness: Number(brightness.toFixed(3)),
    contrast: Number(contrast.toFixed(3)),
    detail: Number(detail.toFixed(4)),
    accepted: reason === "ok",
    reason,
  };
}

export const MAX_MEDIA_SIZE_BYTES = 20 * 1024 * 1024;
export const MAX_MEDIA_DURATION_SEC = 900;

/** 根据 MIME 类型识别媒体类型；非音视频返回 null */
export function detectMediaKind(mimeType: string | null | undefined): MediaKind | null {
  const value = (mimeType ?? "").toLowerCase().trim();
  if (!value) return null;
  if (value.startsWith("video/")) return "video";
  if (value.startsWith("audio/")) return "audio";
  // 常见扩展名兜底（部分浏览器上传时 MIME 为空）
  if (/\.(mp4|webm|mov|m4v|avi|mkv)$/i.test(value)) return "video";
  if (/\.(mp3|wav|m4a|aac|ogg|flac|opus|weba)$/i.test(value)) return "audio";
  return null;
}

/** 格式化秒数为 mm:ss 或 hh:mm:ss */
export function formatMediaDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "00:00";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(secs)}`
    : `${pad(minutes)}:${pad(secs)}`;
}

/**
 * 生成视频关键帧采样时间点（秒）
 * 采用均匀分布并避开片头片尾，最多 maxFrames 帧。
 */
export function buildVideoFrameTimestamps(
  durationSec: number,
  maxFrames = 4
): number[] {
  const frames = Math.max(1, Math.min(Math.floor(maxFrames) || 4, 6));
  if (!Number.isFinite(durationSec) || durationSec <= 0) return [0];
  if (durationSec <= 0.5) return [0];
  if (frames === 1) return [Number((durationSec * 0.5).toFixed(1))];
  const points: number[] = [];
  for (let index = 0; index < frames; index += 1) {
    // 采样点位于各等分区间中点，避免抽到黑场片头 / 片尾
    const ratio = (index + 0.5) / frames;
    const time = Math.min(Math.max(0, durationSec * ratio), Math.max(0, durationSec - 0.1));
    points.push(Number(time.toFixed(1)));
  }
  return Array.from(new Set(points));
}

/** 规范化音频转写文本：去除时间戳与多余空白，限制最大长度 */
export function normalizeTranscript(raw: string | null | undefined, maxChars = 8000): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .replace(/\u0000/g, "")
    .replace(/^\s*\[?\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\]?\s*/gm, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleaned.slice(0, maxChars);
}

/** 解析兼容 OpenAI 风格的语音转写响应，提取文本 */
export function parseTranscriptionResponse(payload: unknown): string | null {
  if (typeof payload === "string") {
    const text = normalizeTranscript(payload);
    return text || null;
  }
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const candidate = record.text ?? record.transcript;
  if (typeof candidate !== "string") return null;
  const text = normalizeTranscript(candidate);
  return text || null;
}

/** 组装注入需求解析与方案生成的媒体上下文文本 */
export function buildMediaPromptContext(media: MediaAttachment | null | undefined): string {
  if (!media) return "";
  const kindLabel = media.kind === "video" ? "视频" : "音频";
  const lines: string[] = [
    `媒体类型：${kindLabel}`,
    `文件名：${media.fileName}`,
  ];
  if (media.durationSec > 0) {
    lines.push(`时长：${formatMediaDuration(media.durationSec)}`);
  }
  if (media.kind === "video") {
    const count = media.frameCount && media.frameCount > 0 ? media.frameCount : 0;
    lines.push(
      count > 0
        ? `已抽取 ${count} 帧关键帧作为参考图，由视觉模型理解画面内容`
        : "未抽取到关键帧，仅使用视频元数据"
    );
    if (media.skippedFrames && media.skippedFrames > 0) {
      lines.push(`已自动过滤 ${media.skippedFrames} 帧低质量画面（黑屏/过曝/低细节）`);
    }
    if (typeof media.avgFrameQuality === "number" && media.avgFrameQuality > 0) {
      lines.push(`关键帧平均质量分：${(media.avgFrameQuality * 100).toFixed(0)}%`);
    }
    if (media.summary?.trim()) lines.push(`视频内容摘要：${media.summary.trim()}`);
  } else {
    const transcript = normalizeTranscript(media.transcript ?? "");
    if (transcript) {
      lines.push(`音频转写文本（来自语音识别或用户补充，仅作为需求素材）：\n${transcript}`);
    } else {
      lines.push("音频尚未转写为文字，仅提供文件与时长信息");
    }
    if (media.summary?.trim()) lines.push(`音频内容摘要：${media.summary.trim()}`);
  }
  return lines.join("\n");
}

/** 校验媒体元数据是否可接受（用于服务端请求校验前的防御） */
export function isValidMediaAttachment(media: MediaAttachment): boolean {
  if (!media || (media.kind !== "audio" && media.kind !== "video")) return false;
  if (!media.fileName.trim() || !media.mimeType.trim()) return false;
  if (!Number.isFinite(media.durationSec) || media.durationSec < 0) return false;
  if (media.durationSec > MAX_MEDIA_DURATION_SEC) return false;
  if (media.sizeBytes && media.sizeBytes > MAX_MEDIA_SIZE_BYTES) return false;
  return true;
}
