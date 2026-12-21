import { describe, expect, it } from "vitest";
import { diffLines } from "@/lib/diff";
import {
  averageQualityScore,
  buildAgentRevision,
  normalizeRevisionOutput,
  revisionMetadata,
  shouldTriggerRevision,
} from "@/lib/agent/revision";
import type { PlanAnalysis, QualityReport } from "@/lib/agent/types";

const quality: QualityReport = {
  dimensions: [
    { name: "需求覆盖度", score: 80, comment: "" },
    { name: "技术可行性", score: 82, comment: "" },
    { name: "落地可执行性", score: 78, comment: "" },
    { name: "创新性", score: 80, comment: "" },
    { name: "风险完整性", score: 80, comment: "" },
  ],
  suggestions: ["补充里程碑负责人"],
  mermaid: "flowchart TD\n  A --> B",
};

const analysis: PlanAnalysis = {
  summary: "测试方案",
  domain: "教育",
  targetUsers: ["学生"],
  painPoints: ["报名混乱"],
  keyFeatures: ["在线报名"],
  constraints: ["小团队"],
  keywords: ["校园", "报名"],
};

describe("Critic + Reviser 自修订", () => {
  it("平均分与触发条件判断正确", () => {
    expect(averageQualityScore(quality)).toBe(80);
    expect(shouldTriggerRevision(quality, true)).toBe(true);
    expect(shouldTriggerRevision(quality, false)).toBe(false);
    expect(shouldTriggerRevision(null, true)).toBe(false);
    expect(
      shouldTriggerRevision(
        { ...quality, dimensions: quality.dimensions.map((d) => ({ ...d, score: 95 })), suggestions: [] },
        true
      )
    ).toBe(false);
  });

  it("校验修订输出并过滤过短或未变化的内容", () => {
    const short = normalizeRevisionOutput(
      { decision: "revise", summary: "", critique: ["缺排期"], changedSections: ["排期"], content: "太短" },
      "初稿内容"
    );
    expect(short.applied).toBe(false);

    const pass = normalizeRevisionOutput(
      { decision: "pass", summary: "已达标", critique: [], changedSections: [], content: "" },
      "初稿内容"
    );
    expect(pass.applied).toBe(false);

    const revised = "修订后的完整方案内容".repeat(50);
    const ok = normalizeRevisionOutput(
      {
        decision: "revise",
        summary: "补充排期与风险",
        critique: ["排期不够具体"],
        changedSections: ["开发排期"],
        content: revised,
      },
      "初稿内容"
    );
    expect(ok.applied).toBe(true);
    expect(ok.revisedContent).toBe(revised);
    expect(ok.changedSections).toEqual(["开发排期"]);
  });

  it("复评未提升时自动保留初稿并生成元数据", () => {
    const normalized = {
      applied: true,
      reason: "已修订",
      summary: "补充排期",
      critique: ["排期不够具体"],
      changedSections: ["开发排期"],
      revisedContent: "修订稿",
    };
    const kept = buildAgentRevision({
      normalized,
      originalContent: "初稿",
      revisedContent: "修订稿",
      beforeScore: 85,
      afterScore: 82,
      beforeQuality: quality,
      afterQuality: { ...quality, dimensions: quality.dimensions.map((d) => ({ ...d, score: 82 })) },
      keptOriginal: true,
    });
    expect(kept.applied).toBe(false);
    expect(kept.revisedContent).toBe("初稿");
    expect(kept.afterScore).toBe(85);

    const accepted = buildAgentRevision({
      normalized,
      originalContent: "初稿",
      revisedContent: "修订稿",
      beforeScore: 82,
      afterScore: 91,
      beforeQuality: quality,
      afterQuality: { ...quality, dimensions: quality.dimensions.map((d) => ({ ...d, score: 91 })) },
    });
    expect(accepted.applied).toBe(true);
    expect(accepted.revisedContent).toBe("修订稿");
    const meta = revisionMetadata(accepted);
    expect(meta).toMatchObject({ applied: true, beforeScore: 82, afterScore: 91 });
    expect(meta).not.toHaveProperty("originalContent");
  });
});

describe("行级 Diff", () => {
  it("识别新增、删除与未变化行", () => {
    const diff = diffLines("## 标题\n第一段\n旧内容", "## 标题\n第一段\n新内容\n新增行");
    expect(diff).toEqual([
      { type: "same", text: "## 标题" },
      { type: "same", text: "第一段" },
      { type: "remove", text: "旧内容" },
      { type: "add", text: "新内容" },
      { type: "add", text: "新增行" },
    ]);
  });

  it("相同文本全部标记为 same", () => {
    const diff = diffLines("A\nB", "A\nB");
    expect(diff.every((item) => item.type === "same")).toBe(true);
    expect(diff).toHaveLength(2);
  });
});
