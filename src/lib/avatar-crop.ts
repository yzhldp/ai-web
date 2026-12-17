/**
 * 头像裁剪几何计算
 * 预览画布为正方形，图片按 cover 方式铺满，支持缩放、拖动与 90° 旋转。
 */

export const CROP_MIN_ZOOM = 1;
export const CROP_MAX_ZOOM = 3;

export interface CropState {
  zoom: number;
  offsetX: number;
  offsetY: number;
  /** 旋转角度，取 0 / 90 / 180 / 270 */
  rotation: number;
}

export const CROP_INITIAL_STATE: CropState = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
};

/** 旋转 90° / 270° 时交换宽高，用于计算 cover 比例与拖动边界 */
export function rotatedDimensions(
  width: number,
  height: number,
  rotation: number
) {
  const normalized = ((rotation % 360) + 360) % 360;
  const swapped = normalized === 90 || normalized === 270;
  return swapped
    ? { width: height, height: width }
    : { width, height };
}

/** 图片刚好铺满正方形视口所需的基础缩放比例 */
export function coverScale(
  width: number,
  height: number,
  rotation: number,
  viewport: number
) {
  const rotated = rotatedDimensions(width, height, rotation);
  if (rotated.width <= 0 || rotated.height <= 0) return 1;
  return Math.max(viewport / rotated.width, viewport / rotated.height);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** 限制缩放范围，并保证拖动后图片仍完整覆盖正方形视口 */
export function clampCropState(
  state: CropState,
  width: number,
  height: number,
  viewport: number
): CropState {
  const zoom = clamp(state.zoom, CROP_MIN_ZOOM, CROP_MAX_ZOOM);
  const rotated = rotatedDimensions(width, height, state.rotation);
  const scale = coverScale(width, height, state.rotation, viewport) * zoom;
  const maxX = Math.max(0, (rotated.width * scale - viewport) / 2);
  const maxY = Math.max(0, (rotated.height * scale - viewport) / 2);

  return {
    ...state,
    zoom,
    offsetX: clamp(state.offsetX, -maxX, maxX),
    offsetY: clamp(state.offsetY, -maxY, maxY),
  };
}
