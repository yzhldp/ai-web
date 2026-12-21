import { prisma } from "@/lib/db";

/**
 * 判断当前用户是否为方案作者的课程导师。
 * 用于允许课程教师查看成员方案详情，同时保持私有方案对无关用户不可见。
 */
export async function canMentorViewPlan(
  viewerId: string,
  planOwnerId: string
): Promise<boolean> {
  if (!viewerId || !planOwnerId || viewerId === planOwnerId) return false;
  const membership = await prisma.courseMember.findFirst({
    where: {
      userId: planOwnerId,
      course: { ownerId: viewerId },
    },
    select: { id: true },
  });
  return Boolean(membership);
}
