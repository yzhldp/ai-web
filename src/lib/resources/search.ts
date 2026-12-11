/**
 * 用户资源库检索
 *
 * 资源上传时已抽取文本并切块；生成方案时按查询词覆盖率与词密度打分，
 * 与内置知识库结果合并后统一注入提示词，来源编号仍以 [n] 标注。
 */

import { prisma } from "@/lib/db";
import type { SourceRef } from "@/lib/agent/types";
import { scoreResourceChunks } from "./score";

export { scoreResourceChunks } from "./score";
export type { ResourceChunkLike } from "./score";

/** 从数据库读取当前用户的资源切块并检索 */
export async function searchUserResources(
  userId: string,
  query: string,
  options: { topK?: number; minScore?: number } = {}
): Promise<SourceRef[]> {
  const rows = await prisma.resourceChunk.findMany({
    where: { resource: { userId } },
    select: {
      id: true,
      resourceId: true,
      heading: true,
      content: true,
      resource: { select: { title: true } },
    },
    take: 500,
  });

  return scoreResourceChunks(
    query,
    rows.map((row) => ({
      id: row.id,
      resourceId: row.resourceId,
      resourceTitle: row.resource.title,
      heading: row.heading,
      content: row.content,
    })),
    options
  );
}
