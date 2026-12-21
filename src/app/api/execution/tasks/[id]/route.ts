import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

/** DELETE /api/execution/tasks/[id] —— 删除执行任务（仅所属工作区的用户） */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`execution:task:delete:${user.id}`, 60, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const task = await prisma.executionTask.findUnique({
    where: { id },
    include: { workspace: { select: { id: true, userId: true } } },
  });
  if (!task) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }
  if (task.workspace.userId !== user.id) {
    return NextResponse.json({ error: "无权限操作" }, { status: 403 });
  }

  await prisma.executionTask.delete({ where: { id: task.id } });
  await prisma.executionWorkspace.update({
    where: { id: task.workspace.id },
    data: { updatedAt: new Date() },
  });
  return NextResponse.json({ success: true });
}
