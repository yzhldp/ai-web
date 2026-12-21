import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatZodError, planUpdateSchema } from "@/lib/validation";
import { canAccessPlan } from "@/lib/plan-access";
import { canMentorViewPlan } from "@/lib/course/access";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";

/**
 * GET /api/plans/[id] —— 获取方案详情（含评论列表）
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // 方案可能包含用户输入的业务信息，未登录不可读取
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const plan = await prisma.projectPlan.findUnique({
    where: { id: id },
    include: {
      user: { select: { id: true, username: true, nickname: true, avatar: true } },
      comments: {
        orderBy: { createdAt: "asc" },
        include: {
          user: { select: { id: true, username: true, nickname: true, avatar: true } },
        },
      },
    },
  });

  if (!plan) {
    return NextResponse.json({ error: "方案不存在" }, { status: 404 });
  }
  // 私有方案仅作者可读；公开方案允许其他登录用户浏览；课程导师可查看成员方案
  if (!canAccessPlan(plan, user.id)) {
    const isMentor = await canMentorViewPlan(user.id, plan.userId);
    if (!isMentor) {
      return NextResponse.json({ error: "无权限查看该方案" }, { status: 403 });
    }
  }

  return NextResponse.json({ plan });
}

/**
 * PATCH /api/plans/[id] —— 更新方案内容或公开状态（仅本人可操作）
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const plan = await prisma.projectPlan.findUnique({
    where: { id: id },
  });
  if (!plan) {
    return NextResponse.json({ error: "方案不存在" }, { status: 404 });
  }
  // 仅方案作者可修改
  if (plan.userId !== user.id) {
    return NextResponse.json({ error: "无权限操作" }, { status: 403 });
  }

  const limited = rateLimit(`plans:update:${user.id}`, 60, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const body = await readJsonBody(request, 512 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }

  const parsed = planUpdateSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  const {
    painPoint,
    demand,
    idea,
    content,
    analysis,
    sources,
    quality,
    diagram,
    imageInsight,
    visibility,
  } = parsed.data;

  // 内容迭代、输入素材修改与可见性切换至少提交一项
  if (
    content === undefined &&
    visibility === undefined &&
    painPoint === undefined &&
    demand === undefined &&
    idea === undefined
  ) {
    return NextResponse.json({ error: "缺少需要更新的内容" }, { status: 400 });
  }

  try {
    const updated = await prisma.projectPlan.update({
      where: { id: id },
      data: {
        ...(painPoint !== undefined ? { painPoint } : {}),
        ...(demand !== undefined ? { demand } : {}),
        ...(idea !== undefined ? { idea } : {}),
        ...(content !== undefined ? { content } : {}),
        ...(analysis !== undefined ? { analysis } : {}),
        ...(sources !== undefined ? { sources } : {}),
        ...(quality !== undefined ? { quality } : {}),
        ...(diagram !== undefined ? { diagram } : {}),
        ...(imageInsight !== undefined ? { imageInsight } : {}),
        ...(visibility !== undefined ? { visibility } : {}),
      },
      select: {
        id: true,
        content: true,
        visibility: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ plan: updated });
  } catch (error) {
    console.error("[plans] 更新方案失败", error);
    return NextResponse.json(
      { error: "方案更新失败，请稍后重试" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/plans/[id] —— 删除方案（仅本人可操作）
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const plan = await prisma.projectPlan.findUnique({
    where: { id: id },
  });
  if (!plan) {
    return NextResponse.json({ error: "方案不存在" }, { status: 404 });
  }
  if (plan.userId !== user.id) {
    return NextResponse.json({ error: "无权限操作" }, { status: 403 });
  }

  const limited = rateLimit(`plans:delete:${user.id}`, 30, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  await prisma.projectPlan.delete({ where: { id: id } });

  return NextResponse.json({ success: true });
}
