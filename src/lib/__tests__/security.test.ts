import { describe, expect, it } from "vitest";
import {
  isPrivateIp,
  validateBaseUrlSyntax,
  validateProviderBaseUrl,
} from "@/lib/security/url-safety";
import { readJsonBody, rejectOversizedMultipart } from "@/lib/security/request";
import {
  loginSchema,
  nicknameSchema,
  planUpdateSchema,
  registerSchema,
} from "@/lib/validation";

describe("isPrivateIp", () => {
  it("识别内网、回环、链路本地与保留地址", () => {
    for (const ip of [
      "127.0.0.1",
      "10.0.0.8",
      "172.16.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fe80::1",
      "fc00::1",
      "::ffff:127.0.0.1",
    ]) {
      expect(isPrivateIp(ip)).toBe(true);
    }
  });

  it("允许公网地址", () => {
    expect(isPrivateIp("8.8.8.8")).toBe(false);
    expect(isPrivateIp("2606:4700:4700::1111")).toBe(false);
  });
});

describe("validateBaseUrlSyntax / validateProviderBaseUrl", () => {
  it("默认仅允许 HTTPS 公网地址", () => {
    expect(validateBaseUrlSyntax("https://api.example.com/v1").ok).toBe(true);
    expect(validateBaseUrlSyntax("http://api.example.com/v1").ok).toBe(false);
    expect(validateBaseUrlSyntax("https://127.0.0.1/v1").ok).toBe(false);
    expect(validateBaseUrlSyntax("https://localhost/v1").ok).toBe(false);
    expect(
      validateBaseUrlSyntax("https://user:pass@api.example.com/v1").ok
    ).toBe(false);
    expect(validateBaseUrlSyntax("file:///etc/passwd").ok).toBe(false);
  });

  it("显式允许时可连接本地服务", () => {
    expect(
      validateBaseUrlSyntax("http://127.0.0.1:11434/v1", { allowPrivate: true })
        .ok
    ).toBe(true);
  });

  it("拦截内网 IP 与元数据地址", async () => {
    await expect(validateProviderBaseUrl("https://169.254.169.254/latest")).resolves.toMatchObject({
      ok: false,
    });
    await expect(validateProviderBaseUrl("https://[::1]/v1")).resolves.toMatchObject({
      ok: false,
    });
    await expect(validateProviderBaseUrl("https://10.0.0.1/v1")).resolves.toMatchObject({
      ok: false,
    });
    await expect(validateProviderBaseUrl("https://8.8.8.8/v1")).resolves.toMatchObject({
      ok: true,
    });
  });
});

describe("readJsonBody", () => {
  it("解析合法 JSON", async () => {
    const request = new Request("http://example.com", {
      method: "POST",
      body: JSON.stringify({ hello: "world" }),
    });
    await expect(readJsonBody(request, 1024)).resolves.toEqual({
      ok: true,
      data: { hello: "world" },
    });
  });

  it("拒绝非法 JSON 与超大请求体", async () => {
    const bad = new Request("http://example.com", {
      method: "POST",
      body: "{bad json",
    });
    await expect(readJsonBody(bad, 1024)).resolves.toMatchObject({
      ok: false,
      status: 400,
    });

    const huge = new Request("http://example.com", {
      method: "POST",
      body: "x".repeat(2048),
    });
    await expect(readJsonBody(huge, 1024)).resolves.toMatchObject({
      ok: false,
      status: 413,
    });
  });
});

describe("rejectOversizedMultipart", () => {
  it("在解析表单前拒绝超限的 Content-Length", () => {
    const huge = new Request("http://example.com", {
      method: "POST",
      headers: { "content-length": String(9 * 1024 * 1024) },
    });
    expect(rejectOversizedMultipart(huge, 8 * 1024 * 1024)).toMatchObject({
      status: 413,
    });
  });

  it("允许正常体积与缺失 Content-Length 的请求", () => {
    const normal = new Request("http://example.com", {
      method: "POST",
      headers: { "content-length": String(1024) },
    });
    expect(rejectOversizedMultipart(normal, 8 * 1024 * 1024)).toBeNull();

    const noLength = new Request("http://example.com", { method: "POST" });
    expect(rejectOversizedMultipart(noLength, 8 * 1024 * 1024)).toBeNull();
  });
});

describe("认证输入校验", () => {
  it("限制登录字段类型与长度", () => {
    expect(loginSchema.safeParse({ username: "test", password: "test1234" }).success).toBe(true);
    expect(loginSchema.safeParse({ username: { a: 1 }, password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ username: "test", password: "x".repeat(201) }).success).toBe(false);
  });

  it("注册账号禁止空白与控制字符", () => {
    expect(registerSchema.safeParse({ username: "test user", password: "test1234" }).success).toBe(false);
    expect(registerSchema.safeParse({ username: "test\u0000", password: "test1234" }).success).toBe(false);
    expect(registerSchema.safeParse({ username: "test", password: "12345678" }).success).toBe(false);
    expect(registerSchema.safeParse({ username: "test", password: "test1234" }).success).toBe(true);
  });

  it("昵称限制长度与控制字符", () => {
    expect(nicknameSchema.safeParse({ nickname: "新昵称" }).success).toBe(true);
    expect(nicknameSchema.safeParse({ nickname: "x".repeat(21) }).success).toBe(false);
    expect(nicknameSchema.safeParse({ nickname: "bad\u0007name" }).success).toBe(false);
    expect(nicknameSchema.safeParse({ nickname: 123 }).success).toBe(false);
  });

  it("方案迭代更新支持修改痛点、需求与想法", () => {
    expect(
      planUpdateSchema.safeParse({
        painPoint: "新的痛点",
        demand: "新的需求",
        idea: "新的想法",
      }).success
    ).toBe(true);
    expect(
      planUpdateSchema.safeParse({ painPoint: "x".repeat(4001) }).success
    ).toBe(false);
    expect(
      planUpdateSchema.safeParse({ idea: "新的想法", content: "更新后的方案" })
        .success
    ).toBe(true);
  });
});
