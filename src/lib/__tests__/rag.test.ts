import { describe, expect, it } from "vitest";
import { getKnowledgeStats, searchKnowledge } from "@/lib/rag";
import { runRagEvaluation } from "@/lib/rag/evaluation";

describe("RAG hybrid retrieval", () => {
  it("builds the bundled knowledge index", () => {
    const stats = getKnowledgeStats();
    expect(stats.documents).toBeGreaterThanOrEqual(30);
    expect(stats.chunks).toBeGreaterThanOrEqual(60);
    expect(stats.dimensions).toBe(2048);
  });

  it("retrieves the expected document for a schedule query", () => {
    const results = searchKnowledge("小团队开发排期怎么估算", { topK: 6 });
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((item) => item.docId === "schedule-and-team")).toBe(true);
    expect(results[0].score).toBeGreaterThan(0);
  });

  it("supports category filtering and returns channel scores", () => {
    const results = searchKnowledge("RAG 检索增强", {
      topK: 4,
      category: "AI 架构",
    });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((item) => item.category === "AI 架构")).toBe(true);
    expect(typeof results[0].cosine).toBe("number");
    expect(typeof results[0].bm25).toBe("number");
  });

  it("covers 100 annotated cases across four query categories", () => {
    const summary = runRagEvaluation(6);
    expect(summary.caseCount).toBe(100);
    expect(summary.answerableCount).toBe(82);
    expect(summary.noAnswerCount).toBe(18);
  });

  it("produces stable multi-K metrics on the built-in eval set", () => {
    const summary = runRagEvaluation(6);
    expect(summary.recallAtK["6"]).toBeGreaterThanOrEqual(0.9);
    expect(summary.hitRateAtK["6"]).toBeGreaterThanOrEqual(0.95);
    expect(summary.mrr).toBeGreaterThanOrEqual(0.85);
    expect(summary.precisionAt6).toBeGreaterThan(0);
    expect(summary.ndcgAt6).toBeGreaterThanOrEqual(0.85);
  });

  it("refuses out-of-domain questions instead of forcing a citation", () => {
    const summary = runRagEvaluation(6);
    expect(summary.refusalAccuracy).toBeGreaterThanOrEqual(0.85);
    const offTopic = summary.cases.find((item) => item.category === "no-answer");
    expect(offTopic?.refused).toBe(true);
  });
});
