import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    userApiKey: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
  },
}));

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/crypto", () => ({
  decryptSecret: (value: string) => value.replace(/^enc:/, ""),
}));

import {
  describeProvidersForUser,
  getUserApiKey,
  getUserApiKeys,
  getUserKeySummaries,
  resolveProvidersForUser,
} from "@/lib/ai/user-providers";

const ENV_KEYS = [
  "DEEPSEEK_API_KEY",
  "DASHSCOPE_API_KEY",
  "AI_PROVIDER_ORDER",
  "AI_DISABLE_FALLBACK",
];

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.DEEPSEEK_API_KEY = "env-deepseek-key";
  process.env.AI_PROVIDER_ORDER = "deepseek";
});

afterEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
});

describe("user provider resolution", () => {
  it("returns key summaries without plaintext", async () => {
    prismaMock.userApiKey.findMany.mockResolvedValue([
      {
        provider: "zhipu",
        hint: "c8f...abcd",
        baseURL: null,
        model: "glm-4-flash",
        enabled: true,
        updatedAt: new Date("2026-01-01"),
      },
    ]);
    const keys = await getUserKeySummaries("u1");
    expect(keys).toEqual([
      {
        provider: "zhipu",
        hint: "c8f...abcd",
        baseURL: null,
        model: "glm-4-flash",
        enabled: true,
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
  });

  it("decrypts user keys and skips broken records", async () => {
    prismaMock.userApiKey.findMany.mockResolvedValue([
      { provider: "qwen", encryptedKey: "enc:user-qwen-key" },
    ]);
    const keys = await getUserApiKeys("u1");
    expect(keys.get("qwen")?.apiKey).toBe("user-qwen-key");
  });

  it("reads a single decrypted key with overrides", async () => {
    prismaMock.userApiKey.findUnique.mockResolvedValue({
      provider: "custom",
      encryptedKey: "enc:user-custom",
      baseURL: "https://api.example.com/v1",
      model: "my-model",
    });
    expect(await getUserApiKey("u1", "custom")).toEqual({
      apiKey: "user-custom",
      baseURL: "https://api.example.com/v1",
      model: "my-model",
    });

    prismaMock.userApiKey.findUnique.mockResolvedValue(null);
    expect(await getUserApiKey("u1", "zhipu")).toBe(null);
  });

  it("prioritizes user-configured providers over server providers", async () => {
    prismaMock.userApiKey.findMany.mockResolvedValue([
      { provider: "qwen", encryptedKey: "enc:user-qwen-key" },
    ]);

    const providers = await resolveProvidersForUser("u1");
    expect(providers.map((provider) => provider.id)).toEqual(["qwen", "deepseek"]);
    expect(providers[0].apiKey).toBe("user-qwen-key");
    expect(providers[1].apiKey).toBe("env-deepseek-key");
  });

  it("moves the explicit preferred provider to the front", async () => {
    prismaMock.userApiKey.findMany.mockResolvedValue([
      { provider: "qwen", encryptedKey: "enc:user-qwen-key" },
    ]);
    const providers = await resolveProvidersForUser("u1", "deepseek");
    expect(providers.map((provider) => provider.id)).toEqual(["deepseek", "qwen"]);
  });

  it("marks user keys in provider status", async () => {
    prismaMock.userApiKey.findMany.mockResolvedValue([
      {
        provider: "qwen",
        encryptedKey: "enc:user-qwen-key",
        hint: "sk-...abcd",
        baseURL: null,
        model: null,
        enabled: true,
        updatedAt: new Date("2026-01-01"),
      },
    ]);
    const status = await describeProvidersForUser("u1");
    const qwen = status.providers.find((provider) => provider.id === "qwen");
    expect(status.userKeyCount).toBe(1);
    expect(qwen?.userConfigured).toBe(true);
    expect(qwen?.enabled).toBe(true);
    expect(status.primaryProvider).toBe("qwen");
  });
});
