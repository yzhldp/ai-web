"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, RefreshCw, RotateCcw, RotateCw, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/language-provider";
import {
  CROP_INITIAL_STATE,
  CROP_MAX_ZOOM,
  CROP_MIN_ZOOM,
  clampCropState,
  coverScale,
  type CropState,
} from "@/lib/avatar-crop";

/** 预览画布尺寸（px） */
const PREVIEW_SIZE = 320;
/** 最终导出的头像尺寸（px） */
const OUTPUT_SIZE = 256;

function drawImageState(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  crop: CropState,
  canvasSize: number
) {
  ctx.clearRect(0, 0, canvasSize, canvasSize);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvasSize, canvasSize);

  const width = image.width;
  const height = image.height;
  // 裁剪偏移与缩放以 320 预览画布为基准，再等比映射到目标画布
  const ratio = canvasSize / PREVIEW_SIZE;
  const scale =
    coverScale(width, height, crop.rotation, PREVIEW_SIZE) * crop.zoom * ratio;

  ctx.save();
  ctx.translate(
    canvasSize / 2 + crop.offsetX * ratio,
    canvasSize / 2 + crop.offsetY * ratio
  );
  ctx.rotate((crop.rotation * Math.PI) / 180);
  ctx.scale(scale, scale);
  ctx.drawImage(image, -width / 2, -height / 2, width, height);
  ctx.restore();
}

/**
 * 头像裁剪编辑弹窗
 * 选择本地图片后先预览，支持拖动定位、缩放与 90° 旋转，确认后导出 256×256 JPEG 再上传。
 */
export function AvatarCropDialog({
  open,
  file,
  uploading,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  file: File | null;
  uploading?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (blob: Blob) => Promise<boolean>;
}) {
  const { t } = useLanguage();
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [imageError, setImageError] = useState("");
  const [crop, setCrop] = useState<CropState>(CROP_INITIAL_STATE);
  const [exporting, setExporting] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const busy = Boolean(uploading || exporting);
  const loading = Boolean(file) && !image && !imageError;

  // 加载图片并重置裁剪状态
  useEffect(() => {
    if (!open || !file) {
      setImage(null);
      setImageError("");
      return;
    }

    let cancelled = false;
    const objectUrl = URL.createObjectURL(file);
    setImage(null);
    setImageError("");
    setCrop(CROP_INITIAL_STATE);

    const img = new Image();
    img.onload = () => {
      if (!cancelled) setImage(img);
    };
    img.onerror = () => {
      if (!cancelled) setImageError(t("图片读取失败，请更换 JPG / PNG / WEBP / GIF 图片"));
    };
    img.src = objectUrl;

    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [open, file, t]);

  // 裁剪状态或图片变化时重绘画布
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawImageState(ctx, image, crop, PREVIEW_SIZE);
  }, [image, crop]);

  const updateCrop = useCallback(
    (updater: (prev: CropState) => CropState) => {
      if (!image) return;
      setCrop((prev) =>
        clampCropState(updater(prev), image.width, image.height, PREVIEW_SIZE)
      );
    },
    [image]
  );

  function handleRotate(delta: number) {
    updateCrop((prev) => ({
      ...prev,
      rotation: (prev.rotation + delta + 360) % 360,
      offsetX: 0,
      offsetY: 0,
    }));
  }

  function handleZoomChange(value: number) {
    updateCrop((prev) => ({ ...prev, zoom: value }));
  }

  function handleReset() {
    setCrop(CROP_INITIAL_STATE);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!image || busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: crop.offsetX,
      originY: crop.offsetY,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !image || busy) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = PREVIEW_SIZE / (rect.width || PREVIEW_SIZE);
    const nextX = drag.originX + (e.clientX - drag.startX) * ratio;
    const nextY = drag.originY + (e.clientY - drag.startY) * ratio;
    updateCrop((prev) => ({ ...prev, offsetX: nextX, offsetY: nextY }));
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  }

  async function renderCroppedBlob(): Promise<Blob | null> {
    if (!image) return null;
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    drawImageState(ctx, image, crop, OUTPUT_SIZE);
    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => resolve(blob),
        "image/jpeg",
        0.9
      );
    });
  }

  async function handleConfirm() {
    if (!image || busy) return;
    setExporting(true);
    try {
      const blob = await renderCroppedBlob();
      if (!blob) throw new Error(t("头像生成失败，请重试"));
      await onConfirm(blob);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("头像处理失败"));
    } finally {
      setExporting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && busy) return;
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[92vh] w-[calc(100vw-1.25rem)] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("编辑头像")}</DialogTitle>
          <DialogDescription>
            {t("拖动图片调整位置，滑动缩放，也可旋转；确认后保存为 1:1 头像。")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4">
          <div className="relative flex h-[min(320px,70vw)] w-[min(320px,70vw)] items-center justify-center overflow-hidden rounded-xl border bg-muted/40">
            {loading && (
              <span className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin" />
                {t("图片加载中...")}
              </span>
            )}
            {imageError ? (
              <span className="px-4 text-center text-sm text-destructive">
                {imageError}
              </span>
            ) : (
              <canvas
                ref={canvasRef}
                width={PREVIEW_SIZE}
                height={PREVIEW_SIZE}
                aria-label={t("头像裁剪预览")}
                role="img"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`h-full w-full cursor-grab touch-none select-none active:cursor-grabbing ${
                  image ? "" : "invisible"
                }`}
              />
            )}
            {image && !imageError && (
              <span className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-black/10" />
            )}
          </div>

          <div className="w-full space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <ZoomIn className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="shrink-0 text-muted-foreground">{t("缩放")}</span>
              <input
                type="range"
                min={CROP_MIN_ZOOM}
                max={CROP_MAX_ZOOM}
                step={0.01}
                value={crop.zoom}
                onChange={(e) => handleZoomChange(Number(e.target.value))}
                disabled={!image || busy}
                aria-label={t("缩放比例")}
                className="h-2 w-full cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
              />
              <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                {Math.round(crop.zoom * 100)}%
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleRotate(-90)}
                disabled={!image || busy}
                aria-label={t("向左旋转")}
              >
                <RotateCcw className="h-4 w-4" />
                {t("向左旋转")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleRotate(90)}
                disabled={!image || busy}
                aria-label={t("向右旋转")}
              >
                <RotateCw className="h-4 w-4" />
                {t("向右旋转")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleReset}
                disabled={!image || busy}
              >
                <RefreshCw className="h-4 w-4" />
                {t("重置")}
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            {t("取消")}
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={!image || busy}
            className="gap-2 bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:from-blue-700 hover:to-cyan-600"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            {busy ? t("保存中...") : t("确认使用")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
