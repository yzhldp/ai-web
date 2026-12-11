import { describe, expect, it } from "vitest";
import { scoreResourceChunks } from "@/lib/resources/score";

const chunks = [
  {
    id: "r1#0",
    resourceId: "r1",
    resourceTitle: "校园创业计划",
    heading: "市场分析",
    content: "校园二手教材交易存在信息分散、价格不透明的问题，需要实名认证与课程检索。",
  },
  {
    id: "r2#0",
    resourceId: "r2",
    resourceTitle: "技术架构笔记",
    heading: "数据存储",
    content: "使用 PostgreSQL 存储订单与用户数据，Redis 做缓存与限流。",
  },
];

describe("resource chunk scoring", () => {
  it("ranks the relevant resource first", () => {
    const results = scoreResourceChunks("校园二手教材怎么解决信息分散", chunks, {
      topK: 2,
      minScore: 0,
    });
    expect(results[0].docTitle).toBe("校园创业计划");
    expect(results[0].sourceType).toBe("resource");
    expect(results[0].grounded).toBe(true);
    expect(results[0].score).toBeGreaterThan(0);
  });

  it("filters low-relevance chunks", () => {
    const results = scoreResourceChunks("红烧肉做法", chunks, {
      topK: 3,
      minScore: 0.5,
    });
    expect(results).toHaveLength(0);
  });

  it("returns empty for queries without meaningful tokens", () => {
    expect(scoreResourceChunks("的了吗", chunks)).toHaveLength(0);
  });
});
