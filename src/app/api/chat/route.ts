import { streamText, convertToCoreMessages } from "ai";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  buildToolSystemPrompt,
  buildBusinessSystemPrompt,
  buildIterateSystemPrompt,
  buildAssistantSystemPrompt,
} from "@/lib/ai";
import { createProviderModel } from "@/lib/ai/providers";
import { resolveProvidersForUser } from "@/lib/ai/user-providers";
import { streamTextWithFailover } from "@/lib/ai/failover";
import { rateLimit } from "@/lib/rate-limit";
import { inspectInput, SAFETY_SYSTEM_SUFFIX, maskPII } from "@/lib/safety";
import { writeAudit } from "@/lib/audit";
import { readJsonBody } from "@/lib/security/request";
import { chatRequestSchema, formatZodError } from "@/lib/validation";

/** 允许流式输出最大时长（DeepSeek 推理可能较慢） */
export const maxDuration = 120;

/** 单次请求的输入上限，防止超长上下文放大成本 */
const MAX_MESSAGES_BYTES = 20000;

/** 单用户调用频次限制 */
const LIMIT_PER_MINUTE = 10;
const LIMIT_PER_DAY = 200;

function tooManyRequests(retryAfter: number) {
  return NextResponse.json(
    { error: "请求过于频繁，请稍后再试" },
    { status: 429, headers: { "Retry-After": String(retryAfter) } }
  );
}

/**
 * AI 统一代理接口
 * 通过服务端读取 DEEPSEEK_API_KEY，使用 Vercel AI SDK streamText 实现流式输出。
 *
 * 支持三种动作（action）：
 * - assistant：悬浮助手通用问答 + 路由指令识别
 * - generate ：根据痛点/需求/奇思妙想合成方案
 * - iterate  ：基于当前方案上下文迭代优化
 */
export async function POST(request: Request) {
  // 鉴权校验
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  // 频次限制：防止单个账号刷爆 AI 额度
  const perMinute = rateLimit(
    `chat:minute:${user.id}`,
    LIMIT_PER_MINUTE,
    60 * 1000
  );
  if (!perMinute.ok) {
    return tooManyRequests(perMinute.retryAfter);
  }
  const perDay = rateLimit(
    `chat:day:${user.id}`,
    LIMIT_PER_DAY,
    24 * 60 * 60 * 1000
  );
  if (!perDay.ok) {
    return tooManyRequests(perDay.retryAfter);
  }

  const body = await readJsonBody(request, 256 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = chatRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }
  const { messages, action, mode, context } = parsed.data;

  // 输入规模限制
  if (JSON.stringify(messages).length > MAX_MESSAGES_BYTES) {
    return NextResponse.json(
      { error: "输入内容过长，请精简后重试" },
      { status: 413 }
    );
  }

  // 根据动作与模式构建系统提示词（统一追加安全约束）
  let system: string;
  if (action === "generate") {
    system =
      mode === "tool" ? buildToolSystemPrompt() : buildBusinessSystemPrompt();
  } else if (action === "iterate") {
    system = buildIterateSystemPrompt(mode === "tool" ? "tool" : "business");
    if (context) {
      system += `\n\n以下是当前方案内容（作为迭代基础）：\n${context}`;
    }
  } else {
    system = buildAssistantSystemPrompt();
  }
  system += SAFETY_SYSTEM_SUFFIX;

  // 输入安全审查：违法违规内容直接拦截，疑似注入则标记并继续
  const userText = messages
    .filter((message: { role?: string }) => message.role === "user")
    .map((message: { content?: unknown }) =>
      typeof message.content === "string"
        ? message.content
        : Array.isArray(message.content)
          ? message.content
              .filter((part: { type?: string }) => part.type === "text")
              .map((part: { text?: string }) => part.text ?? "")
              .join(" ")
          : ""
    )
    .join("\n");

  const safety = inspectInput([userText]);
  if (!safety.allowed) {
    return NextResponse.json(
      { error: safety.reason, safetyFlags: safety.flags },
      { status: 400 }
    );
  }

  // 流式生成：服务器环境变量 + 用户自带 Key 合并后的供应商顺序
  const providers = await resolveProvidersForUser(user.id);
  const primary = providers[0];
  if (!primary) {
    return NextResponse.json(
      {
        error:
          "未配置可用的模型供应商，请在右下角 API Key 面板添加自己的密钥，或设置 DEEPSEEK_API_KEY 等环境变量",
      },
      { status: 503 }
    );
  }

  const coreMessages = convertToCoreMessages(
    messages as Parameters<typeof convertToCoreMessages>[0]
  );

  // 悬浮助手使用 useChat 的数据流协议，走主供应商
  if (action === "assistant") {
    const result = streamText({
      model: createProviderModel(primary),
      system,
      messages: coreMessages,
      onFinish: ({ usage }) => {
        void writeAudit({
          userId: user.id,
          action: "assistant",
          mode,
          success: true,
          safetyFlags: safety.flags,
          inputChars: userText.length,
          totalTokens: usage.totalTokens,
          provider: primary.id,
          model: primary.model,
          preview: maskPII(userText).slice(0, 120),
        });
      },
    });
    return result.toDataStreamResponse();
  }

  // 方案生成 / 迭代：纯文本流 + 自动故障转移
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const result = await streamTextWithFailover({
          system,
          messages: coreMessages,
          temperature: 0.7,
          timeoutMs: 120000,
          signal: request.signal,
          providers,
          onToken: (delta) => controller.enqueue(encoder.encode(delta)),
        });

        await writeAudit({
          userId: user.id,
          action: `chat.${action}`,
          mode,
          success: true,
          safetyFlags: safety.flags,
          inputChars: userText.length,
          totalTokens: result.usage.totalTokens,
          provider: result.provider.id,
          model: result.provider.model,
          fallbacks: result.attempts.filter((item) => !item.ok).length,
          preview: maskPII(userText).slice(0, 120),
        });
      } catch (error) {
        console.error("[chat] 生成失败", error);
        await writeAudit({
          userId: user.id,
          action: `chat.${action}`,
          mode,
          success: false,
          safetyFlags: safety.flags,
          inputChars: userText.length,
          preview: maskPII(userText).slice(0, 120),
        });
        try {
          controller.error(error);
        } catch {
          // 客户端可能已断开
        }
      } finally {
        try {
          controller.close();
        } catch {
          // 已关闭时忽略
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
