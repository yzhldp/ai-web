import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sanitizeResourceMime } from "@/lib/resources/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/resources/[id]/file —— 仅资源所有者可预览/下载原始文件 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const resource = await prisma.resource.findFirst({
    where: { id: id, userId: user.id },
    select: { data: true, mimeType: true, fileName: true },
  });
  if (!resource) {
    return NextResponse.json({ error: "资源不存在" }, { status: 404 });
  }

  const bytes = new Uint8Array(resource.data);
  const safeMime = sanitizeResourceMime(resource.mimeType);
  const disposition = safeMime === "application/octet-stream" ? "attachment" : "inline";
  const headers: Record<string, string> = {
    "Content-Type": safeMime,
    "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(
      resource.fileName
    )}`,
    "Cache-Control": "private, max-age=60",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
  if (safeMime !== "application/pdf") {
    headers["Content-Security-Policy"] = "sandbox; default-src 'none'";
  }
  return new Response(bytes, { headers });
}
