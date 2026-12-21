import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { InitialPlanData } from "@/lib/agent/types";

/**
 * 读取当前用户指定模式的方案，供 /tool?plan=xxx、/business?plan=xxx 载入后继续迭代。
 * 只会返回属于当前用户且模式匹配的方案。
 */
export async function loadInitialPlan(
  mode: "tool" | "business",
  planId?: string
): Promise<InitialPlanData | null> {
  if (!planId) return null;
  const user = await getCurrentUser();
  if (!user) return null;

  const plan = await prisma.projectPlan.findFirst({
    where: { id: planId, userId: user.id, mode },
    select: {
      id: true,
      painPoint: true,
      demand: true,
      idea: true,
      content: true,
      analysis: true,
      sources: true,
      quality: true,
      diagram: true,
      imageInsight: true,
    },
  });

  return plan;
}
