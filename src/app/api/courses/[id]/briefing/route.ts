import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { resolveProvidersForUser } from "@/lib/ai/user-providers";
import { generateJSONWithFailover } from "@/lib/ai/failover";
import { loadCourseDetail } from "@/lib/course/server";
import {
  buildCourseBriefingPrompt,
  buildLocalCourseBriefing,
  courseBriefingSchema,
  normalizeCourseBriefing,
  type CourseBriefing,
} from "@/lib/course/briefing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/courses/[id]/briefing —— 生成课程导师简报（仅课程教师）
 * 优先调用多供应商模型生成结构化简报；未配置模型或调用失败时降级为本地规则简报。
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`courses:briefing:${user.id}`, 20, 60 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "生成导师简报过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const result = await loadCourseDetail(id, user.id);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  if (result.detail.course.role !== "teacher") {
    return NextResponse.json(
      { error: "仅课程教师可生成导师简报" },
      { status: 403 }
    );
  }

  const detail = result.detail;
  const fallback = buildLocalCourseBriefing(detail);
  let briefing: CourseBriefing = fallback;

  try {
    const providers = await resolveProvidersForUser(user.id);
    if (providers.length) {
      const generated = await generateJSONWithFailover({
        schema: courseBriefingSchema,
        temperature: 0.2,
        timeoutMs: 45000,
        providers,
        prompt: `${buildCourseBriefingPrompt(detail)}\n\n只输出一个 JSON 对象，不要输出解释或 Markdown 代码围栏。JSON 字段必须包含：overview（字符串）、highlights（字符串数组）、attention（字符串数组）、actions（字符串数组）。`,
      });
      briefing = normalizeCourseBriefing(generated.value, fallback, {
        provider: generated.provider.id,
        model: generated.provider.model,
      });
    }
  } catch (error) {
    console.warn("[courses] 生成 AI 导师简报失败，已降级为本地规则", error);
    briefing = fallback;
  }

  return NextResponse.json({
    briefing,
    degraded: briefing.source === "local",
  });
}
