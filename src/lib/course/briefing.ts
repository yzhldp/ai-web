import { z } from "zod";
import { buildCourseAggregate } from "./metrics";
import type { CourseDetail, CourseMemberMetrics } from "./shared";

/** 导师简报结构化输出（AI 与本地规则共用） */
export const courseBriefingSchema = z.object({
  overview: z.string().describe("用 1-2 句话概括课程当前整体进展"),
  highlights: z.array(z.string()).max(6).describe("值得肯定的成员或整体亮点"),
  attention: z.array(z.string()).max(6).describe("需要导师重点关注的成员或风险"),
  actions: z.array(z.string()).max(6).describe("下一步可执行的导师行动建议"),
});

export type CourseBriefingContent = z.infer<typeof courseBriefingSchema>;

export interface CourseBriefing extends CourseBriefingContent {
  source: "ai" | "local";
  provider?: string | null;
  model?: string | null;
  generatedAt: string;
}

function displayName(member: CourseMemberMetrics): string {
  return member.nickname || member.username;
}

function fmtScore(value: number | null): string {
  return value === null ? "暂无" : value.toFixed(1);
}

function clampList(items: string[], maxItems = 4): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const clean = item.replace(/\s+/g, " ").trim().slice(0, 120);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
    if (result.length >= maxItems) break;
  }
  return result;
}

/** 无模型或 AI 失败时的本地规则简报，保证导师生成功效不中断 */
export function buildLocalCourseBriefing(
  detail: CourseDetail,
  generatedAt: Date = new Date()
): CourseBriefing {
  const aggregate =
    detail.aggregate ?? buildCourseAggregate(detail.members);
  const members = detail.members;
  const course = detail.course;

  const overview =
    aggregate.memberCount === 0
      ? `《${course.name}》尚未有学生加入，建议先分享课程邀请码，学生加入并生成方案后即可开始沉淀过程数据。`
      : `《${course.name}》当前有 ${aggregate.memberCount} 名学生（${aggregate.activeMembers} 人活跃），累计 ${aggregate.planCount} 份方案、${aggregate.taskCount} 项执行任务，任务完成率 ${aggregate.taskCompletionRate}%，AI 检验均分 ${fmtScore(aggregate.avgCheckinScore)}${aggregate.checkinPassRate === null ? "" : `，通过率 ${aggregate.checkinPassRate}%`}。`;

  const ranked = members
    .slice()
    .sort((a, b) => {
      const aScore =
        a.taskCompletionRate + (a.avgCheckinScore ?? 0) + a.plans.length * 10;
      const bScore =
        b.taskCompletionRate + (b.avgCheckinScore ?? 0) + b.plans.length * 10;
      return bScore - aScore;
    });

  const highlights: string[] = [];
  for (const member of ranked.slice(0, 2)) {
    if (member.plans.length === 0 && member.taskCount === 0) continue;
    const parts = [`任务完成率 ${member.taskCompletionRate}%`];
    if (member.avgCheckinScore !== null) {
      parts.push(`AI 检验均分 ${member.avgCheckinScore.toFixed(1)}`);
    }
    if (member.plans.length > 0) {
      parts.push(`已提交 ${member.plans.length} 份方案`);
    }
    highlights.push(`${displayName(member)}：${parts.join("，")}`);
  }
  if (aggregate.taskCompletionRate >= 60) {
    highlights.push(
      `课程整体任务完成率达到 ${aggregate.taskCompletionRate}%，执行闭环已初步形成。`
    );
  }
  if (aggregate.checkinPassRate !== null && aggregate.checkinPassRate >= 75) {
    highlights.push(
      `已检验任务通过率 ${aggregate.checkinPassRate}%，成果质量整体可控。`
    );
  }
  if (!highlights.length) {
    highlights.push(
      aggregate.memberCount
        ? "课程已建立成员档案，过程数据正在持续沉淀。"
        : "课程已创建，可开始邀请学生加入。"
    );
  }

  const attention: string[] = [];
  for (const member of members) {
    if (member.plans.length === 0) {
      attention.push(`${displayName(member)} 尚未生成项目方案，建议提醒先完成方案设计。`);
    }
    if (member.needsWorkCount > 0) {
      const latest = member.latestCheckin;
      attention.push(
        `${displayName(member)} 有 ${member.needsWorkCount} 项任务待改进${
          latest && !latest.passed
            ? `，最近打卡 ${latest.score} 分（${latest.taskTitle || "任务"}）`
            : ""
        }`
      );
    } else if (
      member.avgCheckinScore !== null &&
      member.avgCheckinScore < 75
    ) {
      attention.push(
        `${displayName(member)} 的 AI 检验均分为 ${member.avgCheckinScore.toFixed(1)}，建议查看最近打卡建议。`
      );
    }
  }
  if (!attention.length) {
    attention.push("暂无需要重点关注的成员，可继续保持当前节奏。");
  }

  const actions: string[] = [];
  if (aggregate.memberCount === 0) {
    actions.push("将课程邀请码分享给学生，并说明方案与执行打卡的要求。");
  }
  if (aggregate.memberCount > 0 && aggregate.planCount === 0) {
    actions.push("提醒学生先在工具创新或创业创新页生成第一份项目方案。");
  }
  if (aggregate.needsWorkCount > 0) {
    actions.push("针对「待改进」任务安排一次集中反馈，并请学生修改后重新打卡。");
  }
  if (
    aggregate.memberCount > 0 &&
    (aggregate.workspaceCount === 0 || aggregate.taskCount === 0)
  ) {
    actions.push("引导学生在方案执行工作区拆解任务，并完成至少一次打卡。");
  }
  if (members.some((member) => member.taskCount > 0 && member.completedCount === 0)) {
    actions.push("对已拆解任务但尚未通过的学生进行一对一跟进，帮助完成首个任务闭环。");
  }
  if (ranked[0] && ranked[0].taskCompletionRate >= 80) {
    actions.push(`邀请 ${displayName(ranked[0])} 分享任务拆解与成果验证经验。`);
  }
  if (!actions.length) {
    actions.push("保持当前节奏，下一阶段可导出过程评估报告进行阶段性复盘。");
  }

  return {
    overview,
    highlights: clampList(highlights, 4),
    attention: clampList(attention, 4),
    actions: clampList(actions, 4),
    source: "local",
    provider: null,
    model: null,
    generatedAt: generatedAt.toISOString(),
  };
}

