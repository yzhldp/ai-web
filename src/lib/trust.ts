/**
 * 内容可信度评估（纯函数，前后端通用）
 *
 * 综合四个可验证维度：
 * - 五维方案质检均分（来自模型自评）
 * - 正文引用覆盖率（被引用来源 / 总来源）
 * - 原文可回查率（grounded 来源 / 总来源）
 * - 无效引用编号惩罚（引用不存在来源的编号）
 */

import type { QualityReport, SourceRef } from "./agent/types";
import { verifyCitations } from "./citation";

export type TrustLevel = "high" | "medium" | "low";

export type TrustCheckId = "citations" | "grounding" | "quality" | "sources";

export interface TrustCheck {
  id: TrustCheckId;
  ok: boolean;
}

export interface TrustReport {
  /** 是否具备引用或质检数据；旧方案 / 演示数据可能为 false */
  assessed: boolean;
  /** 综合可信度 0-100 */
  score: number;
  level: TrustLevel;
  /** 五维质检均分；无质检数据时为 null */
  qualityScore: number | null;
  /** 引用覆盖率 0-100 */
  citationCoverage: number;
  /** 原文回查率 0-100 */
  groundingRate: number;
  sourceCount: number;
  citedSources: number;
  groundedSources: number;
  markerCount: number;
  invalidCitations: number;
  checks: TrustCheck[];
}

export function computeQualityScore(quality: QualityReport | null): number | null {
  if (!quality || quality.dimensions.length === 0) return null;
  const total = quality.dimensions.reduce((sum, item) => sum + item.score, 0);
  return Math.round(total / quality.dimensions.length);
}

export function computeTrustReport(input: {
  content: string;
  sources: SourceRef[];
  quality: QualityReport | null;
}): TrustReport {
  const { content, sources, quality } = input;
  const citations = verifyCitations(content, sources);
  const qualityScore = computeQualityScore(quality);
  const sourceCount = citations.totalSources;
  const citedSources = citations.citedSources;
  const groundedSources = citations.groundedSources;
  const invalidCitations = citations.unmatchedIndexes.length;
  const ungroundedCited = citations.ungroundedIndexes.length;

  const citationCoverage =
    sourceCount > 0 ? Math.round((citedSources / sourceCount) * 100) : 0;
  const groundingRate =
    sourceCount > 0 ? Math.round((groundedSources / sourceCount) * 100) : 0;

  let raw: number;
  if (sourceCount > 0) {
    const qualityPart = qualityScore ?? 60;
    raw =
      qualityPart * 0.45 +
      citationCoverage * 0.35 +
      groundingRate * 0.2 -
      Math.min(25, invalidCitations * 10);
  } else {
    // 无检索依据时可信度上限受限，避免给出虚高评分
    raw = (qualityScore ?? 50) * 0.65;
  }
  // 缺少质检报告时最高只到中等可信
  if (qualityScore === null) raw = Math.min(raw, 74);

  const score = Math.max(0, Math.min(100, Math.round(raw)));
  const level: TrustLevel =
    score >= 85 && invalidCitations === 0 && groundedSources > 0
      ? "high"
      : score >= 65
        ? "medium"
        : "low";

  const checks: TrustCheck[] = [
    {
      id: "citations",
      ok: sourceCount > 0 && citedSources > 0 && invalidCitations === 0,
    },
    {
      id: "grounding",
      ok: sourceCount > 0 && groundedSources > 0 && ungroundedCited === 0,
    },
    {
      id: "quality",
      ok: qualityScore !== null && qualityScore >= 70,
    },
    {
      id: "sources",
      ok: sourceCount > 0,
    },
  ];

  return {
    assessed: sourceCount > 0 || qualityScore !== null,
    score,
    level,
    qualityScore,
    citationCoverage,
    groundingRate,
    sourceCount,
    citedSources,
    groundedSources,
    markerCount: citations.markerCount,
    invalidCitations,
    checks,
  };
}
