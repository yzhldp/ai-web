import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { rejectOversizedMultipart } from "@/lib/security/request";
import { inspectInput } from "@/lib/safety";
import {
  MAX_RESOURCE_BYTES,
  chunkResourceText,
  detectResourceKind,
  extractResourceText,
  validateResourceUpload,
} from "@/lib/resources/ingest";
import { serializeMaterial } from "@/lib/execution/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** POST /api/execution/workspaces/[id]/materials/upload —— 上传文件到工作区资料库 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`execution:material:upload:${user.id}`, 20, 60 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "上传过于频繁，请稍后再试" },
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

  let form: FormData;
  const oversized = rejectOversizedMultipart(request, MAX_RESOURCE_BYTES);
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
      { error: "请使用 multipart/form-data 上传文件" },
      { status: 400 }
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "请选择要上传的文件" }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "文件为空" }, { status: 400 });
  }
  if (file.size > MAX_RESOURCE_BYTES) {
    return NextResponse.json(
      { error: `文件不能超过 ${Math.round(MAX_RESOURCE_BYTES / 1024 / 1024)}MB` },
      { status: 400 }
    );
  }

  const kind = detectResourceKind(file.name, file.type);
  if (!kind) {
    return NextResponse.json(
      {
        error:
          "暂不支持该格式，可上传 PDF、DOCX、TXT、Markdown、CSV、JSON 或图片（PNG/JPG/WEBP/GIF）",
      },
      { status: 400 }
    );
  }

  const title =
    String(form.get("title") ?? "").trim().slice(0, 120) ||
    file.name.replace(/\.[^.]+$/, "").slice(0, 120);
  const content = String(form.get("description") ?? "").trim().slice(0, 2000);
  const rawCategory = String(form.get("category") ?? "");
  const category = rawCategory === "resource" ? "resource" : "learning";

  const safety = inspectInput([title, content]);
  if (!safety.allowed) {
    return NextResponse.json(
      { error: safety.reason ?? "资料内容涉及不安全信息" },
      { status: 400 }
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const checked = validateResourceUpload({
      fileName: file.name,
      declaredMime: file.type,
      buffer,
    });
    if (!checked.ok) {
      return NextResponse.json({ error: checked.error }, { status: 400 });
    }

    const safeFileName = file.name.replace(/[\\/]/g, "_").slice(0, 200);
    const extracted = await extractResourceText({
      kind: checked.kind,
      buffer,
      fileName: safeFileName,
      title,
      description: content,
    });
    const chunks = chunkResourceText(extracted.text);
    const safeChunks = chunks.length
      ? chunks
      : [{ heading: title, content: extracted.text || `${title}\n${content}` }];

    const result = await prisma.$transaction(async (tx) => {
      const resource = await tx.resource.create({
        data: {
          userId: user.id,
          title,
          description: content,
          kind: checked.kind,
          mimeType: checked.mimeType,
          fileName: safeFileName,
          size: file.size,
          data: buffer,
          text: extracted.text,
          chunks: {
            create: safeChunks.map((chunk, index) => ({
              heading: chunk.heading,
              content: chunk.content,
              order: index,
            })),
          },
        },
      });
      const material = await tx.executionMaterial.create({
        data: {
          workspaceId: workspace.id,
          title,
          category,
          content,
          resourceId: resource.id,
        },
      });
      await tx.executionWorkspace.update({
        where: { id: workspace.id },
        data: { updatedAt: new Date() },
      });
      return { resource, material };
    });

    return NextResponse.json(
      {
        material: serializeMaterial(result.material, result.resource),
        chunks: safeChunks.length,
        textChars: extracted.text.length,
        warning: extracted.warning,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[execution] 上传资料失败", error);
    return NextResponse.json(
      { error: "文件解析失败，请确认文件未损坏或换一种格式重试" },
      { status: 400 }
    );
  }
}
