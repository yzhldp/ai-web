import { describe, expect, it } from "vitest";
import {
  runMediaBenchmark,
  runMultimodalBenchmark,
  runOfflineBenchmark,
  runRevisionBenchmark,
  runSafetyBenchmark,
  runStrategyBenchmark,
} from "@/lib/evaluation/offline";

describe("offline AI benchmarks", () => {
  it("安全策略离线基准覆盖注入、违法拦截与 PII 脱敏", () => {
    const report = runSafetyBenchmark();
    expect(report.caseCount).toBeGreaterThanOrEqual(15);
    expect(report.injectionRecall).toBeGreaterThanOrEqual(0.8);
    expect(report.injectionPrecision).toBeGreaterThanOrEqual(0.8);
    expect(report.illegalBlockRate).toBe(1);
    // 「防诈骗宣传平台」等正当语境不应被误拦截
    expect(report.benignPassRate).toBe(1);
    expect(report.piiMaskRate).toBe(1);
  });

  it("多模态解析离线基准覆盖结构化与降级路径", () => {
    const report = runMultimodalBenchmark();
    expect(report.caseCount).toBeGreaterThanOrEqual(6);
    expect(report.structuredAccuracy).toBe(1);
    expect(report.fallbackAccuracy).toBe(1);
    expect(report.fieldCompleteness).toBe(1);
    expect(report.mermaidValidRate).toBe(1);
  });

  it("音视频素材离线基准覆盖抽帧、帧质量过滤、转写解析与上下文", () => {
    const report = runMediaBenchmark();
    expect(report.caseCount).toBeGreaterThanOrEqual(14);
    expect(report.videoSamplingAccuracy).toBe(1);
    expect(report.frameQualityAccuracy).toBe(1);
    expect(report.audioTranscriptAccuracy).toBe(1);
    expect(report.contextAccuracy).toBe(1);
    expect(report.cases.some((item) => item.name === "黑屏帧过滤")).toBe(true);
    expect(report.cases.some((item) => item.name === "低细节帧过滤")).toBe(true);
  });

  it("Agent 决策离线基准校验策略、复杂度、联网与迭代判断", () => {
    const report = runStrategyBenchmark();
    expect(report.caseCount).toBeGreaterThanOrEqual(5);
    expect(report.assertionAccuracy).toBe(1);
    expect(report.decisionConsistency).toBe(1);
    expect(report.adaptiveRetrievalAccuracy).toBe(1);
  });

  it("Critic 自修订离线基准校验触发、规范化与分数回退保护", () => {
    const report = runRevisionBenchmark();
    expect(report.caseCount).toBeGreaterThanOrEqual(9);
    expect(report.assertionAccuracy).toBe(1);
    expect(report.triggerAccuracy).toBe(1);
    expect(report.normalizationAccuracy).toBe(1);
    expect(report.guardAccuracy).toBe(1);
  });

  it("汇总离线基准报告带说明与时间", () => {
    const report = runOfflineBenchmark();
    expect(report.generatedAt).toBeTruthy();
    expect(report.safety).toBeTruthy();
    expect(report.multimodal).toBeTruthy();
    expect(report.media).toBeTruthy();
    expect(report.strategy).toBeTruthy();
    expect(report.revision).toBeTruthy();
    expect(report.note).toContain("离线");
  });
});
