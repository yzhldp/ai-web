/**
 * 出站模型地址安全校验（防 SSRF）
 *
 * 规则：
 * - 默认仅允许 HTTPS 公网地址；
 * - 拒绝带账号密码的 URL、本地 / 内网 / 链路本地 / 保留地址与常见内网域名；
 * - 域名会做 DNS 解析并检查全部 A/AAAA 记录，任一私有地址即拒绝；
 * - 如确需连接本地 Ollama 或内网服务，可显式设置 ALLOW_PRIVATE_PROVIDER_URLS=true。
 */

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const BLOCKED_HOST_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".home.arpa",
  ".lan",
  ".intranet",
];

export function allowPrivateProviderUrls() {
  const value = process.env.ALLOW_PRIVATE_PROVIDER_URLS;
  return value === "true" || value === "1";
}

function normalizeHost(address: string): string {
  let host = address.trim().toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) {
    host = host.slice(1, -1);
  }
  const zoneIndex = host.indexOf("%");
  if (zoneIndex !== -1) {
    host = host.slice(0, zoneIndex);
  }
  return host.replace(/\.$/, "");
}

/** 判断 IP 字面量是否属于内网 / 回环 / 链路本地 / 保留地址 */
export function isPrivateIp(address: string): boolean {
  const ip = normalizeHost(address);
  const family = isIP(ip);
  if (family === 0) return true;

  if (family === 4) {
    const parts = ip.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b, c] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // link-local / 云元数据
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && c === 100) return true;
    if (a === 203 && b === 0 && c === 113) return true;
    if (a >= 224) return true; // 组播与保留段
    return false;
  }

  // IPv6
  if (ip === "::" || ip === "::1") return true;
  if (ip.startsWith("::ffff:")) return isPrivateIp(ip.slice("::ffff:".length));
  if (/^fe[89ab][0-9a-f]?:/.test(ip)) return true; // fe80::/10 link-local
  if (/^f[cd][0-9a-f]{0,2}:/.test(ip)) return true; // fc00::/7 unique local
  if (/^ff[0-9a-f]{0,2}:/.test(ip)) return true; // multicast
  return false;
}

export type BaseUrlValidation =
  | { ok: true; url: URL }
  | { ok: false; error: string };

/** 仅做语法与 IP 字面量校验（不发 DNS 请求） */
export function validateBaseUrlSyntax(
  raw: string,
  options: { allowPrivate?: boolean } = {}
): BaseUrlValidation {
  const allowPrivate = options.allowPrivate ?? allowPrivateProviderUrls();
  const value = raw.trim();
  if (!value) return { ok: false, error: "Base URL 不能为空" };
  if (value.length > 300) return { ok: false, error: "Base URL 过长" };

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: "Base URL 不是合法的地址" };
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, error: "Base URL 仅支持 http:// 或 https:// 地址" };
  }
  if (url.username || url.password) {
    return { ok: false, error: "Base URL 不能包含账号或密码信息" };
  }
  if (url.protocol === "http:" && !allowPrivate) {
    return { ok: false, error: "Base URL 必须使用 HTTPS 地址" };
  }

  const host = normalizeHost(url.hostname);
  if (!host) return { ok: false, error: "Base URL 缺少主机名" };

  const blockedHost =
    host === "localhost" ||
    host === "metadata" ||
    host === "instance-data" ||
    host === "metadata.google.internal" ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  if (blockedHost && !allowPrivate) {
    return { ok: false, error: "Base URL 不允许指向本地或内网地址" };
  }

  if (isIP(host) !== 0 && isPrivateIp(host) && !allowPrivate) {
    return { ok: false, error: "Base URL 不允许指向本地或内网地址" };
  }

  return { ok: true, url };
}

/** 完整校验：语法 + DNS 解析 + 私网地址检查 */
export async function validateProviderBaseUrl(
  raw: string,
  options: { allowPrivate?: boolean } = {}
): Promise<BaseUrlValidation> {
  const allowPrivate = options.allowPrivate ?? allowPrivateProviderUrls();
  const syntax = validateBaseUrlSyntax(raw, { allowPrivate });
  if (!syntax.ok) return syntax;

  const host = normalizeHost(syntax.url.hostname);
  if (isIP(host) !== 0) {
    if (isPrivateIp(host) && !allowPrivate) {
      return { ok: false, error: "Base URL 不允许指向本地或内网地址" };
    }
    return syntax;
  }

  let addresses: { address: string; family: number }[];
  try {
    addresses = await Promise.race([
      lookup(host, { all: true, verbatim: true }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("DNS 超时")), 3000)
      ),
    ]);
  } catch {
    return { ok: false, error: "Base URL 域名无法解析，请检查地址是否正确" };
  }
  if (!addresses.length) {
    return { ok: false, error: "Base URL 域名无法解析，请检查地址是否正确" };
  }
  if (!allowPrivate && addresses.some((item) => isPrivateIp(item.address))) {
    return { ok: false, error: "Base URL 不允许解析到本地或内网地址" };
  }
  return syntax;
}

/**
 * 为 AI SDK 创建带 SSRF 防护的 fetch：
 * 每次请求前重新校验目标地址，并拒绝重定向。
 */
export function createGuardedFetch(options: {
  allowPrivate?: boolean;
} = {}): typeof fetch {
  const allowPrivate = options.allowPrivate ?? allowPrivateProviderUrls();
  const guarded = async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    const requestUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const checked = await validateProviderBaseUrl(requestUrl, { allowPrivate });
    if (!checked.ok) {
      throw new Error(`不允许访问该模型地址：${checked.error}`);
    }
    const response = await fetch(checked.url.toString(), {
      ...(init ?? {}),
      redirect: "manual",
    });
    if (response.status >= 300 && response.status < 400) {
      throw new Error("模型服务返回重定向，已拒绝以防止 SSRF");
    }
    return response;
  };
  return guarded as typeof fetch;
}
