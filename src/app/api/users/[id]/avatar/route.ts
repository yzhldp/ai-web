import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/users/[id]/avatar —— 读取用户头像图片
 * 仅登录用户可访问；无头像时返回 404，由前端回退到文字头像。
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const avatar = await prisma.userAvatar.findUnique({
    where: { userId: id },
    select: { mimeType: true, data: true },
  });
  if (!avatar) {
    return NextResponse.json(
      { error: "该用户尚未设置头像" },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const bytes = new Uint8Array(avatar.data);
  return new Response(bytes, {
    headers: {
      "Content-Type": avatar.mimeType,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
