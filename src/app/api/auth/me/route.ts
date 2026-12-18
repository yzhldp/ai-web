import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { nicknameSchema } from "@/lib/validation";

/**
 * 获取当前登录用户信息
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return NextResponse.json({ user });
}

/**
 * 更新当前用户昵称
 */
export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const limited = rateLimit(`me:update:${user.id}`, 30, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const body = await readJsonBody(request, 8 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = nicknameSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "昵称格式不正确" },
      { status: 400 }
    );
  }
  const trimmed = parsed.data.nickname.trim();

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { nickname: trimmed || null },
    select: { id: true, username: true, nickname: true, avatar: true },
  });

  return NextResponse.json({ user: updated });
}
