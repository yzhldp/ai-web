import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { runRagAblation, runRagEvaluation } from "@/lib/rag/evaluation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 评测集与语料在进程内固定，缓存 10 分钟避免重复请求重复消耗 CPU */
const CACHE_TTL_MS = 10 * 60 * 1000;
interface RagEvalPayload {
  generatedAt: string;
  note: string;
  [key: string]: unknown;
}
let cachedResult: { at: number; payload: RagEvalPayload } | null = null;

/**
 * POST /api/knowledge/evaluate —— 运行内置 RAG 标注集评测
 * 默认复用 10 分钟内缓存结果；传入 ?force=1 可强制重新计算。
 * 返回 Recall@K、HitRate、MRR、Precision@6、nDCG@6、拒答准确率与逐条检索结果。
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  // 评测需执行 100 条查询，限制频次避免 CPU 被占满
  const limited = rateLimit(`knowledge:eval:${user.id}`, 6, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "评测过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const force = new URL(request.url).searchParams.get("force") === "1";
  if (!force && cachedResult && Date.now() - cachedResult.at < CACHE_TTL_MS) {
    return NextResponse.json({ ...cachedResult.payload, cached: true });
  }

  const summary = runRagEvaluation(6);
  const ablation = runRagAblation();
  const payload: RagEvalPayload = {
    ...summary,
    ablation,
    generatedAt: new Date().toISOString(),
    note: "内置 100 条标注查询（单文档 40 / 多文档 20 / 同义改写 22 / 无答案 18），对比混合检索、单通道与特征重排；指标用于开发期对比检索策略，不代表线上真实分布。",
  };
  cachedResult = { at: Date.now(), payload };
  return NextResponse.json({ ...payload, cached: false });
}
