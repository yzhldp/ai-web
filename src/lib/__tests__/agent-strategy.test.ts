import { describe, expect, it } from "vitest";
import {
  decideAgentStrategy,
  mergeSourceRefs,
  shouldExpandRetrieval,
} from "@/lib/agent/strategy";
import type { SourceRef } from "@/lib/agent/types";

const base = {
  mode: "tool" as const,
  painPoint: "社团活动报名靠群接龙，统计混乱",
  demand: "做一个在线报名与名额管理工具",
  idea: "支持导出名单与自动提醒",
  deep: true,
};

function source(id: string, score: number): SourceRef {
  return {
    id,
    docId: id,
    docTitle: `文档${id}`,
    category: "行业场景",
    heading: "要点",
    content: `内容 ${id}`,
    score,
    cosine: score,
    bm25: score,
  };
}

describe("Agent 自主决策器", () => {
  it("根据输入复杂度决定检索范围与复杂度分级", () => {
    const simple = decideAgentStrategy({ ...base, idea: "简单想法" });
    expect(simple.complexity).toBe("low");
    expect(simple.retrievalTopK).toBe(4);

    const complex = decideAgentStrategy({
      mode: "business",
      action: "iterate",
      painPoint: "校园二手教材交易平台".repeat(4),
      demand: "需要实名认证、支付与权限管理，支持多端小程序与竞品分析，预算和上线时间有限".repeat(2),
      idea: "结合 AI 大模型自动估价并生成商品描述，支持国际化与多租户审批工作流",
      context: "## 当前方案\n" + "历史方案内容".repeat(30),
      deep: true,
      hasImage: true,
      tavilyConfigured: true,
    });
    expect(complex.complexity).toBe("high");
    expect(complex.retrievalTopK).toBe(8);
    expect(complex.webSearchRequested).toBe(true);
    expect(complex.webSearchEnabled).toBe(true);
    expect(complex.toolPlan).toContain("web_search");
    expect(complex.reasons.some((reason) => reason.includes("联网"))).toBe(true);
  });

  it("检测到实时信息需求但未配置 Tavily 时降级并说明原因", () => {
    const decision = decideAgentStrategy({
      ...base,
      mode: "business",
      demand: "想了解竞品与市场价格，制定商业模式",
      tavilyConfigured: false,
    });
    expect(decision.webSearchRequested).toBe(true);
    expect(decision.webSearchEnabled).toBe(false);
    expect(decision.toolPlan).not.toContain("web_search");
    expect(decision.reasons.some((reason) => reason.includes("TAVILY_API_KEY"))).toBe(true);
  });

  it("快速模式仅保留基础策略且不规划工具", () => {
    const decision = decideAgentStrategy({ ...base, deep: false });
    expect(decision.strategy).toBe("fast");
    expect(decision.toolPlan).toEqual([]);
    expect(decision.webSearchEnabled).toBe(false);
  });
});

describe("Agent 自适应检索重规划", () => {
  it("召回不足或最高分偏低时触发二次检索", () => {
    expect(shouldExpandRetrieval([])).toBe(true);
    expect(shouldExpandRetrieval([source("a", 0.9)])).toBe(true);
    expect(shouldExpandRetrieval([source("a", 0.2), source("b", 0.1)])).toBe(true);
    expect(shouldExpandRetrieval([source("a", 0.6), source("b", 0.4)])).toBe(false);
  });

  it("合并首轮与扩展结果时去重并按得分排序取 Top N", () => {
    const merged = mergeSourceRefs(
      [source("a", 0.5), source("b", 0.3)],
      [source("a", 0.55), source("c", 0.8), source("d", 0.2)],
      3
    );
    expect(merged.map((item) => item.id)).toEqual(["c", "a", "b"]);
    expect(merged[1].score).toBe(0.55);
  });
});
