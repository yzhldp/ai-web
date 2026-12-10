import { describe, expect, it } from "vitest";
import { getClientIp, isHttpsRequest, rateLimit } from "@/lib/rate-limit";

function uniqueKey(label: string) {
  return `test:${label}:${Date.now()}:${Math.random()}`;
}

describe("rateLimit", () => {
  it("allows requests up to the limit and then blocks", () => {
    const key = uniqueKey("window");
    expect(rateLimit(key, 2, 60_000).ok).toBe(true);
    expect(rateLimit(key, 2, 60_000).ok).toBe(true);

    const blocked = rateLimit(key, 2, 60_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfter).toBeGreaterThan(0);
  });

  it("reports remaining quota", () => {
    const key = uniqueKey("remaining");
    expect(rateLimit(key, 3, 60_000).remaining).toBe(2);
    expect(rateLimit(key, 3, 60_000).remaining).toBe(1);
  });

  it("starts a new window after expiration", async () => {
    const key = uniqueKey("expire");
    expect(rateLimit(key, 1, 30).ok).toBe(true);
    expect(rateLimit(key, 1, 30).ok).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(rateLimit(key, 1, 30).ok).toBe(true);
  });
});

describe("request metadata helpers", () => {
  it("prefers the first x-forwarded-for address", () => {
    const request = new Request("http://example.com", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    expect(getClientIp(request)).toBe("1.2.3.4");
  });

  it("falls back to x-real-ip and unknown", () => {
    expect(
      getClientIp(new Request("http://example.com", { headers: { "x-real-ip": "9.9.9.9" } }))
    ).toBe("9.9.9.9");
    expect(getClientIp(new Request("http://example.com"))).toBe("unknown");
  });

  it("detects https from forwarded proto or URL", () => {
    expect(
      isHttpsRequest(
        new Request("http://example.com", { headers: { "x-forwarded-proto": "https" } })
      )
    ).toBe(true);
    expect(isHttpsRequest(new Request("https://example.com"))).toBe(true);
    expect(isHttpsRequest(new Request("http://example.com"))).toBe(false);
  });
});
