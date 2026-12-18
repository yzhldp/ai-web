import { describe, expect, it } from "vitest";
import { computeTrustReport } from "@/lib/trust";
import { splitCitationText } from "@/lib/citation";
import { parsePlanDraft } from "@/lib/plan-draft";
import type { QualityReport, SourceRef } from "@/lib/agent/types";

function makeQuality(score: number): QualityReport {
  return {
    dimensions: Array.from({ length: 5 }, (_, index) => ({
      name: `维度${index + 1}`,
      score,
      comment: "测试",
    })),
    suggestions: [],
    mermaid: "flowchart TD\n  A --> B",
  };
}

function makeSource(index: number, grounded = true): SourceRef {
  return {
    id: `source-${index}`,
    docId: `doc-${index}`,
    docTitle: `文档${index}`,
    category: "测试",
    heading: "要点",
    content: "来源内容",
    score: 0.9,
    cosine: 0.9,
    bm25: 0.9,
    grounded,
  };
}

describe("computeTrustReport", () => {
  it("完整引用 + 原文可回查 + 高质检分时达到高可信", () => {
    const report = computeTrustReport({
      content: "方案内容引用 [1] 与 [2]。",
      sources: [makeSource(1), makeSource(2)],
      quality: makeQuality(90),
    });
    expect(report.score).toBeGreaterThanOrEqual(85);
    expect(report.level).toBe("high");
    expect(report.citationCoverage).toBe(100);
    expect(report.groundingRate).toBe(100);
    expect(report.checks.every((check) => check.ok)).toBe(true);
  });

  it("缺少检索依据时可信度受限且不通过依据检查", () => {
    const report = computeTrustReport({
      content: "没有引用的方案内容。",
      sources: [],
      quality: makeQuality(95),
    });
    expect(report.level).not.toBe("high");
    expect(report.score).toBeLessThanOrEqual(65);
    expect(report.checks.find((check) => check.id === "sources")?.ok).toBe(false);
    expect(report.checks.find((check) => check.id === "citations")?.ok).toBe(false);
  });

  it("无效引用编号会降分并标记校验失败", () => {
    const report = computeTrustReport({
      content: "引用 [1] 与不存在的 [9]。",
      sources: [makeSource(1)],
      quality: makeQuality(90),
    });
    expect(report.invalidCitations).toBe(1);
    expect(report.level).not.toBe("high");
    expect(report.checks.find((check) => check.id === "citations")?.ok).toBe(false);
  });

  it("被引用但未回查原文时标记回查失败", () => {
    const report = computeTrustReport({
      content: "引用 [1] 的来源无法回查。",
      sources: [makeSource(1, false)],
      quality: makeQuality(88),
    });
    expect(report.groundingRate).toBe(0);
    expect(report.checks.find((check) => check.id === "grounding")?.ok).toBe(false);
  });

  it("缺少质检报告时最高为中等可信", () => {
    const report = computeTrustReport({
      content: "方案引用 [1]。",
      sources: [makeSource(1)],
      quality: null,
    });
    expect(report.qualityScore).toBeNull();
    expect(report.level).not.toBe("high");
    expect(report.checks.find((check) => check.id === "quality")?.ok).toBe(false);
  });
});

describe("splitCitationText", () => {
  it("拆分普通文本与引用标记", () => {
    expect(splitCitationText("前置[1]中间[12]结尾")).toEqual([
      { type: "text", text: "前置" },
      { type: "citation", text: "[1]", index: 1 },
      { type: "text", text: "中间" },
      { type: "citation", text: "[12]", index: 12 },
      { type: "text", text: "结尾" },
    ]);
  });

  it("没有引用时返回原文本", () => {
    expect(splitCitationText("纯文本内容")).toEqual([
      { type: "text", text: "纯文本内容" },
    ]);
  });
});

describe("parsePlanDraft", () => {
  it("解析合法的模板草稿", () => {
    expect(
      parsePlanDraft(
        JSON.stringify({
          mode: "tool",
          title: "模板",
          painPoint: "痛点",
          demand: "需求",
          idea: "想法",
        })
      )
    ).toEqual({
      mode: "tool",
      title: "模板",
      painPoint: "痛点",
      demand: "需求",
      idea: "想法",
    });
  });

  it("拒绝非法 JSON 或模式", () => {
    expect(parsePlanDraft(null)).toBeNull();
    expect(parsePlanDraft("not-json")).toBeNull();
    expect(parsePlanDraft(JSON.stringify({ mode: "other" }))).toBeNull();
  });
});
