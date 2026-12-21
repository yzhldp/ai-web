import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { serializeMaterial, serializeTask } from "@/lib/execution/serialize";
import type { ExecutionWorkspaceDetail } from "@/lib/execution/shared";

export const dynamic = "force-dynamic";

/** GET /api/execution/workspaces/[id] —— 工作区详情（任务、打卡检验、资料库） */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const workspace = await prisma.executionWorkspace.findFirst({
    where: { id, userId: user.id },
    include: {
      plan: {
        select: {
          id: true,
          mode: true,
          painPoint: true,
          demand: true,
          idea: true,
          updatedAt: true,
        },
      },
      tasks: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          checkins: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      },
      materials: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!workspace) {
    return NextResponse.json({ error: "工作区不存在或无权访问" }, { status: 404 });
  }

  const detail: ExecutionWorkspaceDetail = {
    id: workspace.id,
    planId: workspace.planId,
    title: workspace.title,
    mode: workspace.mode,
    createdAt: workspace.createdAt.toISOString(),
    updatedAt: workspace.updatedAt.toISOString(),
    plan: {
      id: workspace.plan.id,
      mode: workspace.plan.mode,
      painPoint: workspace.plan.painPoint,
      demand: workspace.plan.demand,
      idea: workspace.plan.idea,
      updatedAt: workspace.plan.updatedAt.toISOString(),
    },
    tasks: workspace.tasks.map(serializeTask),
    materials: workspace.materials.map(serializeMaterial),
  };

  return NextResponse.json({ workspace: detail });
}

/** DELETE /api/execution/workspaces/[id] —— 删除工作区（仅本人） */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const workspace = await prisma.executionWorkspace.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });
  if (!workspace) {
    return NextResponse.json({ error: "工作区不存在或无权访问" }, { status: 404 });
  }

  const limited = rateLimit(`execution:workspace:delete:${user.id}`, 10, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  await prisma.executionWorkspace.delete({ where: { id: workspace.id } });
  return NextResponse.json({ success: true });
}
