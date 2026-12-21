import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { formatZodError, courseJoinSchema } from "@/lib/validation";
import { normalizeInviteCode } from "@/lib/course/shared";

export const dynamic = "force-dynamic";

/** POST /api/courses/join —— 学生通过邀请码加入课程 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`courses:join:${user.id}`, 30, 60 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "加入课程过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const body = await readJsonBody(request, 8 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = courseJoinSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const inviteCode = normalizeInviteCode(parsed.data.inviteCode);
  if (inviteCode.length < 4) {
    return NextResponse.json({ error: "邀请码格式不正确" }, { status: 400 });
  }

  const course = await prisma.course.findUnique({
    where: { inviteCode },
    select: {
      id: true,
      name: true,
      description: true,
      ownerId: true,
      inviteCode: true,
      owner: {
        select: { id: true, username: true, nickname: true, avatar: true },
      },
      _count: { select: { members: true } },
    },
  });
  if (!course) {
    return NextResponse.json(
      { error: "邀请码无效，请确认后重试" },
      { status: 404 }
    );
  }
  if (course.ownerId === user.id) {
    return NextResponse.json(
      { error: "你是该课程教师，无需加入" },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.courseMember.findUnique({
      where: {
        courseId_userId: { courseId: course.id, userId: user.id },
      },
      select: { id: true },
    });
    let joined = false;
    if (!existing) {
      await prisma.courseMember.create({
        data: { courseId: course.id, userId: user.id, role: "student" },
      });
      joined = true;
    }

    return NextResponse.json(
      {
        joined,
        course: {
          id: course.id,
          name: course.name,
          description: course.description,
          inviteCode: course.inviteCode,
          owner: course.owner,
          role: "student",
          memberCount: course._count.members + (joined ? 1 : 0),
        },
      },
      { status: joined ? 201 : 200 }
    );
  } catch (error) {
    console.error("[courses] 加入课程失败", error);
    return NextResponse.json(
      { error: "加入课程失败，请稍后重试" },
      { status: 500 }
    );
  }
}
