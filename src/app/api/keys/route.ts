import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { encryptSecret, maskSecret } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { getProviderCatalog, buildProviderWithKey } from "@/lib/ai/providers";
import { getUserKeySummaries } from "@/lib/ai/user-providers";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const saveSchema = z.object({
  provider: z.string().trim().min(1).max(40),
  apiKey: z
    .string()
    .trim()
    .min(8, "API Key 长度过短")
    .max(300, "API Key 长度过长"),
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体不是合法的 JSON" }, { status: 400 });
  }
  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "参数不合法" },
      { status: 400 }
    );
  }

  const { provider, apiKey } = parsed.data;
  const built = buildProviderWithKey(provider, apiKey);
  if (!built) {
    return NextResponse.json(
      {
        error:
          "该供应商暂不可用：请确认供应商 ID 正确；custom / ollama 需要先在服务器环境变量中配置 Base URL",
      },
      { status: 400 }
    );
  }

  await prisma.userApiKey.upsert({
    where: { userId_provider: { userId: user.id, provider } },
    create: {
      userId: user.id,
      provider,
      encryptedKey: encryptSecret(apiKey),
      hint: maskSecret(apiKey),
    },
    update: {
      encryptedKey: encryptSecret(apiKey),
      hint: maskSecret(apiKey),
    },
  });

  return NextResponse.json({
    ok: true,
    provider,
    hint: maskSecret(apiKey),
    message: "已加密保存，生成时会优先使用你的 Key",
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
