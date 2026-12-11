/**
 * 资源切块打分（纯函数，可脱离数据库测试）
 */

import { tokenize } from "@/lib/rag";
import type { SourceRef } from "@/lib/agent/types";

export interface ResourceChunkLike {
  id: string;
  resourceId: string;
  resourceTitle: string;
  heading: string;
  content: string;
}

export function scoreResourceChunks(
  query: string,
  chunks: ResourceChunkLike[],
  options: { topK?: number; minScore?: number } = {}
): SourceRef[] {
  const { topK = 3, minScore = 0.16 } = options;
  const queryTokens = Array.from(new Set(tokenize(query))).slice(0, 40);
  if (!queryTokens.length) return [];

  return chunks
    .map((chunk) => {
      const contentTokens = new Set(tokenize(`${chunk.heading} ${chunk.content}`));
      const matched = queryTokens.filter((token) => contentTokens.has(token));
      const coverage = matched.length / queryTokens.length;
      const density = matched.length / Math.sqrt(contentTokens.size + 1);
      const score = Number(
        Math.min(1, coverage * 0.8 + Math.min(density * 0.3, 0.2)).toFixed(4)
      );

      const source: SourceRef = {
        id: chunk.id,
        docId: `resource:${chunk.resourceId}`,
        docTitle: chunk.resourceTitle,
        category: "我的资源",
        heading: chunk.heading,
        content: chunk.content,
        score,
        cosine: 0,
        bm25: score,
        matched: matched.slice(0, 6),
        grounded: true,
        sourceType: "resource",
        resourceId: chunk.resourceId,
      };
      return source;
    })
    .filter((source) => source.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
