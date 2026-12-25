/**
 * 极简内存限流器（固定窗口）
 * 适用于单实例部署；多副本场景应替换为 Redis 等共享存储。
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/** 超过该数量时清理过期键，仍超限则淘汰最早写入的键，避免内存无限增长 */
const MAX_KEYS = 5000;
const MAX_KEY_LENGTH = 200;

function sweep(now: number) {
  if (buckets.size < MAX_KEYS) return;
  buckets.forEach((bucket, key) => {
    if (bucket.resetAt <= now) buckets.delete(key);
  });
  if (buckets.size >= MAX_KEYS) {
    // Map 按插入顺序迭代：淘汰最旧的键，保证新请求仍可被记录
    const overflow = buckets.size - MAX_KEYS + 1;
    let removed = 0;
    for (const key of buckets.keys()) {
      if (removed >= overflow) break;
      buckets.delete(key);
      removed += 1;
    }
  }
}

/**
 * 消耗一次配额
 * @param key 限流维度（如 chat:minute:用户ID）
 * @param max 窗口内最大次数
 * @param windowMs 窗口长度（毫秒）
 */
export function rateLimit(rawKey: string, max: number, windowMs: number) {
  const now = Date.now();
  const key = rawKey.slice(0, MAX_KEY_LENGTH);
  sweep(now);

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: max - 1, retryAfter: 0 };
  }

  if (bucket.count >= max) {
    return {
      ok: false,
      remaining: 0,
      retryAfter: Math.ceil((bucket.resetAt - now) / 1000),
    };
  }

  bucket.count += 1;
  return { ok: true, remaining: max - bucket.count, retryAfter: 0 };
}

function normalizeIp(value: string | null): string {
  if (!value) return "";
  const first = value.split(",")[0]?.trim() ?? "";
  if (!first || first.length > 64) return "";
  // 仅接受 IPv4 / IPv6 字符，过滤异常头部值
  return /^[0-9a-fA-F:.]+$/.test(first) ? first : "";
}

/**
 * 取客户端 IP
 *
 * 优先使用反向代理写入的 x-real-ip；否则取 x-forwarded-for 的最后一跳。
 * 最后一跳由可信代理追加，左侧的链路值可被客户端伪造，不能作为限流依据。
 */
export function getClientIp(request: Request) {
  const realIp = normalizeIp(request.headers.get("x-real-ip"));
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((item) => normalizeIp(item))
      .filter(Boolean);
    if (hops.length) return hops[hops.length - 1];
  }

  return "unknown";
}

/** 判断请求是否经由 HTTPS 到达 */
export function isHttpsRequest(request: Request) {
  const proto =
    request.headers.get("x-forwarded-proto") ??
    new URL(request.url).protocol.replace(":", "");
  return proto === "https";
}
