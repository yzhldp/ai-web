import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { runOfflineBenchmark } from "@/lib/evaluation/offline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/evaluation/offline —— 运行内置离线能力基准（安全 / 多模态 / Agent 决策） */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = rateLimit(`evaluation:offline:${user.id}`, 60, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "请求过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  return NextResponse.json(runOfflineBenchmark());
}
