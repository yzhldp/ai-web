/**
 * 用户头像校验与地址生成
 * - 仅接受 JPG / PNG / WEBP / GIF，拒绝 SVG 等可执行脚本的格式
 * - 通过文件头魔数判断真实图片类型，不信任客户端声明的 MIME
 */

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export const AVATAR_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export type AvatarMime = (typeof AVATAR_MIME_TYPES)[number];

/** 根据文件头识别图片真实类型，无法识别返回 null */
export function detectAvatarMime(bytes: Uint8Array): AvatarMime | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (pngSignature.every((value, index) => bytes[index] === value)) {
    return "image/png";
  }

  // GIF: GIF87a / GIF89a
  const gifSignature = String.fromCharCode(...bytes.slice(0, 6));
  if (gifSignature === "GIF87a" || gifSignature === "GIF89a") {
    return "image/gif";
  }

  // WEBP: RIFF....WEBP
  const riff = String.fromCharCode(...bytes.slice(0, 4));
  const webp = String.fromCharCode(...bytes.slice(8, 12));
  if (riff === "RIFF" && webp === "WEBP") {
    return "image/webp";
  }

  return null;
}

export type AvatarValidationResult =
  | { ok: true; mime: AvatarMime }
  | { ok: false; error: string };

/** 校验上传头像的大小与真实格式 */
export function validateAvatarFile(
  bytes: Uint8Array,
  declaredType?: string | null
): AvatarValidationResult {
  if (bytes.length === 0) {
    return { ok: false, error: "头像文件为空，请重新选择图片" };
  }
  if (bytes.length > MAX_AVATAR_BYTES) {
    return {
      ok: false,
      error: `头像图片不能超过 ${Math.round(MAX_AVATAR_BYTES / 1024 / 1024)}MB`,
    };
  }

  // 明确声明为不支持的类型时直接拒绝（例如 SVG）
  if (declaredType && !AVATAR_MIME_TYPES.includes(declaredType as AvatarMime)) {
    return { ok: false, error: "头像仅支持 JPG、PNG、WEBP 或 GIF 图片" };
  }

  const detected = detectAvatarMime(bytes);
  if (!detected) {
    return { ok: false, error: "图片内容无法识别，请更换有效的图片文件" };
  }

  return { ok: true, mime: detected };
}

/** 生成带版本参数的头像访问地址，文件更新后 URL 变化以绕过缓存 */
export function buildAvatarUrl(userId: string, version: number = Date.now()) {
  return `/api/users/${encodeURIComponent(userId)}/avatar?v=${version}`;
}
