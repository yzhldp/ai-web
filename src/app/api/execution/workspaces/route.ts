import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { executionWorkspaceCreateSchema, formatZodError } from "@/lib/validation";
import { deriveWorkspaceTitle } from "@/lib/execution/tasks";
import type { ExecutionWorkspaceSummary } from "@/lib/execution/shared";

export const dynamic = "force-dynamic";

/** GET /api/execution/workspaces —— 当前用户的执行工作区列表 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const rows = await prisma.executionWorkspace.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      tasks: { select: { status: true } },
      _count: { select: { materials: true } },
    },
  });

  const items: ExecutionWorkspaceSummary[] = rows.map((row) => ({
    id: row.id,
    planId: row.planId,
    title: row.title,
    mode: row.mode,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    taskCount: row.tasks.length,
    completedCount: row.tasks.filter((task) => task.status === "completed").length,
    materialCount: row._count.materials,
  }));

  return NextResponse.json({ items });
}

/** POST /api/execution/workspaces —— 为指定方案创建（或返回已有）执行工作区 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`execution:workspace:${user.id}`, 30, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const body = await readJsonBody(request, 8 * 1024);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const parsed = executionWorkspaceCreateSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  const plan = await prisma.projectPlan.findFirst({
    where: { id: parsed.data.planId, userId: user.id },
    select: { id: true, mode: true, painPoint: true, demand: true, idea: true, content: true },
  });
  if (!plan) {
    return NextResponse.json({ error: "方案不存在或无权访问" }, { status: 404 });
  }

  try {
    const existing = await prisma.executionWorkspace.findUnique({
      where: { planId: plan.id },
      select: { id: true, planId: true, title: true, mode: true },
    });
    if (existing) {
      return NextResponse.json({ workspace: existing, created: false });
    }

    const workspace = await prisma.executionWorkspace.create({
      data: {
        userId: user.id,
        planId: plan.id,
        title: deriveWorkspaceTitle(plan),
        mode: plan.mode,
      },
      select: { id: true, planId: true, title: true, mode: true },
    });
    return NextResponse.json({ workspace, created: true }, { status: 201 });
  } catch (error) {
    console.error("[execution] 创建执行工作区失败", error);
    return NextResponse.json({ error: "创建执行工作区失败，请稍后重试" }, { status: 500 });
  }
}
