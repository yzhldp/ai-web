import { NextResponse } from "next/server";
import { z } from "zod";
import { generateText } from "ai";
import { getCurrentUser } from "@/lib/auth";
import { buildProviderWithKey, createProviderModel } from "@/lib/ai/providers";
import { getUserApiKey } from "@/lib/ai/user-providers";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { validateProviderBaseUrl } from "@/lib/security/url-safety";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const testSchema = z.object({
  provider: z.string().trim().min(1).max(40),
});

/** POST /api/keys/test —— 用用户 Key 发起一次最小调用，验证是否可用 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`keys:test:${user.id}`, 10, 60 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "测试过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const body = await readJsonBody(request, 8 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = testSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "参数不合法" }, { status: 400 });
  }

  const record = await getUserApiKey(user.id, parsed.data.provider);
  if (!record) {
    return NextResponse.json(
      { error: "尚未保存该供应商的 API Key" },
      { status: 400 }
    );
  }
  if (record.baseURL) {
    const checkedUrl = await validateProviderBaseUrl(record.baseURL);
    if (!checkedUrl.ok) {
      return NextResponse.json({ error: checkedUrl.error }, { status: 400 });
    }
  }
  const provider = buildProviderWithKey(
    parsed.data.provider,
    record.apiKey,
    record
  );
  if (!provider) {
    return NextResponse.json({ error: "该供应商配置不完整" }, { status: 400 });
  }

  const startedAt = Date.now();
  try {
    const result = await generateText({
      model: createProviderModel(provider),
      prompt: "只回复两个字符：OK",
      temperature: 0,
      maxRetries: 0,
      maxTokens: 8,
      abortSignal: AbortSignal.timeout(15000),
    });
    return NextResponse.json({
      ok: true,
      provider: provider.id,
      model: provider.model,
      latencyMs: Date.now() - startedAt,
      preview: result.text.trim().slice(0, 40),
    });
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error))
      .replace(/\s+/g, " ")
      .slice(0, 160);
    return NextResponse.json({
      ok: false,
      provider: provider.id,
      latencyMs: Date.now() - startedAt,
      error: message || "调用失败，请检查 Key 与网络",
    });
  }
}
