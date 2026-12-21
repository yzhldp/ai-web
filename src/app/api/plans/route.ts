import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { formatZodError, planCreateSchema } from "@/lib/validation";

/**
 * GET /api/plans —— 获取当前用户的历史方案列表
 * 支持通过 mode 查询参数过滤（tool / business）
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode");

  const plans = await prisma.projectPlan.findMany({
    where: {
      userId: user.id,
      ...(mode === "tool" || mode === "business" ? { mode } : {}),
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      mode: true,
      painPoint: true,
      demand: true,
      idea: true,
      content: true,
      sources: true,
      quality: true,
      visibility: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({ plans });
}

/**
 * POST /api/plans —— 保存生成的方案
 * 自动关联当前登录用户与对应模式
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const limited = rateLimit(`plans:create:${user.id}`, 60, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "保存过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const body = await readJsonBody(request, 512 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }

  const parsed = planCreateSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }
  const {
    mode,
    painPoint,
    demand,
    idea,
    content,
    analysis,
    sources,
    quality,
    diagram,
    imageInsight,
    hasImage,
    visibility,
  } = parsed.data;

  try {
    const plan = await prisma.projectPlan.create({
      data: {
        userId: user.id,
        mode,
        painPoint,
        demand,
        idea,
        content,
        analysis: analysis ?? null,
        sources: sources ?? null,
        quality: quality ?? null,
        diagram: diagram ?? null,
        imageInsight: imageInsight ?? null,
        hasImage: hasImage ?? false,
        visibility,
      },
      select: {
        id: true,
        mode: true,
        painPoint: true,
        demand: true,
        idea: true,
        content: true,
        visibility: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ plan });
  } catch (error) {
    console.error("[plans] 保存方案失败", error);
    return NextResponse.json(
      { error: "方案保存失败，请稍后重试" },
      { status: 500 }
    );
  }
}
