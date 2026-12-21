import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { formatZodError, executionMaterialCreateSchema } from "@/lib/validation";
import { inspectInput } from "@/lib/safety";
import { serializeMaterial } from "@/lib/execution/serialize";

export const dynamic = "force-dynamic";

/** GET /api/execution/workspaces/[id]/materials —— 工作区资料库列表 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const workspace = await prisma.executionWorkspace.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });
  if (!workspace) {
    return NextResponse.json({ error: "工作区不存在或无权访问" }, { status: 404 });
  }

  const materials = await prisma.executionMaterial.findMany({
    where: { workspaceId: workspace.id },
    orderBy: { createdAt: "desc" },
  });
  const resourceIds = materials
    .map((material) => material.resourceId)
    .filter((resourceId): resourceId is string => Boolean(resourceId));
  const resources = resourceIds.length
    ? await prisma.resource.findMany({
        where: { id: { in: resourceIds }, userId: user.id },
        select: { id: true, kind: true, mimeType: true, fileName: true, size: true },
      })
    : [];
  const resourceMap = new Map(resources.map((resource) => [resource.id, resource]));
  return NextResponse.json({
    items: materials.map((material) =>
      serializeMaterial(
        material,
        material.resourceId ? resourceMap.get(material.resourceId) : undefined
      )
    ),
  });
}

/** POST /api/execution/workspaces/[id]/materials —— 新增学习资料或参考资源 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`execution:material:${user.id}`, 60, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const workspace = await prisma.executionWorkspace.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });
  if (!workspace) {
    return NextResponse.json({ error: "工作区不存在或无权访问" }, { status: 404 });
  }

  const body = await readJsonBody(request, 16 * 1024);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const parsed = executionMaterialCreateSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  const safety = inspectInput([parsed.data.title, parsed.data.content, parsed.data.url]);
  if (!safety.allowed) {
    return NextResponse.json(
      { error: safety.reason ?? "资料内容涉及不安全信息" },
      { status: 400 }
    );
  }

  try {
    const material = await prisma.executionMaterial.create({
      data: {
        workspaceId: workspace.id,
        title: parsed.data.title,
        category: parsed.data.category,
        url: parsed.data.url || null,
        content: parsed.data.content,
      },
    });
    await prisma.executionWorkspace.update({
      where: { id: workspace.id },
      data: { updatedAt: new Date() },
    });
    return NextResponse.json({ material: serializeMaterial(material) }, { status: 201 });
  } catch (error) {
    console.error("[execution] 新增资料失败", error);
    return NextResponse.json({ error: "新增资料失败，请稍后重试" }, { status: 500 });
  }
}
