import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { inspectInput, maskPII } from "@/lib/safety";
import { generateTextWithFailover } from "@/lib/ai/failover";
import { resolveProvidersForUser } from "@/lib/ai/user-providers";
import { writeAudit } from "@/lib/audit";
import {
  analyzeImageDataUrl,
  hasVisionModel,
} from "@/lib/multimodal/vision";
import type { MultimodalInsight } from "@/lib/multimodal/insight";
import {
  buildImageContext,
  buildImageOfflineReply,
} from "@/lib/assistant-image";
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
export const maxDuration = 45;

/** 控制对话上下文成本：只保留最近 4 轮，每条截断为 300 字 */
const HISTORY_WINDOW = 4;
const HISTORY_ITEM_MAX_CHARS = 300;
/** 助手回答要求不超过 120 字，限制输出 token 避免冗长与额外成本 */
const ASSISTANT_MAX_TOKENS = 320;

const requestSchema = z
  .object({
    message: z
      .string()
      .trim()
      .max(2000, "消息不能超过 2000 字")
      .default(""),
    currentPath: z.string().trim().max(120).optional(),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().trim().min(1).max(2000),
        })
      )
      .max(8)
      .optional(),
    imageDataUrl: z
      .string()
      .max(4_000_000, "图片过大，请压缩后重试")
      .refine((value) => value.startsWith("data:image/"), "图片格式不正确")
      .nullable()
      .optional(),
  })
  .refine(
    (data) => data.message.length > 0 || Boolean(data.imageDataUrl),
    { message: "消息不能为空", path: ["message"] }
  );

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

  const body = await readJsonBody(request, 6 * 1024 * 1024);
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

  const userMessage =
    parsed.data.message || (parsed.data.imageDataUrl ? "请识别这张图片" : "");
  const safety = inspectInput([userMessage]);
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

  // 明确且无歧义的页面跳转不调用大模型，直接返回结构化导航以节省 Token 与延迟
  if (
    !parsed.data.imageDataUrl &&
    navIntent.explicit &&
    navIntent.route &&
    navIntent.ambiguous.length === 0
  ) {
    return NextResponse.json({
      reply: `已为你打开「${navIntent.route.label}」。${navIntent.route.hint ?? ""}`.trim(),
      offline: false,
      navigation: toNavigation(navIntent.route),
      imageUnderstood: false,
      historyUsed: history.length,
      fastPath: true,
    });
  }

  // 图片识别：未配置视觉模型或识别失败时给出明确可操作提示
  let imageInsight: MultimodalInsight | null = null;
  if (parsed.data.imageDataUrl) {
    if (!hasVisionModel()) {
      return NextResponse.json({
        reply:
          "当前服务未配置视觉模型，暂时无法识别图片。你可以先用文字描述图片内容，我会继续帮你解答。",
        offline: true,
        navigation: fallbackNavigation,
      });
    }
    try {
      imageInsight = await analyzeImageDataUrl(
        parsed.data.imageDataUrl,
        request.signal
      );
    } catch (error) {
      console.warn("[assistant] 图片识别失败:", error);
      return NextResponse.json({
        reply:
          "图片识别失败，请稍后重试，或换一张更清晰的图片；也可以直接用文字描述图片内容。",
        offline: true,
        navigation: fallbackNavigation,
      });
    }
    const imageSafety = inspectInput(
      [imageInsight.summary, ...imageInsight.ocrText].filter(Boolean)
    );
    if (!imageSafety.allowed) {
      return NextResponse.json({
        reply:
          "图片中的文字包含不安全内容，我无法分析这张图片，请更换图片或直接用文字描述。",
        offline: true,
        navigation: null,
      });
    }
  }

  const historyText = history
    .slice(-HISTORY_WINDOW)
    .map((item) => {
      const content =
        item.content.length > HISTORY_ITEM_MAX_CHARS
          ? `${item.content.slice(0, HISTORY_ITEM_MAX_CHARS)}…`
          : item.content;
      return `${item.role === "user" ? "用户" : "助手"}：${content}`;
    })
    .join("\n");
  const prompt = [
    historyText ? `最近对话：\n${historyText}` : "",
    currentRoute
      ? `用户当前页面：${currentRoute.label}（${currentRoute.path}）`
      : currentPath
        ? `用户当前页面路径：${currentPath}`
        : "",
    imageInsight ? buildImageContext(imageInsight) : "",
    `用户问题：${userMessage}`,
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
      timeoutMs: 30000,
      maxTokens: ASSISTANT_MAX_TOKENS,
      providers,
    });

    const parsedReply = parseAssistantReply(result.value);
    const navigation = parsedReply.navigation ?? fallbackNavigation;
    const reply = parsedReply.reply || OFFLINE_FALLBACK;

    await writeAudit({
      userId: user.id,
      action: "assistant",
      success: true,
      safetyFlags: [...safety.flags, ...(imageInsight ? ["image"] : [])],
      inputChars: userMessage.length,
      latencyMs: Date.now() - startedAt,
      totalTokens: result.usage.totalTokens,
      provider: result.provider.id,
      model: result.provider.model,
      fallbacks: result.attempts.filter((item) => !item.ok).length,
      preview: `${parsed.data.imageDataUrl ? "[图片] " : ""}${maskPII(
        userMessage
      ).slice(0, 120)}`,
    });

    return NextResponse.json({
      reply,
      offline: false,
      navigation,
      imageUnderstood: Boolean(imageInsight),
      historyUsed: history.length,
    });
  } catch (error) {
    // 未配置模型或调用失败时，返回离线提示而不是报错，保证助手仍可用
    console.warn("[assistant] AI 不可用，降级为离线问答:", error);
    return NextResponse.json({
      reply: imageInsight ? buildImageOfflineReply(imageInsight) : OFFLINE_FALLBACK,
      offline: true,
      navigation: fallbackNavigation,
      imageUnderstood: Boolean(imageInsight),
    });
  }
}
