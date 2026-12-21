import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { formatZodError, executionTaskGenerateSchema } from "@/lib/validation";
import { generateTasksForUser } from "@/lib/execution/runner";
import { serializeTask } from "@/lib/execution/serialize";

export const maxDuration = 60;

/** POST /api/execution/workspaces/[id]/tasks/generate —— AI 按方案拆解执行任务 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`execution:generate:${user.id}`, 10, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "生成过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const workspace = await prisma.executionWorkspace.findFirst({
    where: { id, userId: user.id },
    include: {
      plan: {
        select: {
          mode: true,
          painPoint: true,
          demand: true,
          idea: true,
          content: true,
        },
      },
      materials: { select: { id: true, title: true, content: true, category: true } },
      _count: { select: { tasks: true } },
    },
  });
  if (!workspace) {
    return NextResponse.json({ error: "工作区不存在或无权访问" }, { status: 404 });
  }

  const body = await readJsonBody(request, 8 * 1024);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const parsed = executionTaskGenerateSchema.safeParse(body.data ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  if (workspace._count.tasks > 0 && !parsed.data.replace) {
    return NextResponse.json(
      { error: "当前工作区已有任务，如需重新拆解请确认覆盖" },
      { status: 400 }
    );
  }

  try {
    const outcome = await generateTasksForUser(
      user.id,
      {
        mode: workspace.plan.mode,
        painPoint: workspace.plan.painPoint,
        demand: workspace.plan.demand,
        idea: workspace.plan.idea,
        content: workspace.plan.content,
      },
      workspace.materials
    );

    if (parsed.data.replace && workspace._count.tasks > 0) {
      await prisma.executionTask.deleteMany({ where: { workspaceId: workspace.id } });
    }

    const updated = await prisma.executionWorkspace.update({
      where: { id: workspace.id },
      data: {
        updatedAt: new Date(),
        tasks: {
          create: outcome.tasks.map((task, index) => ({
            title: task.title,
            description: task.description,
            phase: task.phase,
            tutorial: task.tutorial,
            steps: JSON.stringify(task.steps),
            materialRefs: JSON.stringify(task.materialRefs),
            sortOrder: index,
          })),
        },
      },
      include: {
        tasks: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      },
    });

    return NextResponse.json({
      tasks: updated.tasks.map((task) => serializeTask(task)),
      source: outcome.source,
      warning: outcome.warning,
    });
  } catch (error) {
    console.error("[execution] 拆解任务失败", error);
    return NextResponse.json({ error: "拆解任务失败，请稍后重试" }, { status: 500 });
  }
}
