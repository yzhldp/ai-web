import type { CourseDetail, CourseMemberMetrics } from "./shared";

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function percent(value: number | null): string {
  return value === null ? "—" : `${value}%`;
}

function score(value: number | null): string {
  return value === null ? "—" : value.toFixed(1);
}

function memberPlansBlock(member: CourseMemberMetrics): string {
  if (!member.plans.length) return "- 暂无方案记录";
  return member.plans
    .slice(0, 8)
    .map((plan) => {
      const modeLabel = plan.mode === "business" ? "创业创新" : "工具创新";
      const visibilityLabel = plan.visibility === "public" ? "公开" : "私有";
      return `  - [${modeLabel}] ${plan.title}（${visibilityLabel}，更新于 ${formatDateTime(
        plan.updatedAt
      )}）：/plans/${plan.id}`;
    })
    .join("\n");
}

/**
 * 生成课程过程评估 Markdown 报告
 * 所有指标均来自平台内成员的方案、执行任务与 AI 检验记录。
 */
export function buildCourseReport(
  detail: CourseDetail,
  generatedAt: Date = new Date()
): string {
  const { course, aggregate, members } = detail;
  const teacher = course.owner.nickname || course.owner.username;
  const lines: string[] = [];

  lines.push(`# ${course.name} · 课程过程评估报告`);
  lines.push("");
  lines.push(`- 课程教师：${teacher}`);
  lines.push(`- 课程简介：${course.description || "（未填写）"}`);
  lines.push(`- 学生成员：${course.memberCount} 人`);
  lines.push(`- 导出时间：${formatDateTime(generatedAt.toISOString())}`);
  lines.push("");

  lines.push("## 一、总体过程指标");
  lines.push("");
  if (!aggregate || aggregate.memberCount === 0) {
    lines.push("课程暂无学生成员，邀请学生通过邀请码加入并创建方案后即可统计过程指标。");
    lines.push("");
  } else {
    lines.push("| 指标 | 数值 |");
    lines.push("| --- | --- |");
    lines.push(`| 学生成员 | ${aggregate.memberCount} 人 |`);
    lines.push(`| 活跃成员 | ${aggregate.activeMembers} 人 |`);
    lines.push(`| 累计方案 | ${aggregate.planCount} 份 |`);
    lines.push(`| 执行工作区 | ${aggregate.workspaceCount} 个 |`);
    lines.push(
      `| 任务完成率 | ${percent(aggregate.taskCompletionRate)}（${aggregate.completedCount}/${aggregate.taskCount}） |`
    );
    lines.push(
      `| AI 成果检验平均分 | ${score(aggregate.avgCheckinScore)}（已检验 ${aggregate.gradedTaskCount} 项） |`
    );
    lines.push(
      `| AI 检验通过率 | ${percent(aggregate.checkinPassRate)}（通过 ${aggregate.passedCheckinCount} 项） |`
    );
    lines.push(
      `| 最近活跃时间 | ${
        aggregate.latestActivityAt ? formatDateTime(aggregate.latestActivityAt) : "—"
      } |`
    );
    lines.push("");
  }

  lines.push("## 二、成员过程明细");
  lines.push("");
  if (!members.length) {
    lines.push("暂无学生成员。");
    lines.push("");
  } else {
    lines.push(
      "| 成员 | 方案 | 任务完成 | 任务完成率 | AI 检验均分 | 通过率 | 打卡次数 | 最近活跃 |"
    );
    lines.push("| --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const member of members) {
      const name = escapeCell(member.nickname || member.username);
      lines.push(
        `| ${name} | ${member.plans.length} | ${member.completedCount}/${member.taskCount} | ${percent(
          member.taskCompletionRate
        )} | ${score(member.avgCheckinScore)} | ${percent(
          member.checkinPassRate
        )} | ${member.checkinCount} | ${formatDateTime(member.latestActivityAt)} |`
      );
    }
    lines.push("");

    for (const member of members) {
      const name = member.nickname || member.username;
      lines.push(`### ${name}（@${member.username}）`);
      lines.push("");
      lines.push(`- 加入时间：${formatDateTime(member.joinedAt)}`);
      lines.push(
        `- 执行进度：${member.completedCount}/${member.taskCount} 项通过，${member.needsWorkCount} 项待改进，${member.todoCount} 项待执行`
      );
      if (member.latestCheckin) {
        lines.push(
          `- 最近一次打卡：${member.latestCheckin.taskTitle || "任务"} · ${member.latestCheckin.score} 分（${
            member.latestCheckin.passed ? "通过" : "待改进"
          }）· ${formatDateTime(member.latestCheckin.createdAt)}`
        );
        if (member.latestCheckin.summary) {
          lines.push(`  - 成果摘要：${member.latestCheckin.summary}`);
        }
      }
      lines.push("- 方案列表：");
      lines.push(memberPlansBlock(member));
      lines.push("");
    }
  }

  lines.push("## 三、评估说明");
  lines.push("");
  lines.push(
    "1. 过程指标来自平台内该课程成员的真实方案、执行任务与 AI 成果检验记录，按导出时间实时汇总；"
  );
  lines.push(
    "2. AI 检验评分用于反映任务产出的完整度与可执行性，仅作为过程性参考，不替代教师人工评价；"
  );
  lines.push(
    "3. 任务完成率 = 已通过任务数 / 已拆解任务总数；AI 检验均分按每项任务的最新一次打卡结果计算。"
  );
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("> 本报告由「创意雏形合成助手」课程过程评估功能自动生成。");

  return lines.join("\n");
}
