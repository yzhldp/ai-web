import { afterEach, describe, expect, it } from "vitest";
import { hasVisionModel } from "@/lib/ai";

const ENV_KEYS = [
  "VISION_MODEL",
  "VISION_API_KEY",
  "DASHSCOPE_API_KEY",
  "ZHIPU_API_KEY",
  "SILICONFLOW_API_KEY",
  "DEEPSEEK_API_KEY",
  "OLLAMA_BASE_URL",
] as const;
const original: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};

function clearVisionEnv() {
  for (const key of ENV_KEYS) {
    if (!(key in original)) original[key] = process.env[key];
    delete process.env[key];
  }
}

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
});

describe("hasVisionModel", () => {
  it("未配置任何视觉相关密钥时为 false", () => {
    clearVisionEnv();
    expect(hasVisionModel()).toBe(false);
  });

  it("智谱或通义密钥可启用默认视觉模型", () => {
    clearVisionEnv();
    process.env.ZHIPU_API_KEY = "zhipu-key";
    expect(hasVisionModel()).toBe(true);
    delete process.env.ZHIPU_API_KEY;
    process.env.DASHSCOPE_API_KEY = "dashscope-key";
    expect(hasVisionModel()).toBe(true);
  });

  it("显式 VISION_MODEL + 任意供应商密钥时为 true", () => {
    clearVisionEnv();
    process.env.VISION_MODEL = "custom-vl";
    process.env.DEEPSEEK_API_KEY = "deepseek-key";
    expect(hasVisionModel()).toBe(true);
    delete process.env.DEEPSEEK_API_KEY;
    expect(hasVisionModel()).toBe(false);
  });
});
