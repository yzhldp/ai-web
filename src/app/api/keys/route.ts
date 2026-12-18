import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { encryptSecret, maskSecret } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { getProviderCatalog, buildProviderWithKey } from "@/lib/ai/providers";
import { getUserApiKey, getUserKeySummaries } from "@/lib/ai/user-providers";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { validateProviderBaseUrl } from "@/lib/security/url-safety";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const saveSchema = z.object({
  provider: z.string().trim().min(1).max(40),
  /** 留空表示只更新 Base URL / 模型，保留已保存的密钥 */
  apiKey: z.string().trim().max(300, "API Key 长度过长").optional().default(""),
  baseURL: z
    .string()
    .trim()
    .max(300, "Base URL 过长")
    .refine(
      (value) => !value || /^https?:\/\//i.test(value),
      "Base URL 必须以 http:// 或 https:// 开头"
    )
    .optional()
    .default(""),
  model: z.string().trim().max(80, "模型名过长").optional().default(""),
  enabled: z.boolean().optional().default(true),
});

const toggleSchema = z.object({
  provider: z.string().trim().min(1).max(40),
  enabled: z.boolean(),
});

/** GET /api/keys —— 当前用户已保存的密钥摘要（永不返回明文） */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const [keys, catalog] = await Promise.all([
    getUserKeySummaries(user.id),
    Promise.resolve(getProviderCatalog()),
  ]);

  return NextResponse.json({
    keys,
    catalog: catalog.map((item) => ({
      ...item,
      helpUrl:
        item.id === "deepseek"
          ? "https://platform.deepseek.com/api_keys"
          : item.id === "zhipu"
            ? "https://open.bigmodel.cn/usercenter/apikeys"
            : item.id === "qwen"
              ? "https://bailian.console.aliyun.com/"
              : item.id === "moonshot"
                ? "https://platform.moonshot.cn/console/api-keys"
                : item.id === "doubao"
                  ? "https://console.volcengine.com/ark"
                  : null,
    })),
    encryptionReady: Boolean(
      process.env.API_KEY_ENCRYPTION_SECRET || process.env.JWT_SECRET
    ),
  });
}

/** POST /api/keys —— 保存或更新用户自己的 API Key（加密后入库） */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`keys:write:${user.id}`, 30, 60 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const body = await readJsonBody(request, 16 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = saveSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "参数不合法" },
      { status: 400 }
    );
  }

  const { provider, apiKey, baseURL, model, enabled } = parsed.data;
  if (provider === "custom" && (!baseURL || !model)) {
    return NextResponse.json(
      { error: "自定义 OpenAI 兼容服务必须填写 Base URL 和模型名称" },
      { status: 400 }
    );
  }
  if (baseURL) {
    const checkedUrl = await validateProviderBaseUrl(baseURL);
    if (!checkedUrl.ok) {
      return NextResponse.json({ error: checkedUrl.error }, { status: 400 });
    }
  }
  if (apiKey && apiKey.length < 8) {
    return NextResponse.json({ error: "API Key 长度过短" }, { status: 400 });
  }

  const existing = await getUserApiKey(user.id, provider);
  const effectiveKey = apiKey || existing?.apiKey || "";
  if (!effectiveKey) {
    return NextResponse.json({ error: "请填写 API Key" }, { status: 400 });
  }

  const built = buildProviderWithKey(provider, effectiveKey, { baseURL, model });
  if (!built) {
    return NextResponse.json(
      {
        error:
          "该供应商暂不可用：请检查供应商、Base URL 与模型名称；自定义服务需要完整的兼容地址",
      },
      { status: 400 }
    );
  }

  await prisma.userApiKey.upsert({
    where: { userId_provider: { userId: user.id, provider } },
    create: {
      userId: user.id,
      provider,
      encryptedKey: encryptSecret(effectiveKey),
      hint: maskSecret(effectiveKey),
      baseURL: baseURL || null,
      model: model || null,
      enabled,
    },
    update: {
      ...(apiKey
        ? { encryptedKey: encryptSecret(apiKey), hint: maskSecret(apiKey) }
        : {}),
      baseURL: baseURL || null,
      model: model || null,
      enabled,
    },
  });

  return NextResponse.json({
    ok: true,
    provider,
    hint: maskSecret(effectiveKey),
    model: built.model,
    message: "已加密保存，生成时会优先使用你的 Key",
  });
}

/** PATCH /api/keys —— 启用/停用已保存的 Key，不修改密钥本身 */
export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const body = await readJsonBody(request, 8 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = toggleSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "参数不合法" },
      { status: 400 }
    );
  }

  const result = await prisma.userApiKey.updateMany({
    where: { userId: user.id, provider: parsed.data.provider },
    data: { enabled: parsed.data.enabled },
  });
  if (result.count === 0) {
    return NextResponse.json({ error: "尚未保存该供应商的 Key" }, { status: 404 });
  }
  return NextResponse.json({
    ok: true,
    provider: parsed.data.provider,
    enabled: parsed.data.enabled,
  });
}

/** DELETE /api/keys?provider=deepseek —— 删除用户密钥，回退服务器配置 */
export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const provider = new URL(request.url).searchParams.get("provider")?.trim();
  if (!provider) {
    return NextResponse.json({ error: "缺少 provider 参数" }, { status: 400 });
  }

  await prisma.userApiKey.deleteMany({
    where: { userId: user.id, provider },
  });
  return NextResponse.json({ ok: true, provider });
}
