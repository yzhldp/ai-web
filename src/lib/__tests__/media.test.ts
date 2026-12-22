import { describe, expect, it } from "vitest";
import {
  buildMediaPromptContext,
  buildVideoFrameTimestamps,
  detectMediaKind,
  formatMediaDuration,
  isValidMediaAttachment,
  normalizeTranscript,
  parseTranscriptionResponse,
  type MediaAttachment,
} from "@/lib/multimodal/media";
import { agentRequestSchema } from "@/lib/validation";

describe("multimodal media helpers", () => {
  it("识别常见音频 / 视频 MIME 类型与扩展名", () => {
    expect(detectMediaKind("video/mp4")).toBe("video");
    expect(detectMediaKind("audio/mpeg")).toBe("audio");
    expect(detectMediaKind("audio/webm;codecs=opus")).toBe("audio");
    expect(detectMediaKind("demo.webm")).toBe("video");
    expect(detectMediaKind("demo.m4a")).toBe("audio");
    expect(detectMediaKind("image/png")).toBeNull();
    expect(detectMediaKind("")).toBeNull();
  });

  it("格式化媒体时长并处理异常值", () => {
    expect(formatMediaDuration(0)).toBe("00:00");
    expect(formatMediaDuration(-5)).toBe("00:00");
    expect(formatMediaDuration(Number.NaN)).toBe("00:00");
    expect(formatMediaDuration(65)).toBe("01:05");
    expect(formatMediaDuration(3725)).toBe("01:02:05");
  });

  it("生成均匀分布且位于片内的时间点", () => {
    expect(buildVideoFrameTimestamps(0, 4)).toEqual([0]);
    expect(buildVideoFrameTimestamps(0.4, 4)).toEqual([0]);
    const points = buildVideoFrameTimestamps(100, 4);
    expect(points).toHaveLength(4);
    expect(points).toEqual([12.5, 37.5, 62.5, 87.5]);
    for (const point of points) {
      expect(point).toBeGreaterThan(0);
      expect(point).toBeLessThan(100);
    }
    expect(buildVideoFrameTimestamps(10, 99)).toHaveLength(6);
  });

  it("规范化音频转写文本并裁剪长度", () => {
    expect(normalizeTranscript("  [00:01] 第一句\n\n\n\n第二句  内容  ")).toBe(
      "第一句\n\n第二句 内容"
    );
    expect(normalizeTranscript("a".repeat(20), 10)).toBe("a".repeat(10));
    expect(normalizeTranscript(null)).toBe("");
  });

  it("解析不同格式的转写响应", () => {
    expect(parseTranscriptionResponse({ text: " 你好世界 " })).toBe("你好世界");
    expect(parseTranscriptionResponse({ transcript: "hello" })).toBe("hello");
    expect(parseTranscriptionResponse(" 直接文本 ")).toBe("直接文本");
    expect(parseTranscriptionResponse({ text: "   " })).toBeNull();
    expect(parseTranscriptionResponse({})).toBeNull();
  });

  it("组装音视频提示词上下文", () => {
    const video: MediaAttachment = {
      kind: "video",
      fileName: "demo.mp4",
      mimeType: "video/mp4",
      durationSec: 95,
      frameCount: 4,
      summary: "产品演示录屏",
    };
    const videoContext = buildMediaPromptContext(video);
    expect(videoContext).toContain("媒体类型：视频");
    expect(videoContext).toContain("时长：01:35");
    expect(videoContext).toContain("已抽取 4 帧关键帧");
    expect(videoContext).toContain("产品演示录屏");

    const audio: MediaAttachment = {
      kind: "audio",
      fileName: "memo.m4a",
      mimeType: "audio/mp4",
      durationSec: 12,
    };
    expect(buildMediaPromptContext(audio)).toContain("音频尚未转写");
    const audioWithText = buildMediaPromptContext({
      ...audio,
      transcript: "我想做一个校园活动报名工具",
    });
    expect(audioWithTranscriptContains(audioWithText)).toBe(true);
    expect(buildMediaPromptContext(null)).toBe("");
  });

  it("校验媒体元数据合法性", () => {
    const valid: MediaAttachment = {
      kind: "audio",
      fileName: "memo.webm",
      mimeType: "audio/webm",
      durationSec: 30,
      sizeBytes: 1024,
    };
    expect(isValidMediaAttachment(valid)).toBe(true);
    expect(isValidMediaAttachment({ ...valid, durationSec: -1 })).toBe(false);
    expect(isValidMediaAttachment({ ...valid, durationSec: 10000 })).toBe(false);
    expect(isValidMediaAttachment({ ...valid, sizeBytes: 50 * 1024 * 1024 })).toBe(false);
  });

  it("Agent 请求校验接受合法媒体元数据并拒绝非法内容", () => {
    const base = {
      mode: "tool",
      painPoint: "痛点",
      demand: "需求",
      idea: "想法",
      deep: true,
      preferredProvider: "auto",
    };
    const ok = agentRequestSchema.safeParse({
      ...base,
      media: {
        kind: "video",
        fileName: "demo.mp4",
        mimeType: "video/mp4",
        durationSec: 45,
        frameCount: 4,
      },
    });
    expect(ok.success).toBe(true);
    const bad = agentRequestSchema.safeParse({
      ...base,
      media: {
        kind: "audio",
        fileName: "memo.webm",
        mimeType: "audio/webm",
        durationSec: 9999,
      },
    });
    expect(bad.success).toBe(false);
  });
});

function audioWithTranscriptContains(text: string) {
  return text.includes("音频转写文本") && text.includes("校园活动报名工具");
}
