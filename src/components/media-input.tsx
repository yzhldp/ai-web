"use client";

import { Loader2, Mic, Upload, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/language-provider";
import {
  formatMediaDuration,
  type MediaAttachment,
} from "@/lib/multimodal/media";

/** 音视频素材上传区：视频抽取关键帧故事板，音频支持自动转写或手动补充文本 */
export function MediaInput({
  media,
  loading,
  onSelectFile,
  onTranscriptChange,
  onRemove,
}: {
  media: MediaAttachment | null;
  loading: boolean;
  onSelectFile: (file: File | undefined) => void;
  onTranscriptChange: (text: string) => void;
  onRemove: () => void;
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

      {media ? (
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
              </p>
              {media.kind === "video" && (
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  {t("关键帧已拼成参考图，生成时由视觉模型理解画面内容。")}
                </p>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 shrink-0 gap-1 px-2 text-xs text-destructive"
              onClick={onRemove}
              disabled={loading}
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
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4" />
          )}
          {loading
            ? t("正在解析音视频素材...")
            : t("上传音频 / 视频，扩展多模态理解")}
          <input
            type="file"
            accept="audio/*,video/*"
            className="hidden"
            disabled={loading}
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
