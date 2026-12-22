import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { inspectInput, maskPII } from "@/lib/safety";
import { generateTextWithFailover } from "@/lib/ai/failover";
import { resolveProvidersForUser } from "@/lib/ai/user-providers";
import { writeAudit } from "@/lib/audit";
import {
  buildAssistantSystemPrompt,
  detectNavigationIntent,
  getAssistantRouteByPath,
  OFFLINE_FALLBACK,
  parseAssistantReply,
  type AssistantNavigation,
} from "@/lib/assistant-faq";
import { readJsonBody } from "@/lib/security/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const requestSchema = z.object({
  message: z.string().trim().min(1, "消息不能为空").max(500, "消息不能超过 500 字"),
  currentPath: z.string().trim().max(120).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(500),
      })
    )
    .max(8)
    .optional(),
});

function toNavigation(route: {
  id: AssistantNavigation["id"];
  path: string;
  label: string;
}): AssistantNavigation {
  return { id: route.id, path: route.path, label: route.label };
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`assistant:${user.id}`, 20, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "提问过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const body = await readJsonBody(request, 16 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }

  const parsed = requestSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "消息不合法" },
      { status: 400 }
    );
  }

  const safety = inspectInput([parsed.data.message]);
  if (!safety.allowed) {
    return NextResponse.json(
      {
        reply: "这个问题涉及不安全内容，我无法回答。你可以问我项目功能、使用步骤或页面跳转。",
        offline: true,
        navigation: null,
      },
      { status: 200 }
    );
  }

  const currentPath = parsed.data.currentPath ?? null;
  const currentRoute = getAssistantRouteByPath(currentPath);
  const history = parsed.data.history ?? [];
  // 服务端独立兜底：即使用户指令未被本地层命中，也能给出结构化导航
  const navIntent = detectNavigationIntent(parsed.data.message);
  const fallbackNavigation =
    navIntent.route && navIntent.ambiguous.length === 0
      ? toNavigation(navIntent.route)
      : null;

  const historyText = history
    .slice(-6)
    .map((item) => `${item.role === "user" ? "用户" : "助手"}：${item.content}`)
    .join("\n");
  const prompt = [
    historyText ? `最近对话：\n${historyText}` : "",
    currentRoute
      ? `用户当前页面：${currentRoute.label}（${currentRoute.path}）`
      : currentPath
        ? `用户当前页面路径：${currentPath}`
        : "",
    `用户问题：${parsed.data.message}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const startedAt = Date.now();
  try {
    const providers = await resolveProvidersForUser(user.id);
    const result = await generateTextWithFailover({
      system: buildAssistantSystemPrompt(currentPath),
      prompt,
      temperature: 0.2,
      timeoutMs: 25000,
      providers,
    });

    const parsedReply = parseAssistantReply(result.value);
    const navigation = parsedReply.navigation ?? fallbackNavigation;
    const reply = parsedReply.reply || OFFLINE_FALLBACK;

    await writeAudit({
      userId: user.id,
      action: "assistant",
      success: true,
      safetyFlags: safety.flags,
      inputChars: parsed.data.message.length,
      latencyMs: Date.now() - startedAt,
      totalTokens: result.usage.totalTokens,
      provider: result.provider.id,
      model: result.provider.model,
      fallbacks: result.attempts.filter((item) => !item.ok).length,
      preview: maskPII(parsed.data.message).slice(0, 120),
    });

    return NextResponse.json({
      reply,
      offline: false,
      navigation,
      historyUsed: history.length,
    });
  } catch (error) {
    // 未配置模型或调用失败时，返回离线提示而不是报错，保证助手仍可用
    console.warn("[assistant] AI 不可用，降级为离线问答:", error);
    return NextResponse.json({
      reply: OFFLINE_FALLBACK,
      offline: true,
      navigation: fallbackNavigation,
    });
  }
}
