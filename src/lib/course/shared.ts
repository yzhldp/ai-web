/** 课程 / 导师空间公共类型与纯函数（客户端 / 服务端均可引用） */

export type CourseRole = "teacher" | "student";

export interface CourseUser {
  id: string;
  username: string;
  nickname: string | null;
  avatar: string | null;
}

export interface CoursePlanView {
  id: string;
  mode: string;
  title: string;
  visibility: string;
  hasWorkspace: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CourseLatestCheckin {
  score: number;
  passed: boolean;
  summary: string;
  taskTitle: string;
  createdAt: string;
}

export interface CourseMemberMetrics {
  userId: string;
  username: string;
  nickname: string | null;
  avatar: string | null;
  joinedAt: string;
  plans: CoursePlanView[];
  workspaceCount: number;
  taskCount: number;
  completedCount: number;
  needsWorkCount: number;
  todoCount: number;
  taskCompletionRate: number;
  checkinCount: number;
  gradedTaskCount: number;
  avgCheckinScore: number | null;
  passedCheckinCount: number;
  checkinPassRate: number | null;
  latestCheckin: CourseLatestCheckin | null;
  latestActivityAt: string;
}

export interface CourseAggregate {
  memberCount: number;
  activeMembers: number;
  planCount: number;
  workspaceCount: number;
  taskCount: number;
  completedCount: number;
  needsWorkCount: number;
  todoCount: number;
  taskCompletionRate: number;
  checkinCount: number;
  gradedTaskCount: number;
  avgCheckinScore: number | null;
  passedCheckinCount: number;
  checkinPassRate: number | null;
  latestActivityAt: string | null;
}

export interface CourseSummary {
  id: string;
  name: string;
  description: string;
  inviteCode: string;
  owner: CourseUser;
  role: CourseRole;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CourseDetail {
  course: CourseSummary;
  aggregate: CourseAggregate | null;
  members: CourseMemberMetrics[];
  me: CourseMemberMetrics | null;
}

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** 规范化邀请码：去空格、转大写，仅保留字母数字 */
export function normalizeInviteCode(raw: string): string {
  return (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}

/** 生成课程邀请码（默认 6 位，排除易混淆字符） */
export function generateInviteCode(
  length = 6,
  random: () => number = Math.random
): string {
  const size = Math.max(4, Math.min(12, Math.floor(length)));
  let code = "";
  for (let index = 0; index < size; index += 1) {
    const value = random();
    const safe = Number.isFinite(value) ? Math.min(0.999999, Math.max(0, value)) : 0;
    code += INVITE_ALPHABET[Math.floor(safe * INVITE_ALPHABET.length)];
  }
  return code;
}
