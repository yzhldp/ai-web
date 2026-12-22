/**
 * 浏览器端音视频素材处理：
 * - 读取音频 / 视频时长；
 * - 从视频中抽取多帧关键帧并拼成一张故事板参考图（Data URL），交给视觉模型理解；
 * - 将文件读取为 Data URL，供可选语音转写服务使用。
 */
import { buildVideoFrameTimestamps, type MediaKind } from "./media";

const LOAD_TIMEOUT_MS = 12000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/** 读取本地媒体文件时长（秒） */
export async function readMediaDuration(file: File, kind: MediaKind): Promise<number> {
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
      "读取媒体时长超时"
    );
    return duration;
  } finally {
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
}

/**
 * 抽取视频关键帧并绘制为 2x2（或 1xN）故事板图片，返回 JPEG Data URL。
 * 单帧按比例缩放并居中裁剪，保持故事板体积可控。
 */
export async function extractVideoStoryboard(
  file: File,
  options: { maxFrames?: number; cellWidth?: number; quality?: number } = {}
): Promise<VideoStoryboardResult> {
  const maxFrames = Math.max(1, Math.min(options.maxFrames ?? 4, 4));
  const cellWidth = options.cellWidth ?? 640;
  const quality = options.quality ?? 0.78;
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;

  try {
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
      "读取视频信息超时"
    );
    if (!video.videoWidth || !video.videoHeight) {
      throw new Error("视频缺少有效的画面尺寸");
    }

    const timestamps = buildVideoFrameTimestamps(duration, maxFrames);
    const cols = timestamps.length <= 1 ? 1 : 2;
    const rows = Math.ceil(timestamps.length / cols);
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

    const seekTo = async (time: number) => {
      if (Math.abs(video.currentTime - time) < 0.05 && video.readyState >= 2) return;
      await withTimeout(
        new Promise<void>((resolve, reject) => {
          const onSeeked = () => {
            video.removeEventListener("seeked", onSeeked);
            resolve();
          };
          video.addEventListener("seeked", onSeeked);
          video.onerror = () => {
            video.removeEventListener("seeked", onSeeked);
            reject(new Error("视频定位关键帧失败"));
          };
          video.currentTime = time;
        }),
        LOAD_TIMEOUT_MS,
        "视频定位关键帧超时"
      );
    };

    let drawn = 0;
    for (let index = 0; index < timestamps.length; index += 1) {
      await seekTo(timestamps[index]);
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = col * cellWidth;
      const y = row * cellHeight;
      ctx.drawImage(video, 0, 0, video.videoWidth, video.videoHeight, x, y, cellWidth, cellHeight);
      drawn += 1;
      // 在每帧左下角标注时间点
      const label = `${index + 1}/${timestamps.length}  ${timestamps[index].toFixed(1)}s`;
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.fillRect(x + 6, y + cellHeight - 30, 128, 24);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "14px sans-serif";
      ctx.fillText(label, x + 12, y + cellHeight - 13);
    }

    return {
      dataUrl: canvas.toDataURL("image/jpeg", quality),
      durationSec: duration,
      frameCount: drawn,
      timestamps,
    };
  } finally {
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
