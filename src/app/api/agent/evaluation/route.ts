import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { AgentDecision, QualityReport } from "@/lib/agent/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseJSON<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function qualityScore(value: string | null): number | null {
  const quality = parseJSON<QualityReport>(value);
  if (!quality?.dimensions?.length) return null;
  const total = quality.dimensions.reduce((sum, item) => sum + item.score, 0);
  return Math.round(total / quality.dimensions.length);
}

/**
 * GET /api/agent/evaluation —— 当前用户 Agent 运行轨迹与自修订 A/B 评测汇总
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const limit = Math.min(
    Math.max(Number(searchParams.get("limit")) || 20, 1),
    50
  );

  const rows = await prisma.agentRun.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  let totalTokens = 0;
  let totalFallbacks = 0;
  let latencySum = 0;
  let scoredRuns = 0;
  let finalScoreSum = 0;
  let revisedRuns = 0;
  let pairCount = 0;
  let pairBeforeSum = 0;
  let pairAfterSum = 0;
  const complexityBreakdown: Record<string, number> = {
    low: 0,
    medium: 0,
    high: 0,
  };

  const items = rows.map((row) => {
    const decision = parseJSON<AgentDecision>(row.decision);
    const revision = parseJSON<{
      applied: boolean;
      reason: string;
      summary: string;
      critique: string[];
      changedSections: string[];
      beforeScore: number;
      afterScore: number;
    }>(row.revision);
    const tools = parseJSON<{ name: string; summary: string }[]>(row.tools) ?? [];
    const beforeScore =
      revision?.beforeScore ?? qualityScore(row.qualityBefore) ?? null;
    const afterScore = revision?.applied
      ? revision.afterScore ?? qualityScore(row.qualityAfter) ?? null
      : null;
    const finalScore = afterScore ?? beforeScore ?? null;

    totalTokens += row.totalTokens;
    totalFallbacks += row.fallbacks;
    latencySum += row.latencyMs;
    if (decision?.complexity && decision.complexity in complexityBreakdown) {
      complexityBreakdown[decision.complexity] += 1;
    }
    if (finalScore !== null) {
      scoredRuns += 1;
      finalScoreSum += finalScore;
    }
    if (revision?.applied) {
      revisedRuns += 1;
      if (beforeScore !== null && afterScore !== null) {
        pairCount += 1;
        pairBeforeSum += beforeScore;
        pairAfterSum += afterScore;
      }
    }

    return {
      id: row.id,
      mode: row.mode,
      action: row.action,
      inputPreview: row.inputPreview,
      provider: row.provider,
      model: row.model,
      fallbacks: row.fallbacks,
      latencyMs: row.latencyMs,
      totalTokens: row.totalTokens,
      sourcesCount: row.sourcesCount,
      toolsCount: tools.length,
      tools,
      decision,
      revision: revision
        ? {
            applied: revision.applied,
            reason: revision.reason,
            summary: revision.summary,
            critique: revision.critique ?? [],
            changedSections: revision.changedSections ?? [],
            beforeScore: revision.beforeScore,
            afterScore: revision.afterScore,
          }
        : null,
      scores: { before: beforeScore, after: afterScore, final: finalScore },
      createdAt: row.createdAt.toISOString(),
    };
  });

  const avgFinal = scoredRuns
    ? Math.round(finalScoreSum / scoredRuns)
    : null;
  const pairBefore = pairCount
    ? Number((pairBeforeSum / pairCount).toFixed(1))
    : null;
  const pairAfter = pairCount
    ? Number((pairAfterSum / pairCount).toFixed(1))
    : null;
  const avgDelta =
    pairBefore !== null && pairAfter !== null
      ? Number((pairAfter - pairBefore).toFixed(1))
      : null;

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    summary: {
      totalRuns: rows.length,
      revisedRuns,
      revisionRate: rows.length
        ? Math.round((revisedRuns / rows.length) * 100)
        : 0,
      gradedRuns: scoredRuns,
      avgFinalScore: avgFinal,
      pairCount,
      avgBeforeScore: pairBefore,
      avgAfterScore: pairAfter,
      avgDelta,
      avgLatencyMs: rows.length ? Math.round(latencySum / rows.length) : 0,
      totalTokens,
      totalFallbacks,
      complexityBreakdown,
    },
    runs: items.slice(0, limit),
  });
}
