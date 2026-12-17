import { describe, expect, it } from "vitest";
import {
  MAX_AVATAR_BYTES,
  buildAvatarUrl,
  detectAvatarMime,
  validateAvatarFile,
} from "@/lib/avatar";
import {
  clampCropState,
  coverScale,
  rotatedDimensions,
} from "@/lib/avatar-crop";

function withHeader(header: number[], length = 16) {
  const bytes = new Uint8Array(length);
  bytes.set(header);
  return bytes;
}

const JPEG = withHeader([0xff, 0xd8, 0xff, 0xe0]);
const PNG = withHeader([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const GIF = withHeader(Array.from("GIF89a", (c) => c.charCodeAt(0)));
const WEBP = withHeader([
  ...Array.from("RIFF", (c) => c.charCodeAt(0)),
  0,
  0,
  0,
  0,
  ...Array.from("WEBP", (c) => c.charCodeAt(0)),
]);

describe("detectAvatarMime", () => {
  it("根据文件头识别常见图片格式", () => {
    expect(detectAvatarMime(JPEG)).toBe("image/jpeg");
    expect(detectAvatarMime(PNG)).toBe("image/png");
    expect(detectAvatarMime(GIF)).toBe("image/gif");
    expect(detectAvatarMime(WEBP)).toBe("image/webp");
  });

  it("无法识别文本或过短内容", () => {
    expect(detectAvatarMime(new Uint8Array([]))).toBeNull();
    expect(detectAvatarMime(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(
      detectAvatarMime(
        new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>")
      )
    ).toBeNull();
  });
});

describe("validateAvatarFile", () => {
  it("接受真实图片并按文件头返回类型", () => {
    expect(validateAvatarFile(PNG, "image/png")).toEqual({
      ok: true,
      mime: "image/png",
    });
    // 客户端未声明类型时仍按真实文件头识别
    expect(validateAvatarFile(WEBP, "")).toEqual({
      ok: true,
      mime: "image/webp",
    });
  });

  it("拒绝空文件、超限文件与伪造类型", () => {
    expect(validateAvatarFile(new Uint8Array([]), "image/png")).toMatchObject({
      ok: false,
    });

    const oversized = new Uint8Array(MAX_AVATAR_BYTES + 1);
    oversized.set(PNG);
    expect(validateAvatarFile(oversized, "image/png")).toMatchObject({
      ok: false,
    });

    expect(validateAvatarFile(PNG, "image/svg+xml")).toMatchObject({
      ok: false,
    });

    const fake = new TextEncoder().encode("not an image at all");
    expect(validateAvatarFile(fake, "image/png")).toMatchObject({
      ok: false,
    });
  });
});

describe("buildAvatarUrl", () => {
  it("生成带版本参数的编码地址", () => {
    expect(buildAvatarUrl("user-1", 1700000000000)).toBe(
      "/api/users/user-1/avatar?v=1700000000000"
    );
  });
});

describe("avatar crop geometry", () => {
  it("旋转 90° / 270° 时交换宽高", () => {
    expect(rotatedDimensions(400, 200, 0)).toEqual({ width: 400, height: 200 });
    expect(rotatedDimensions(400, 200, 90)).toEqual({ width: 200, height: 400 });
    expect(rotatedDimensions(400, 200, 270)).toEqual({ width: 200, height: 400 });
    expect(rotatedDimensions(400, 200, 180)).toEqual({ width: 400, height: 200 });
  });

  it("按 cover 方式计算铺满正方形视口的比例", () => {
    expect(coverScale(400, 200, 0, 320)).toBeCloseTo(1.6);
    expect(coverScale(400, 200, 90, 320)).toBeCloseTo(1.6);
  });

  it("限制缩放范围并约束拖动偏移不露出空白", () => {
    const zoomedOut = clampCropState(
      { zoom: 0.2, offsetX: 999, offsetY: 999, rotation: 0 },
      400,
      200,
      320
    );
    expect(zoomedOut.zoom).toBe(1);
    expect(zoomedOut.offsetX).toBeCloseTo(160);
    expect(zoomedOut.offsetY).toBeCloseTo(0);

    const zoomedIn = clampCropState(
      { zoom: 5, offsetX: -999, offsetY: -999, rotation: 0 },
      400,
      200,
      320
    );
    expect(zoomedIn.zoom).toBe(3);
    // 缩放 3 倍后：宽度 400*1.6*3=1920，可偏移 800；高度 200*1.6*3=960，可偏移 320
    expect(zoomedIn.offsetX).toBeCloseTo(-800);
    expect(zoomedIn.offsetY).toBeCloseTo(-320);

    const rotated = clampCropState(
      { zoom: 1, offsetX: 999, offsetY: 999, rotation: 90 },
      400,
      200,
      320
    );
    expect(rotated.offsetX).toBeCloseTo(0);
    expect(rotated.offsetY).toBeCloseTo(160);
  });
});
