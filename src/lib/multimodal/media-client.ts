/**
 * 浏览器端音视频素材处理：
 * - 读取音频 / 视频时长；
 * - 从视频中抽取候选帧，按亮度/对比度/细节过滤低质量画面后生成关键帧故事板；
 * - 支持进度回调与 AbortSignal 取消，避免长视频处理无法中止；
 * - 将文件读取为 Data URL，供可选语音转写服务使用。
 */
import {
  analyzeFrameQuality,
  buildVideoFrameTimestamps,
  type FrameQualityReason,
  type FrameQualityStats,
  type MediaKind,
  type MediaProgress,
} from "./media";

const LOAD_TIMEOUT_MS = 12000;
const SAMPLE_WIDTH = 64;
const SAMPLE_HEIGHT = 32;

export function createAbortError(message = "已取消音视频处理"): Error {
  const error = new Error(message);
  error.name = "AbortError";
  return error;
}

export function isAbortError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "name" in error &&
      (error as { name?: unknown }).name === "AbortError"
  );
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string,
  signal?: AbortSignal
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }
    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    };
    const finish = (fn: (value: T | Error) => void, value: T | Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn(value);
    };
    const onAbort = () => finish(reject, createAbortError());
    timer = setTimeout(() => finish(reject, new Error(message)), timeoutMs);
    signal?.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => finish(resolve as (value: T | Error) => void, value),
      (error) => finish(reject, error instanceof Error ? error : new Error(message))
    );
  });
}

/** 读取本地媒体文件时长（秒） */
export async function readMediaDuration(
  file: File,
  kind: MediaKind,
  signal?: AbortSignal
): Promise<number> {
  const url = URL.createObjectURL(file);
  const element = document.createElement(kind === "video" ? "video" : "audio");
  element.preload = "metadata";
  element.muted = true;
  try {
    const duration = await withTimeout(
      new Promise<number>((resolve, reject) => {
        element.onloadedmetadata = () => {
          const value = element.duration;
          resolve(Number.isFinite(value) && value > 0 ? value : 0);
        };
        element.onerror = () => reject(new Error("无法读取媒体文件"));
        element.src = url;
      }),
      LOAD_TIMEOUT_MS,
      "读取媒体时长超时",
      signal
    );
    return duration;
  } finally {
    element.onloadedmetadata = null;
    element.onerror = null;
    element.removeAttribute("src");
    element.load();
    URL.revokeObjectURL(url);
  }
}

export interface VideoStoryboardResult {
  dataUrl: string;
  durationSec: number;
  frameCount: number;
  timestamps: number[];
  /** 参与质量筛选的候选帧数量 */
  candidateCount: number;
  /** 因质量排序被剔除的帧数量 */
  skippedFrames: number;
  /** 被质量规则判定为黑屏/过曝/空白/低细节的帧数量 */
  rejectedFrames: number;
  /** 选定关键帧的平均质量分（0~1） */
  avgFrameQuality: number;
  qualities: {
    timestamp: number;
    score: number;
    accepted: boolean;
    reason: FrameQualityReason;
  }[];
}

export interface ExtractVideoStoryboardOptions {
  maxFrames?: number;
  cellWidth?: number;
  quality?: number;
  onProgress?: (progress: MediaProgress) => void;
  signal?: AbortSignal;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw createAbortError();
}

/**
 * 抽取视频候选关键帧，自动过滤黑屏、过曝、空白与低细节帧，
 * 按质量排序后选取最多 maxFrames 帧拼成故事板图片（Data URL）。
 */
