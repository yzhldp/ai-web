import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { inspectInput } from "@/lib/safety";
import { readJsonBody } from "@/lib/security/request";
import { formatZodError, courseCreateSchema } from "@/lib/validation";
import { generateInviteCode } from "@/lib/course/shared";
import { listCoursesForUser } from "@/lib/course/server";

export const dynamic = "force-dynamic";

/** GET /api/courses —— 当前用户创建或加入的课程列表 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const courses = await listCoursesForUser(user.id);
  return NextResponse.json({ courses });
}

/** POST /api/courses —— 创建课程 / 导师班级并生成邀请码 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`courses:create:${user.id}`, 10, 60 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "创建课程过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const body = await readJsonBody(request, 8 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = courseCreateSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }
  const { name, description } = parsed.data;

  const safety = inspectInput([name, description]);
  if (!safety.allowed) {
    return NextResponse.json(
      { error: safety.reason ?? "课程信息涉及不安全内容" },
      { status: 400 }
    );
  }

  try {
    let inviteCode = "";
    for (let attempt = 0; attempt < 6 && !inviteCode; attempt += 1) {
      const candidate = generateInviteCode(6);
      const exists = await prisma.course.findUnique({
        where: { inviteCode: candidate },
        select: { id: true },
      });
      if (!exists) inviteCode = candidate;
    }
    if (!inviteCode) {
      return NextResponse.json(
        { error: "邀请码生成失败，请稍后重试" },
        { status: 500 }
      );
    }

    const created = await prisma.course.create({
      data: {
        name,
        description,
        inviteCode,
        ownerId: user.id,
      },
      include: {
        owner: {
          select: { id: true, username: true, nickname: true, avatar: true },
        },
        _count: { select: { members: true } },
      },
    });

    return NextResponse.json(
      {
        course: {
          id: created.id,
          name: created.name,
          description: created.description,
          inviteCode: created.inviteCode,
          owner: created.owner,
          role: "teacher",
          memberCount: created._count.members,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[courses] 创建课程失败", error);
    return NextResponse.json(
      { error: "创建课程失败，请稍后重试" },
      { status: 500 }
    );
  }
}
