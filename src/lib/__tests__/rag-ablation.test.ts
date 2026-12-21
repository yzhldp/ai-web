import { describe, expect, it } from "vitest";
import { runRagAblation } from "@/lib/rag/evaluation";
import { searchKnowledge } from "@/lib/rag/index";

describe("RAG retrieval ablation", () => {
  it("支持仅 BM25 与仅稀疏向量检索通道", () => {
    const hybrid = searchKnowledge("校园二手教材交易平台怎么做", { topK: 5 });
    const bm25 = searchKnowledge("校园二手教材交易平台怎么做", {
      topK: 5,
      mode: "bm25",
    });
    const vector = searchKnowledge("校园二手教材交易平台怎么做", {
      topK: 5,
      mode: "vector",
    });
    expect(hybrid.length).toBeGreaterThan(0);
    expect(bm25.length).toBeGreaterThan(0);
    expect(vector.length).toBeGreaterThan(0);
    expect(bm25[0]?.score).toBeLessThanOrEqual(1);
    expect(vector[0]?.score).toBeLessThanOrEqual(1);
  });

  it("在同一标注集上对比混合、BM25 与向量通道指标", () => {
    const ablation = runRagAblation();
    expect(ablation.caseCount).toBe(40);
    expect(ablation.strategies.map((item) => item.mode)).toEqual([
      "hybrid",
      "bm25",
      "vector",
    ]);
    for (const item of ablation.strategies) {
      expect(item.recallAt6).toBeGreaterThan(0.5);
      expect(item.mrr).toBeGreaterThan(0.5);
      expect(item.ndcgAt6).toBeGreaterThan(0.5);
      expect(item.avgLatencyMs).toBeGreaterThanOrEqual(0);
    }
    expect(
      ablation.strategies.some((item) => item.mode === ablation.bestStrategy)
    ).toBe(true);
  });
});
