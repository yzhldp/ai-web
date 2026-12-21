import { deriveWorkspaceTitle } from "@/lib/execution/tasks";
import { truncateText } from "@/lib/execution/shared";
import type {
  CourseAggregate,
  CourseLatestCheckin,
  CourseMemberMetrics,
  CoursePlanView,
} from "./shared";

type DateLike = Date | string;

export interface CourseRawPlan {
  id: string;
  mode: string;
  painPoint: string;
  demand: string;
  idea: string;
  content: string;
  visibility: string;
  createdAt: DateLike;
  updatedAt: DateLike;
}

export interface CourseRawCheckin {
  score: number;
  passed: boolean;
  summary: string;
  createdAt: DateLike;
}

export interface CourseRawTask {
  title: string;
  status: string;
  checkins: CourseRawCheckin[];
}

export interface CourseRawWorkspace {
  id: string;
  planId: string;
  title: string;
  updatedAt: DateLike;
  tasks: CourseRawTask[];
}

export interface CourseRawMember {
  user: {
    id: string;
    username: string;
    nickname: string | null;
    avatar: string | null;
  };
  joinedAt: DateLike;
  plans: CourseRawPlan[];
  workspaces: CourseRawWorkspace[];
}

function toIso(value: DateLike): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toTime(value: DateLike): number {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

function latestByDate<T extends { createdAt: DateLike }>(items: T[]): T | null {
  if (!items.length) return null;
  return items.reduce((latest, item) =>
    toTime(item.createdAt) > toTime(latest.createdAt) ? item : latest
  );
}

function averageScore(scores: number[]): number | null {
  if (!scores.length) return null;
  const sum = scores.reduce((total, score) => total + score, 0);
  return Math.round((sum / scores.length) * 10) / 10;
}

/** 计算单个学生的方案与执行过程指标 */
export function buildMemberMetrics(raw: CourseRawMember): CourseMemberMetrics {
  const workspaceByPlan = new Map(
    raw.workspaces.map((workspace) => [workspace.planId, workspace])
  );
  const plans: CoursePlanView[] = raw.plans
    .slice()
    .sort((a, b) => toTime(b.updatedAt) - toTime(a.updatedAt))
    .map((plan) => ({
      id: plan.id,
      mode: plan.mode,
      title: deriveWorkspaceTitle({
        mode: plan.mode,
        painPoint: plan.painPoint,
        demand: plan.demand,
        idea: plan.idea,
        content: plan.content,
      }),
      visibility: plan.visibility,
      hasWorkspace: workspaceByPlan.has(plan.id),
      createdAt: toIso(plan.createdAt),
      updatedAt: toIso(plan.updatedAt),
    }));

  const tasks = raw.workspaces.flatMap((workspace) => workspace.tasks);
  const completedCount = tasks.filter((task) => task.status === "completed").length;
  const needsWorkCount = tasks.filter((task) => task.status === "needs_work").length;
  const todoCount = tasks.filter((task) => task.status === "todo").length;
  const taskCount = tasks.length;
  const taskCompletionRate = taskCount
    ? Math.round((completedCount / taskCount) * 100)
    : 0;

  const allCheckins = tasks.flatMap((task) =>
    task.checkins.map((checkin) => ({ ...checkin, taskTitle: task.title }))
  );
  const latestCheckins = tasks
    .map((task) => {
      const latest = latestByDate(task.checkins);
      return latest ? { ...latest, taskTitle: task.title } : null;
    })
    .filter((item): item is CourseRawCheckin & { taskTitle: string } => Boolean(item));

  const passedCheckinCount = latestCheckins.filter((item) => item.passed).length;
  const latestCheckinRaw = latestByDate(latestCheckins);
  const latestCheckin: CourseLatestCheckin | null = latestCheckinRaw
    ? {
        score: latestCheckinRaw.score,
        passed: latestCheckinRaw.passed,
        summary: truncateText(latestCheckinRaw.summary || "", 90),
        taskTitle: latestCheckinRaw.taskTitle,
        createdAt: toIso(latestCheckinRaw.createdAt),
      }
    : null;

  const activityTimes: number[] = [
    toTime(raw.joinedAt),
    ...raw.plans.map((plan) => toTime(plan.updatedAt)),
    ...raw.workspaces.map((workspace) => toTime(workspace.updatedAt)),
    ...allCheckins.map((checkin) => toTime(checkin.createdAt)),
  ];
  const latestActivityAt = new Date(Math.max(...activityTimes)).toISOString();

  return {
    userId: raw.user.id,
    username: raw.user.username,
    nickname: raw.user.nickname,
    avatar: raw.user.avatar,
    joinedAt: toIso(raw.joinedAt),
    plans,
    workspaceCount: raw.workspaces.length,
    taskCount,
    completedCount,
    needsWorkCount,
    todoCount,
    taskCompletionRate,
    checkinCount: allCheckins.length,
    gradedTaskCount: latestCheckins.length,
    avgCheckinScore: averageScore(latestCheckins.map((item) => item.score)),
    passedCheckinCount,
    checkinPassRate: latestCheckins.length
      ? Math.round((passedCheckinCount / latestCheckins.length) * 100)
      : null,
    latestCheckin,
    latestActivityAt,
  };
}

/** 汇总课程整体过程指标 */
export function buildCourseAggregate(
  members: CourseMemberMetrics[]
): CourseAggregate {
  const taskCount = members.reduce((sum, item) => sum + item.taskCount, 0);
  const completedCount = members.reduce((sum, item) => sum + item.completedCount, 0);
  const gradedTaskCount = members.reduce((sum, item) => sum + item.gradedTaskCount, 0);
  const passedCheckinCount = members.reduce(
    (sum, item) => sum + item.passedCheckinCount,
    0
  );
  const weightedScore = members.reduce(
    (sum, item) => sum + (item.avgCheckinScore ?? 0) * item.gradedTaskCount,
    0
  );
  const latestActivityAt = members.reduce<string | null>((latest, item) => {
    if (!latest) return item.latestActivityAt;
    return toTime(item.latestActivityAt) > toTime(latest)
      ? item.latestActivityAt
      : latest;
  }, null);

  return {
    memberCount: members.length,
    activeMembers: members.filter(
      (item) => item.plans.length > 0 || item.taskCount > 0
    ).length,
    planCount: members.reduce((sum, item) => sum + item.plans.length, 0),
    workspaceCount: members.reduce((sum, item) => sum + item.workspaceCount, 0),
    taskCount,
    completedCount,
    needsWorkCount: members.reduce((sum, item) => sum + item.needsWorkCount, 0),
    todoCount: members.reduce((sum, item) => sum + item.todoCount, 0),
    taskCompletionRate: taskCount
      ? Math.round((completedCount / taskCount) * 100)
      : 0,
    checkinCount: members.reduce((sum, item) => sum + item.checkinCount, 0),
    gradedTaskCount,
    avgCheckinScore: gradedTaskCount
      ? Math.round((weightedScore / gradedTaskCount) * 10) / 10
      : null,
    passedCheckinCount,
    checkinPassRate: gradedTaskCount
      ? Math.round((passedCheckinCount / gradedTaskCount) * 100)
      : null,
    latestActivityAt,
  };
}
