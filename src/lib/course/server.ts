import { prisma } from "@/lib/db";
import { buildCourseAggregate, buildMemberMetrics } from "./metrics";
import type { CourseDetail, CourseSummary } from "./shared";

const COURSE_OWNER_SELECT = {
  id: true,
  username: true,
  nickname: true,
  avatar: true,
} as const;

/** 当前用户创建或加入的课程列表 */
export async function listCoursesForUser(
  userId: string
): Promise<CourseSummary[]> {
  const [owned, memberships] = await Promise.all([
    prisma.course.findMany({
      where: { ownerId: userId },
      orderBy: { updatedAt: "desc" },
      include: {
        owner: { select: COURSE_OWNER_SELECT },
        _count: { select: { members: true } },
      },
    }),
    prisma.courseMember.findMany({
      where: { userId },
      orderBy: { joinedAt: "desc" },
      include: {
        course: {
          include: {
            owner: { select: COURSE_OWNER_SELECT },
            _count: { select: { members: true } },
          },
        },
      },
    }),
  ]);

  const items: CourseSummary[] = [
    ...owned.map((course) => ({
      id: course.id,
      name: course.name,
      description: course.description,
      inviteCode: course.inviteCode,
      owner: course.owner,
      role: "teacher" as const,
      memberCount: course._count.members,
      createdAt: course.createdAt.toISOString(),
      updatedAt: course.updatedAt.toISOString(),
    })),
    ...memberships
      .filter((membership) => membership.course.ownerId !== userId)
      .map((membership) => ({
        id: membership.course.id,
        name: membership.course.name,
        description: membership.course.description,
        inviteCode: membership.course.inviteCode,
        owner: membership.course.owner,
        role: "student" as const,
        memberCount: membership.course._count.members,
        createdAt: membership.course.createdAt.toISOString(),
        updatedAt: membership.course.updatedAt.toISOString(),
      })),
  ];

  return items.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export type CourseDetailResult =
  | { ok: true; detail: CourseDetail }
  | { ok: false; status: number; error: string };

/**
 * 读取课程详情与过程指标：
 * - 教师可见全部成员方案、任务完成率与平均 AI 检验分；
 * - 学生仅可见自己的过程数据，不暴露其他成员方案。
 */
export async function loadCourseDetail(
  courseId: string,
  viewerId: string
): Promise<CourseDetailResult> {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      owner: { select: COURSE_OWNER_SELECT },
      members: {
        orderBy: { joinedAt: "asc" },
        include: { user: { select: COURSE_OWNER_SELECT } },
      },
    },
  });
  if (!course) return { ok: false, status: 404, error: "课程不存在" };

  const isTeacher = course.ownerId === viewerId;
  const isMember = course.members.some((item) => item.userId === viewerId);
  if (!isTeacher && !isMember) {
    return { ok: false, status: 403, error: "无权限查看该课程" };
  }

  const summaryBase = {
    id: course.id,
    name: course.name,
    description: course.description,
    inviteCode: course.inviteCode,
    owner: course.owner,
    memberCount: course.members.length,
    createdAt: course.createdAt.toISOString(),
    updatedAt: course.updatedAt.toISOString(),
  };

  const targetUserIds = isTeacher
    ? course.members.map((item) => item.userId)
    : [viewerId];

  const [plans, workspaces] = await Promise.all([
    prisma.projectPlan.findMany({
      where: { userId: { in: targetUserIds } },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        userId: true,
        mode: true,
        painPoint: true,
        demand: true,
        idea: true,
        content: true,
        visibility: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.executionWorkspace.findMany({
      where: { userId: { in: targetUserIds } },
      orderBy: { updatedAt: "desc" },
      include: {
        tasks: {
          orderBy: { sortOrder: "asc" },
          select: {
            title: true,
            status: true,
            checkins: {
              orderBy: { createdAt: "desc" },
              select: {
                score: true,
                passed: true,
                summary: true,
                createdAt: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const plansByUser = new Map<string, typeof plans>();
  for (const plan of plans) {
    const list = plansByUser.get(plan.userId) ?? [];
    list.push(plan);
    plansByUser.set(plan.userId, list);
  }
  const workspacesByUser = new Map<string, typeof workspaces>();
  for (const workspace of workspaces) {
    const list = workspacesByUser.get(workspace.userId) ?? [];
    list.push(workspace);
    workspacesByUser.set(workspace.userId, list);
  }

  if (isTeacher) {
    const members = course.members.map((member) =>
      buildMemberMetrics({
        user: member.user,
        joinedAt: member.joinedAt,
        plans: plansByUser.get(member.userId) ?? [],
        workspaces: workspacesByUser.get(member.userId) ?? [],
      })
    );
    return {
      ok: true,
      detail: {
        course: { ...summaryBase, role: "teacher" },
        aggregate: buildCourseAggregate(members),
        members,
        me: null,
      },
    };
  }

  const member = course.members.find((item) => item.userId === viewerId);
  if (!member) {
    return { ok: false, status: 403, error: "无权限查看该课程" };
  }
  const me = buildMemberMetrics({
    user: member.user,
    joinedAt: member.joinedAt,
    plans: plansByUser.get(member.userId) ?? [],
    workspaces: workspacesByUser.get(member.userId) ?? [],
  });
  return {
    ok: true,
    detail: {
      course: { ...summaryBase, role: "student" },
      aggregate: null,
      members: [],
      me,
    },
  };
}
