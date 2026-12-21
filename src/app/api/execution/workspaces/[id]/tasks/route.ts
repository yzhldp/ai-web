import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { formatZodError, executionTaskCreateSchema } from "@/lib/validation";
import { inspectInput } from "@/lib/safety";
import { serializeTask } from "@/lib/execution/serialize";
import { enrichExecutionTask } from "@/lib/execution/library";

/** POST /api/execution/workspaces/[id]/tasks —— 手动添加执行任务 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`execution:task:create:${user.id}`, 60, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const workspace = await prisma.executionWorkspace.findFirst({
    where: { id, userId: user.id },
    select: {
      id: true,
      materials: { select: { id: true, title: true, content: true, category: true } },
    },
  });
  if (!workspace) {
    return NextResponse.json({ error: "工作区不存在或无权访问" }, { status: 404 });
  }

  const body = await readJsonBody(request, 16 * 1024);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const parsed = executionTaskCreateSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  const safety = inspectInput([parsed.data.title, parsed.data.description, parsed.data.phase]);
  if (!safety.allowed) {
    return NextResponse.json(
      { error: safety.reason ?? "任务内容涉及不安全信息" },
      { status: 400 }
    );
  }

  try {
    const count = await prisma.executionTask.count({ where: { workspaceId: workspace.id } });
    const prepared = enrichExecutionTask(
      {
        title: parsed.data.title,
        description: parsed.data.description,
        phase: parsed.data.phase,
      },
      workspace.materials
    );
    const task = await prisma.executionTask.create({
      data: {
        workspaceId: workspace.id,
        title: prepared.title,
        description: prepared.description,
        phase: prepared.phase,
        tutorial: prepared.tutorial,
        steps: JSON.stringify(prepared.steps),
        materialRefs: JSON.stringify(prepared.materialRefs),
        sortOrder: count,
      },
    });
    await prisma.executionWorkspace.update({
      where: { id: workspace.id },
      data: { updatedAt: new Date() },
    });
    return NextResponse.json({ task: serializeTask(task) }, { status: 201 });
  } catch (error) {
    console.error("[execution] 添加任务失败", error);
    return NextResponse.json({ error: "添加任务失败，请稍后重试" }, { status: 500 });
  }
}
