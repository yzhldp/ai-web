import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { formatZodError, executionMaterialUpdateSchema } from "@/lib/validation";
import { inspectInput } from "@/lib/safety";
import { serializeMaterial } from "@/lib/execution/serialize";

/** PATCH /api/execution/materials/[id] —— 更新工作区资料 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`execution:material:update:${user.id}`, 60, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const material = await prisma.executionMaterial.findUnique({
    where: { id },
    include: { workspace: { select: { userId: true } } },
  });
  if (!material) {
    return NextResponse.json({ error: "资料不存在" }, { status: 404 });
  }
  if (material.workspace.userId !== user.id) {
    return NextResponse.json({ error: "无权限操作" }, { status: 403 });
  }

  const body = await readJsonBody(request, 16 * 1024);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const parsed = executionMaterialUpdateSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  const { title, category, url, content } = parsed.data;
  if (
    title === undefined &&
    category === undefined &&
    url === undefined &&
    content === undefined
  ) {
    return NextResponse.json({ error: "缺少需要更新的内容" }, { status: 400 });
  }

  const safety = inspectInput([title ?? "", content ?? "", url ?? ""]);
  if (!safety.allowed) {
    return NextResponse.json(
      { error: safety.reason ?? "资料内容涉及不安全信息" },
      { status: 400 }
    );
  }

  try {
    const updated = await prisma.executionMaterial.update({
      where: { id: material.id },
      data: {
        ...(title !== undefined ? { title } : {}),
        ...(category !== undefined ? { category } : {}),
        ...(url !== undefined ? { url: url || null } : {}),
        ...(content !== undefined ? { content } : {}),
      },
    });
    return NextResponse.json({ material: serializeMaterial(updated) });
  } catch (error) {
    console.error("[execution] 更新资料失败", error);
    return NextResponse.json({ error: "更新资料失败，请稍后重试" }, { status: 500 });
  }
}

/** DELETE /api/execution/materials/[id] —— 删除工作区资料 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`execution:material:delete:${user.id}`, 60, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const material = await prisma.executionMaterial.findUnique({
    where: { id },
    include: { workspace: { select: { userId: true } } },
  });
  if (!material) {
    return NextResponse.json({ error: "资料不存在" }, { status: 404 });
  }
  if (material.workspace.userId !== user.id) {
    return NextResponse.json({ error: "无权限操作" }, { status: 403 });
  }

  await prisma.$transaction([
    prisma.executionMaterial.delete({ where: { id: material.id } }),
    ...(material.resourceId
      ? [
          prisma.resource.deleteMany({
            where: { id: material.resourceId, userId: user.id },
          }),
        ]
      : []),
  ]);
  return NextResponse.json({ success: true });
}
