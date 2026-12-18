import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getKnowledgeStats, searchKnowledge } from "@/lib/rag";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { knowledgeQuerySchema, formatZodError } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/knowledge —— 知识库元信息（文档、切块、分类、向量维度） */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  return NextResponse.json(getKnowledgeStats());
}

/** POST /api/knowledge —— 混合检索调试接口，展示每条召回的通道得分 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`knowledge:search:${user.id}`, 60, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "检索过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const body = await readJsonBody(request, 16 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }

  const parsed = knowledgeQuerySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  const { query, topK, category } = parsed.data;
  const results = searchKnowledge(query, { topK, category });

  return NextResponse.json({
    query,
    strategy: "hybrid: bm25(0.4) + sparse-vector-cosine(0.6)",
    count: results.length,
    results,
  });
}
