import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { rejectOversizedMultipart } from "@/lib/security/request";
import {
  MAX_RESOURCE_BYTES,
  chunkResourceText,
  detectResourceKind,
  extractResourceText,
  validateResourceUpload,
} from "@/lib/resources/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/resources —— 当前用户资源列表（不返回文件二进制） */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q")?.trim() ?? "").slice(0, 100);
  const rawKind = searchParams.get("kind")?.trim() ?? "";
  const kind = ["pdf", "docx", "text", "image"].includes(rawKind)
    ? rawKind
    : "";

  const rows = await prisma.resource.findMany({
    where: {
      userId: user.id,
      ...(kind ? { kind } : {}),
      ...(query
        ? {
            OR: [
              { title: { contains: query } },
              { description: { contains: query } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      description: true,
      kind: true,
      mimeType: true,
      fileName: true,
      size: true,
      text: true,
      createdAt: true,
      _count: { select: { chunks: true } },
    },
  });

  return NextResponse.json({
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      kind: row.kind,
      mimeType: row.mimeType,
      fileName: row.fileName,
      size: row.size,
      preview: row.text.slice(0, 180),
      textChars: row.text.length,
      chunks: row._count.chunks,
      createdAt: row.createdAt,
    })),
    total: rows.length,
  });
}

/** POST /api/resources —— 上传 PDF / DOCX / 文本 / 图片并抽取可检索文本 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`resources:upload:${user.id}`, 20, 60 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "上传过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  let form: FormData;
  // 先按 Content-Length 拒绝超大请求，避免 formData() 读满内存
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
  const description = String(form.get("description") ?? "").trim().slice(0, 500);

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
      description,
    });
    const chunks = chunkResourceText(extracted.text);
    const safeChunks = chunks.length
      ? chunks
      : [{ heading: title, content: extracted.text || `${title}\n${description}` }];

    const created = await prisma.resource.create({
      data: {
        userId: user.id,
        title,
        description,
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
      select: { id: true, title: true, kind: true, createdAt: true },
    });

    return NextResponse.json({
      ok: true,
      resource: created,
      chunks: safeChunks.length,
      textChars: extracted.text.length,
      warning: extracted.warning,
    });
  } catch (error) {
    console.error("[resources] 上传解析失败", error);
    return NextResponse.json(
      { error: "文件解析失败，请确认文件未损坏或换一种格式重试" },
      { status: 400 }
    );
  }
}
