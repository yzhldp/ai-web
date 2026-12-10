import { createServer, type Server } from "node:http";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { generateTextWithFailover } from "@/lib/ai/failover";

/**
 * 用本地 OpenAI 兼容 mock 服务验证 AI_FAILOVER_DEMO：
 * 首选 deepseek 被强制注入 401，自动切换 ollama 并成功返回。
 * 不依赖真实网络与真实密钥，可在 CI 稳定运行。
 */
let server: Server;
let baseURL = "";

const ENV_KEYS = [
  "DEEPSEEK_API_KEY",
  "DEEPSEEK_MODEL",
  "OLLAMA_BASE_URL",
  "OLLAMA_MODEL",
  "AI_PROVIDER_ORDER",
  "AI_FAILOVER_DEMO",
];

beforeAll(async () => {
  server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          id: "chatcmpl-mock",
          object: "chat.completion",
          created: Math.floor(Date.now() / 1000),
          model: "mock-model",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: "fallback-ok" },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
        })
      );
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("mock server 启动失败");
  baseURL = `http://127.0.0.1:${address.port}/v1`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

afterEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
});

describe("AI failover demo mode", () => {
  it("injects a 401 on the first provider and switches to the next", async () => {
    process.env.DEEPSEEK_API_KEY = "demo-dummy-key";
    process.env.OLLAMA_BASE_URL = baseURL;
    process.env.OLLAMA_MODEL = "mock-model";
    process.env.AI_PROVIDER_ORDER = "deepseek,ollama";
    process.env.AI_FAILOVER_DEMO = "1";

    const result = await generateTextWithFailover({
      prompt: "只回复 fallback-ok",
      timeoutMs: 5000,
      maxRetries: 0,
    });

    expect(result.value).toBe("fallback-ok");
    expect(result.provider.id).toBe("ollama");
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[0].ok).toBe(false);
    expect(result.attempts[0].id).toBe("deepseek");
    expect(result.attempts[0].error).toContain("401");
    expect(result.attempts[1].ok).toBe(true);
  }, 15000);

  it("does not inject failures when the demo flag is off", async () => {
    process.env.OLLAMA_BASE_URL = baseURL;
    process.env.OLLAMA_MODEL = "mock-model";
    process.env.AI_PROVIDER_ORDER = "ollama";

    const result = await generateTextWithFailover({
      prompt: "只回复 fallback-ok",
      timeoutMs: 5000,
      maxRetries: 0,
    });

    expect(result.value).toBe("fallback-ok");
    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0].ok).toBe(true);
  }, 15000);
});