export async function extractVideoStoryboard(
  file: File,
  options: ExtractVideoStoryboardOptions = {}
): Promise<VideoStoryboardResult> {
  const desiredFrames = Math.max(1, Math.min(options.maxFrames ?? 4, 4));
  const cellWidth = options.cellWidth ?? 640;
  const quality = options.quality ?? 0.78;
  const { signal, onProgress } = options;
  const emit = (progress: MediaProgress) => {
    onProgress?.(progress);
  };

  throwIfAborted(signal);
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;

  try {
    emit({ stage: "metadata", percent: 4, current: 0, total: 1 });
    const duration = await withTimeout(
      new Promise<number>((resolve, reject) => {
        video.onloadedmetadata = () => {
          const value = video.duration;
          resolve(Number.isFinite(value) && value > 0 ? value : 0);
        };
        video.onerror = () => reject(new Error("无法读取视频文件"));
        video.src = url;
      }),
      LOAD_TIMEOUT_MS,
      "读取视频信息超时",
      signal
    );
    throwIfAborted(signal);
    if (!video.videoWidth || !video.videoHeight) {
      throw new Error("视频缺少有效的画面尺寸");
    }

    // 多取 2 个候选帧，用于质量筛选与排序
    const candidateTarget = Math.min(6, desiredFrames + 2);
    const candidateTimestamps = buildVideoFrameTimestamps(
      duration,
      candidateTarget
    );

    const seekTo = async (time: number) => {
      throwIfAborted(signal);
      if (Math.abs(video.currentTime - time) < 0.05 && video.readyState >= 2) {
        return;
      }
      await new Promise<void>((resolve, reject) => {
        if (signal?.aborted) {
          reject(createAbortError());
          return;
        }
        let settled = false;
        let timer: ReturnType<typeof setTimeout>;
        const cleanup = () => {
          clearTimeout(timer);
          video.removeEventListener("seeked", onSeeked);
          video.removeEventListener("error", onError);
          signal?.removeEventListener("abort", onAbort);
        };
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          cleanup();
          if (error) reject(error);
          else resolve();
        };
        const onSeeked = () => finish();
        const onError = () => finish(new Error("视频定位关键帧失败"));
        const onAbort = () => finish(createAbortError());
        timer = setTimeout(
          () => finish(new Error("视频定位关键帧超时")),
          LOAD_TIMEOUT_MS
        );
        video.addEventListener("seeked", onSeeked);
        video.addEventListener("error", onError, { once: true });
        signal?.addEventListener("abort", onAbort, { once: true });
        video.currentTime = time;
      });
    };

    // 采样画布：抽取低分辨率亮度网格做画面质量评估
    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = SAMPLE_WIDTH;
    sampleCanvas.height = SAMPLE_HEIGHT;
    const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
    if (!sampleCtx) throw new Error("无法创建视频质量采样画布");

    const candidates: {
      timestamp: number;
      quality: FrameQualityStats;
    }[] = [];

    for (let index = 0; index < candidateTimestamps.length; index += 1) {
      throwIfAborted(signal);
      emit({
        stage: "scan",
        percent: 8 + Math.round((index / candidateTimestamps.length) * 52),
        current: index,
        total: candidateTimestamps.length,
      });
      const time = candidateTimestamps[index];
      await seekTo(time);
      throwIfAborted(signal);
      sampleCtx.drawImage(video, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
      const pixels = sampleCtx.getImageData(
        0,
        0,
        SAMPLE_WIDTH,
        SAMPLE_HEIGHT
      ).data;
      const luma = new Array<number>(SAMPLE_WIDTH * SAMPLE_HEIGHT);
      for (let p = 0, l = 0; p < pixels.length; p += 4, l += 1) {
        luma[l] =
          0.2126 * pixels[p] + 0.7152 * pixels[p + 1] + 0.0722 * pixels[p + 2];
      }
      candidates.push({
        timestamp: time,
        quality: analyzeFrameQuality(luma, SAMPLE_WIDTH, SAMPLE_HEIGHT),
      });
    }

    const ranked = candidates
      .slice()
      .sort(
        (a, b) =>
          Number(b.quality.accepted) - Number(a.quality.accepted) ||
          b.quality.score - a.quality.score ||
          a.timestamp - b.timestamp
      );
    const selected = ranked
      .slice(0, Math.min(desiredFrames, ranked.length))
      .sort((a, b) => a.timestamp - b.timestamp);

    emit({
      stage: "scan",
      percent: 60,
      current: candidateTimestamps.length,
      total: candidateTimestamps.length,
    });

    const cols = selected.length <= 1 ? 1 : 2;
    const rows = Math.max(1, Math.ceil(selected.length / cols));
    const cellHeight = Math.round(
      (cellWidth * video.videoHeight) / Math.max(video.videoWidth, 1)
    );
    const canvas = document.createElement("canvas");
    canvas.width = cols * cellWidth;
    canvas.height = rows * cellHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("无法创建视频故事板画布");

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let index = 0; index < selected.length; index += 1) {
      throwIfAborted(signal);
      emit({
        stage: "draw",
        percent: 64 + Math.round((index / Math.max(selected.length, 1)) * 26),
        current: index,
        total: selected.length,
      });
      await seekTo(selected[index].timestamp);
      throwIfAborted(signal);
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = col * cellWidth;
      const y = row * cellHeight;
      ctx.drawImage(
        video,
        0,
        0,
        video.videoWidth,
        video.videoHeight,
        x,
        y,
        cellWidth,
        cellHeight
      );
      const label = `${index + 1}/${selected.length}  ${selected[index].timestamp.toFixed(1)}s`;
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.fillRect(x + 6, y + cellHeight - 30, 128, 24);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "14px sans-serif";
      ctx.fillText(label, x + 12, y + cellHeight - 13);
    }

    emit({
      stage: "encode",
      percent: 94,
      current: selected.length,
      total: selected.length,
    });
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    throwIfAborted(signal);
    emit({
      stage: "encode",
      percent: 100,
      current: selected.length,
      total: selected.length,
    });

    const avgFrameQuality = selected.length
      ? Number(
          (
            selected.reduce((sum, item) => sum + item.quality.score, 0) /
            selected.length
          ).toFixed(3)
        )
      : 0;

    return {
      dataUrl,
      durationSec: duration,
      frameCount: selected.length,
      timestamps: selected.map((item) => item.timestamp),
      candidateCount: candidates.length,
      skippedFrames: candidates.length - selected.length,
      rejectedFrames: candidates.filter((item) => !item.quality.accepted).length,
      avgFrameQuality,
      qualities: selected.map((item) => ({
        timestamp: item.timestamp,
        score: item.quality.score,
        accepted: item.quality.accepted,
        reason: item.quality.reason,
      })),
    };
  } finally {
    video.onloadedmetadata = null;
    video.onerror = null;
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

/** 读取文件为 Data URL（用于音频上传到可选转写服务） */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsDataURL(file);
  });
}
