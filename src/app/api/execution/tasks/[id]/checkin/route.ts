import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { formatZodError, executionCheckinSchema } from "@/lib/validation";
import { inspectInput } from "@/lib/safety";
import { verifyTaskForUser } from "@/lib/execution/runner";
import { serializeCheckin } from "@/lib/execution/serialize";

export const maxDuration = 60;

/** POST /api/execution/tasks/[id]/checkin —— 任务打卡并由 AI 检验执行成果 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`execution:checkin:${user.id}`, 30, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "打卡过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const task = await prisma.executionTask.findUnique({
    where: { id },
    include: {
      workspace: {
        select: {
          id: true,
          userId: true,
          mode: true,
          plan: {
            select: {
              mode: true,
              painPoint: true,
              demand: true,
              idea: true,
              content: true,
            },
          },
        },
      },
    },
  });
  if (!task) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }
  if (task.workspace.userId !== user.id) {
    return NextResponse.json({ error: "无权限操作" }, { status: 403 });
  }

  const body = await readJsonBody(request, 32 * 1024);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const parsed = executionCheckinSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  const safety = inspectInput([parsed.data.note, parsed.data.evidenceUrl]);
  if (!safety.allowed) {
    return NextResponse.json(
      { error: safety.reason ?? "打卡内容涉及不安全信息" },
      { status: 400 }
    );
  }

  try {
    const plan = task.workspace.plan;
    const outcome = await verifyTaskForUser(user.id, {
      taskTitle: task.title,
      taskDescription: task.description,
      planContext: [plan.painPoint, plan.demand, plan.idea, plan.content]
        .filter(Boolean)
        .join("\n"),
      note: parsed.data.note,
      evidenceUrl: parsed.data.evidenceUrl || undefined,
      mode: plan.mode || task.workspace.mode,
    });

    const report = outcome.report;
    const status = report.passed ? "completed" : "needs_work";
    const [checkin] = await prisma.$transaction([
      prisma.executionCheckin.create({
        data: {
          taskId: task.id,
          note: parsed.data.note,
          evidenceUrl: parsed.data.evidenceUrl || null,
          score: report.score,
          passed: report.passed,
          summary: report.summary,
          strengths: JSON.stringify(report.strengths),
          suggestions: JSON.stringify(report.suggestions),
          source: outcome.source,
          provider: outcome.provider ?? null,
          model: outcome.model ?? null,
        },
      }),
      prisma.executionTask.update({
        where: { id: task.id },
        data: { status },
      }),
      prisma.executionWorkspace.update({
        where: { id: task.workspace.id },
        data: { updatedAt: new Date() },
      }),
    ]);

    return NextResponse.json({
      checkin: serializeCheckin(checkin),
      taskStatus: status,
      source: outcome.source,
      warning: outcome.warning,
    });
  } catch (error) {
    console.error("[execution] 打卡校验失败", error);
    return NextResponse.json({ error: "打卡提交失败，请稍后重试" }, { status: 500 });
  }
}
