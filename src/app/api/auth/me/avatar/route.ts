import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { rejectOversizedMultipart } from "@/lib/security/request";
import {
  MAX_AVATAR_BYTES,
  buildAvatarUrl,
  validateAvatarFile,
} from "@/lib/avatar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/me/avatar —— 上传并更换当前用户头像
 * 接收 multipart/form-data 中的 file 字段，校验后写入 UserAvatar 并更新头像地址。
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const limited = rateLimit(`avatar:upload:${user.id}`, 20, 10 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "头像更换过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  let form: FormData;
  const oversized = rejectOversizedMultipart(request, MAX_AVATAR_BYTES);
  if (oversized) {
    return NextResponse.json(
      { error: oversized.error },
      { status: oversized.status }
    );
  }
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "请使用 multipart/form-data 上传头像" },
      { status: 400 }
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "请选择要上传的图片" }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "头像文件为空" }, { status: 400 });
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return NextResponse.json(
      { error: `头像图片不能超过 ${Math.round(MAX_AVATAR_BYTES / 1024 / 1024)}MB` },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const checked = validateAvatarFile(new Uint8Array(buffer), file.type);
  if (!checked.ok) {
    return NextResponse.json({ error: checked.error }, { status: 400 });
  }

  const avatar = buildAvatarUrl(user.id);
  try {
    const [, updated] = await prisma.$transaction([
      prisma.userAvatar.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          mimeType: checked.mime,
          data: buffer,
        },
        update: {
          mimeType: checked.mime,
          data: buffer,
        },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { avatar },
        select: { id: true, username: true, nickname: true, avatar: true },
      }),
    ]);

    return NextResponse.json({ ok: true, user: updated, avatarUrl: avatar });
  } catch (error) {
    console.error("[avatar] 头像保存失败", error);
    return NextResponse.json({ error: "头像保存失败，请稍后重试" }, { status: 500 });
  }
}

/**
 * DELETE /api/auth/me/avatar —— 移除当前用户头像并恢复默认文字头像
 */
export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const [, updated] = await prisma.$transaction([
      prisma.userAvatar.deleteMany({ where: { userId: user.id } }),
      prisma.user.update({
        where: { id: user.id },
        data: { avatar: null },
        select: { id: true, username: true, nickname: true, avatar: true },
      }),
    ]);
    return NextResponse.json({ ok: true, user: updated });
  } catch (error) {
    console.error("[avatar] 头像移除失败", error);
    return NextResponse.json({ error: "移除头像失败，请稍后重试" }, { status: 500 });
  }
}