/** 将 AI 返回内容规范化并补齐空字段，避免空简报 */
export function normalizeCourseBriefing(
  content: CourseBriefingContent,
  fallback: CourseBriefing,
  meta: { provider?: string | null; model?: string | null; generatedAt?: Date } = {}
): CourseBriefing {
  const overview = content.overview.replace(/\s+/g, " ").trim();
  const highlights = clampList(Array.isArray(content.highlights) ? content.highlights : []);
  const attention = clampList(Array.isArray(content.attention) ? content.attention : []);
  const actions = clampList(Array.isArray(content.actions) ? content.actions : []);
  return {
    overview: overview.slice(0, 260) || fallback.overview,
    highlights: highlights.length ? highlights : fallback.highlights,
    attention: attention.length ? attention : fallback.attention,
    actions: actions.length ? actions : fallback.actions,
    source: "ai",
    provider: meta.provider ?? null,
    model: meta.model ?? null,
    generatedAt: (meta.generatedAt ?? new Date()).toISOString(),
  };
}

/** 构建导师简报提示词：仅传入过程统计，不暴露学生方案全文 */
export function buildCourseBriefingPrompt(detail: CourseDetail): string {
  const aggregate =
    detail.aggregate ?? buildCourseAggregate(detail.members);
  const memberLines = detail.members
    .map((member) => {
      const latest = member.latestCheckin;
      return `- ${displayName(member)}：方案 ${member.plans.length} 份，任务 ${member.completedCount}/${member.taskCount} 通过，完成率 ${member.taskCompletionRate}%，待改进 ${member.needsWorkCount}，待执行 ${member.todoCount}，AI 检验均分 ${fmtScore(member.avgCheckinScore)}，打卡 ${member.checkinCount} 次${
        latest
          ? `，最近打卡「${latest.taskTitle || "任务"}」${latest.score} 分（${latest.passed ? "通过" : "待改进"}）：${latest.summary}`
          : ""
      }`;
    })
    .join("\n");

  return `你是高校创新创业课程的 AI 教学助教。请基于下面的课程过程数据，生成一份给授课教师的简洁导师简报。

【课程】${detail.course.name}
【简介】${detail.course.description || "未填写"}
【总体指标】学生 ${aggregate.memberCount} 人（活跃 ${aggregate.activeMembers} 人），方案 ${aggregate.planCount} 份，工作区 ${aggregate.workspaceCount} 个，任务 ${aggregate.completedCount}/${aggregate.taskCount} 通过，完成率 ${aggregate.taskCompletionRate}%，AI 检验均分 ${fmtScore(aggregate.avgCheckinScore)}，检验通过率 ${aggregate.checkinPassRate === null ? "暂无" : `${aggregate.checkinPassRate}%`}。
【成员明细】
${memberLines || "（暂无学生成员）"}

要求：
1. 只基于以上数据，不编造未出现的方案内容或学生表现；
2. 不评价学生人格，只描述可观察的过程事实；
3. overview 用 1-2 句话概括整体进展；
4. highlights 2-4 条值得肯定的成员或整体亮点；
5. attention 1-4 条需要导师重点关注的成员或风险；
6. actions 2-4 条具体、可执行的导师行动建议。`;
}
