"use client";

import { Loader2, Mic, Upload, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/language-provider";
import {
  formatMediaDuration,
  type MediaAttachment,
  type MediaProgress,
} from "@/lib/multimodal/media";

function progressLabel(progress: MediaProgress, t: ReturnType<typeof useLanguage>["t"]): string {
  switch (progress.stage) {
    case "metadata":
      return t("读取媒体信息...");
    case "scan":
      return t("正在扫描并筛除低质量关键帧（{current}/{total}）", {
        current: Math.min(progress.current + 1, progress.total),
        total: progress.total,
      });
    case "draw":
      return t("正在生成关键帧故事板（{current}/{total}）", {
        current: Math.min(progress.current + 1, progress.total),
        total: progress.total,
      });
    case "encode":
      return t("正在编码故事板图片...");
    case "audio":
      return t("正在读取音频信息...");
    case "transcribe":
      return t("正在调用语音转写服务...");
  }
}

/** 音视频素材上传区：视频抽取关键帧故事板，音频支持自动转写或手动补充文本 */
export function MediaInput({
  media,
  loading,
  progress,
  onSelectFile,
  onTranscriptChange,
  onRemove,
  onCancel,
}: {
  media: MediaAttachment | null;
  loading: boolean;
  progress?: MediaProgress | null;
  onSelectFile: (file: File | undefined) => void;
  onTranscriptChange: (text: string) => void;
  onRemove: () => void;
  onCancel?: () => void;
}) {
  const { t } = useLanguage();

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium leading-none">{t("音视频素材（可选）")}</span>
        <span className="text-[11px] text-muted-foreground">
          {t("音频转写 / 视频关键帧故事板")}
        </span>
      </div>

      {loading ? (
        <div className="rounded-lg border bg-muted/30 p-3">
          <div className="flex items-center gap-2 text-xs">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
            <span className="min-w-0 flex-1 truncate font-medium">
              {progress
                ? progressLabel(progress, t)
                : t("正在解析音视频素材...")}
            </span>
            {progress && (
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {Math.round(progress.percent)}%
              </span>
            )}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-500 transition-all duration-200"
              style={{
                width: `${Math.max(4, Math.min(100, progress?.percent ?? 8))}%`,
              }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              {t("长视频会按时间点抽帧并自动过滤黑屏、过曝或低细节画面。")}
            </p>
            {onCancel && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 shrink-0 px-2 text-[11px] text-destructive"
                onClick={onCancel}
              >
                {t("取消")}
              </Button>
            )}
          </div>
        </div>
      ) : media ? (
        <div className="rounded-lg border bg-muted/30 p-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              {media.kind === "video" ? (
                <Video className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium" title={media.fileName}>
                {media.fileName}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {media.kind === "video" ? t("视频") : t("音频")}
                {" · "}
                {formatMediaDuration(media.durationSec)}
                {media.kind === "video" && media.frameCount
                  ? ` · ${t("已抽取 {count} 帧关键帧", { count: media.frameCount })}`
                  : ""}
                {media.kind === "video" &&
                media.skippedFrames &&
                media.skippedFrames > 0
                  ? ` · ${t("已过滤 {count} 帧低质量画面", {
                      count: media.skippedFrames,
                    })}`
                  : ""}
              </p>
              {media.kind === "video" && (
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  {t("关键帧已拼成参考图，生成时由视觉模型理解画面内容。")}
                </p>
              )}
              {media.kind === "video" &&
                typeof media.avgFrameQuality === "number" &&
                media.avgFrameQuality > 0 && (
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {t("关键帧平均质量分：{score}", {
                      score: `${Math.round(media.avgFrameQuality * 100)}%`,
                    })}
                  </p>
                )}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 shrink-0 gap-1 px-2 text-xs text-destructive"
              onClick={onRemove}
            >
              <X className="h-3 w-3" />
              {t("移除")}
            </Button>
          </div>

          {media.kind === "audio" && (
            <div className="mt-3 space-y-1.5">
              <label
                htmlFor="media-transcript"
                className="text-[11px] font-medium text-muted-foreground"
              >
                {t("音频转写文本（可编辑）")}
              </label>
              <Textarea
                id="media-transcript"
                rows={3}
                value={media.transcript ?? ""}
                onChange={(event) => onTranscriptChange(event.target.value)}
                placeholder={t("自动转写不可用时，可在此手动填写音频要点")}
                className="text-xs"
              />
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                {t("转写文本仅作为需求素材，会先经过输入安全审查再进入 Agent。")}
              </p>
            </div>
          )}
        </div>
      ) : (
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary">
          <Upload className="h-4 w-4" />
          {t("上传音频 / 视频，扩展多模态理解")}
          <input
            type="file"
            accept="audio/*,video/*"
            className="hidden"
            onChange={(event) => {
              onSelectFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
      )}
    </div>
  );
}
