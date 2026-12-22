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
    const rerank = searchKnowledge("校园二手教材交易平台怎么做", {
      topK: 5,
      mode: "hybrid_rerank",
    });
    expect(hybrid.length).toBeGreaterThan(0);
    expect(bm25.length).toBeGreaterThan(0);
    expect(vector.length).toBeGreaterThan(0);
    expect(rerank.length).toBeGreaterThan(0);
    expect(bm25[0]?.score).toBeLessThanOrEqual(1);
    expect(vector[0]?.score).toBeLessThanOrEqual(1);
    expect(rerank[0]?.score).toBeLessThanOrEqual(1);
  });

  it("在同一标注集上对比混合、BM25、向量与特征重排通道指标", () => {
    const ablation = runRagAblation();
    expect(ablation.caseCount).toBe(82);
    expect(ablation.strategies.map((item) => item.mode)).toEqual([
      "hybrid",
      "bm25",
      "vector",
      "hybrid_rerank",
    ]);
    for (const item of ablation.strategies) {
      expect(item.recallAt6).toBeGreaterThan(0.5);
      expect(item.mrr).toBeGreaterThan(0.5);
      expect(item.ndcgAt6).toBeGreaterThan(0.5);
      expect(item.avgLatencyMs).toBeGreaterThanOrEqual(0);
    }
    const hybrid = ablation.strategies.find((item) => item.mode === "hybrid")!;
    const rerank = ablation.strategies.find((item) => item.mode === "hybrid_rerank")!;
    expect(rerank.recallAt6).toBeGreaterThanOrEqual(hybrid.recallAt6);
    expect(rerank.mrr).toBeGreaterThanOrEqual(hybrid.mrr);
    expect(ablation.bestStrategy).toBe("hybrid_rerank");
    expect(
      ablation.strategies.some((item) => item.mode === ablation.bestStrategy)
    ).toBe(true);
  });
});
