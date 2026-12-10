import { describe, expect, it } from "vitest";
import { verifyCitations } from "@/lib/citation";
import type { SourceRef } from "@/lib/agent/types";

function source(overrides: Partial<SourceRef>): SourceRef {
  return {
    id: "doc#0-0",
    docId: "doc",
    docTitle: "测试文档",
    category: "测试",
    heading: "概述",
    content: "片段",
    score: 0.5,
    cosine: 0.5,
    bm25: 0.5,
    ...overrides,
  };
}

describe("citation verification", () => {
  it("counts markers and matches them to sources", () => {
    const report = verifyCitations(
      "先做需求分析[1]，再做技术选型[2]，最后复盘[1]。",
      [
        source({ grounded: true }),
        source({ docId: "doc2", docTitle: "技术选型", grounded: true }),
      ]
    );

    expect(report.markerCount).toBe(3);
    expect(report.citedSources).toBe(2);
    expect(report.groundedSources).toBe(2);
    expect(report.unmatchedIndexes).toEqual([]);
    expect(report.items[0].count).toBe(2);
  });

  it("flags out-of-range markers and ungrounded sources", () => {
    const report = verifyCitations("引用[1]与[3]", [
      source({ grounded: false }),
      source({ docId: "doc2", grounded: true }),
    ]);

    expect(report.unmatchedIndexes).toEqual([3]);
    expect(report.ungroundedIndexes).toEqual([1]);
    expect(report.items[0].grounded).toBe(false);
  });

  it("handles content without citations", () => {
    const report = verifyCitations("没有引用标记", [source({ grounded: true })]);
    expect(report.markerCount).toBe(0);
    expect(report.citedSources).toBe(0);
  });
});
