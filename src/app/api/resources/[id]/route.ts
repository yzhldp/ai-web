import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** DELETE /api/resources/[id] —— 删除当前用户自己的资源 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const resource = await prisma.resource.findFirst({
    where: { id: id, userId: user.id },
    select: { id: true },
  });
  if (!resource) {
    return NextResponse.json({ error: "资源不存在" }, { status: 404 });
  }

  await prisma.resource.delete({ where: { id: resource.id } });
  return NextResponse.json({ ok: true, id: resource.id });
}
