import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  guardedFetch: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));

vi.mock("@/lib/security/url-safety", () => ({
  allowPrivateProviderUrls: () => false,
  createGuardedFetch: () => mocks.guardedFetch,
}));

import { POST } from "@/app/api/media/transcribe/route";

const ENV_KEYS = [
  "AUDIO_TRANSCRIBE_API_KEY",
  "AUDIO_TRANSCRIBE_BASE_URL",
  "AUDIO_TRANSCRIBE_MODEL",
  "AUDIO_TRANSCRIBE_LANGUAGE",
] as const;
const originalEnv: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};
let userCounter = 0;

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/media/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeAudioDataUrl() {
  return `data:audio/webm;base64,${Buffer.from("fake-audio-bytes").toString("base64")}`;
}

beforeEach(() => {
  for (const key of ENV_KEYS) {
    originalEnv[key] = process.env[key];
    delete process.env[key];
  }
  mocks.getCurrentUser.mockReset();
  mocks.guardedFetch.mockReset();
  userCounter += 1;
  mocks.getCurrentUser.mockResolvedValue({
    id: `transcribe-user-${userCounter}`,
    username: `u${userCounter}`,
  });
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

describe("POST /api/media/transcribe", () => {
  it("未登录时返回 401", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const response = await POST(makeRequest({ dataUrl: makeAudioDataUrl() }));
    expect(response.status).toBe(401);
    expect(mocks.guardedFetch).not.toHaveBeenCalled();
  });

  it("未配置转写服务时返回 503 与手动兜底提示", async () => {
    const response = await POST(
      makeRequest({ dataUrl: makeAudioDataUrl(), fileName: "memo.webm" })
    );
    expect(response.status).toBe(503);
    const data = await response.json();
    expect(data.configured).toBe(false);
    expect(data.error).toContain("手动填写");
    expect(mocks.guardedFetch).not.toHaveBeenCalled();
  });

  it("配置密钥但音频 Data URL 非法时返回 400", async () => {
    process.env.AUDIO_TRANSCRIBE_API_KEY = "test-key";
    const response = await POST(
      makeRequest({ dataUrl: "data:text/plain;base64,aGVsbG8=" })
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("audio/*");
    expect(mocks.guardedFetch).not.toHaveBeenCalled();
  });

  it("转写成功时返回规范化文本与模型信息", async () => {
    process.env.AUDIO_TRANSCRIBE_API_KEY = "test-key";
    mocks.guardedFetch.mockResolvedValue(
      new Response(JSON.stringify({ text: "  [00:01] 校园活动报名工具  " }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const response = await POST(
      makeRequest({
        dataUrl: makeAudioDataUrl(),
        fileName: "memo.webm",
        mimeType: "audio/webm",
      })
    );
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.configured).toBe(true);
    expect(data.text).toBe("校园活动报名工具");
    expect(data.model).toBe("whisper-1");
    expect(mocks.guardedFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mocks.guardedFetch.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.openai.com/v1/audio/transcriptions");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer test-key"
    );
    const form = init.body as FormData;
    expect(form.get("model")).toBe("whisper-1");
    expect(form.get("language")).toBe("zh");
  });

  it("支持自定义转写服务地址与模型", async () => {
    process.env.AUDIO_TRANSCRIBE_API_KEY = "custom-key";
    process.env.AUDIO_TRANSCRIBE_BASE_URL = "https://example.com/v1/";
    process.env.AUDIO_TRANSCRIBE_MODEL = "whisper-large-v3";
    process.env.AUDIO_TRANSCRIBE_LANGUAGE = "en";
    mocks.guardedFetch.mockResolvedValue(
      new Response(JSON.stringify({ transcript: "custom transcript" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const response = await POST(makeRequest({ dataUrl: makeAudioDataUrl() }));
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.text).toBe("custom transcript");
    expect(data.model).toBe("whisper-large-v3");
    const [url, init] = mocks.guardedFetch.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://example.com/v1/audio/transcriptions");
    const form = init.body as FormData;
    expect(form.get("language")).toBe("en");
  });

  it("上游返回错误状态时返回 502 并提示手动填写", async () => {
    process.env.AUDIO_TRANSCRIBE_API_KEY = "test-key";
    mocks.guardedFetch.mockResolvedValue(new Response("server error", { status: 500 }));
    const response = await POST(makeRequest({ dataUrl: makeAudioDataUrl() }));
    expect(response.status).toBe(502);
    const data = await response.json();
    expect(data.configured).toBe(true);
    expect(data.error).toContain("手动填写");
  });

  it("上游返回空文本时返回 502 并提示手动填写", async () => {
    process.env.AUDIO_TRANSCRIBE_API_KEY = "test-key";
    mocks.guardedFetch.mockResolvedValue(
      new Response(JSON.stringify({ text: "   " }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const response = await POST(makeRequest({ dataUrl: makeAudioDataUrl() }));
    expect(response.status).toBe(502);
    expect((await response.json()).error).toContain("转写结果为空");
  });

  it("网络异常时返回 502 而不抛出未处理错误", async () => {
    process.env.AUDIO_TRANSCRIBE_API_KEY = "test-key";
    mocks.guardedFetch.mockRejectedValue(new Error("network down"));
    const response = await POST(makeRequest({ dataUrl: makeAudioDataUrl() }));
    expect(response.status).toBe(502);
    const data = await response.json();
    expect(data.configured).toBe(true);
    expect(data.error).toContain("语音转写失败");
  });
});
