import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { loadCourseDetail } from "@/lib/course/server";

export const dynamic = "force-dynamic";

/** GET /api/courses/[id] —— 课程详情与过程指标（教师看全部成员，学生只看自己） */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const result = await loadCourseDetail(id, user.id);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result.detail);
}

/** DELETE /api/courses/[id] —— 教师删除课程 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`courses:delete:${user.id}`, 20, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const course = await prisma.course.findUnique({
    where: { id },
    select: { id: true, ownerId: true },
  });
  if (!course) {
    return NextResponse.json({ error: "课程不存在" }, { status: 404 });
  }
  if (course.ownerId !== user.id) {
    return NextResponse.json({ error: "仅课程教师可删除课程" }, { status: 403 });
  }

  await prisma.course.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
