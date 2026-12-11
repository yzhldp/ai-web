import { afterEach, describe, expect, it } from "vitest";
import { buildProviderWithKey, getProviderCatalog } from "@/lib/ai/providers";

const KEYS = ["DEEPSEEK_MODEL", "DEEPSEEK_BASE_URL", "CUSTOM_BASE_URL"];

afterEach(() => {
  for (const key of KEYS) delete process.env[key];
});

describe("provider catalog and user keys", () => {
  it("lists presets without exposing secrets", () => {
    const catalog = getProviderCatalog();
    expect(catalog.some((item) => item.id === "deepseek")).toBe(true);
    expect(JSON.stringify(catalog)).not.toContain("apiKey");
  });

  it("builds a provider from a user key", () => {
    process.env.DEEPSEEK_MODEL = "deepseek-reasoner";
    const provider = buildProviderWithKey("deepseek", "sk-user-key");
    expect(provider?.id).toBe("deepseek");
    expect(provider?.apiKey).toBe("sk-user-key");
    expect(provider?.model).toBe("deepseek-reasoner");
    expect(provider?.baseURL).toContain("api.deepseek.com");
  });

  it("rejects unknown providers and empty keys", () => {
    expect(buildProviderWithKey("unknown", "key")).toBe(null);
    expect(buildProviderWithKey("deepseek", "   ")).toBe(null);
  });

  it("supports custom base URL and model overrides", () => {
    expect(buildProviderWithKey("custom", "key")).toBe(null);

    const provider = buildProviderWithKey("custom", "key", {
      baseURL: "https://api.example.com/v1",
      model: "my-model",
    });
    expect(provider?.baseURL).toBe("https://api.example.com/v1");
    expect(provider?.model).toBe("my-model");
  });
});
