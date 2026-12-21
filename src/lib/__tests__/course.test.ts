import { describe, expect, it } from "vitest";
import {
  generateInviteCode,
  normalizeInviteCode,
  type CourseDetail,
} from "@/lib/course/shared";
import {
  buildCourseAggregate,
  buildMemberMetrics,
  type CourseRawMember,
} from "@/lib/course/metrics";
import { buildCourseReport } from "@/lib/course/report";

const PLAN = {
  id: "plan-a",
  mode: "tool",
  painPoint: "社团报名统计混乱",
  demand: "在线报名与名额管理",
  idea: "AI 自动提醒",
  content: "# 社团报名助手\n\n## 核心功能\n在线报名",
  visibility: "private",
  createdAt: "2026-11-01T08:00:00.000Z",
  updatedAt: "2026-11-10T08:00:00.000Z",
};

const MEMBER_RAW: CourseRawMember = {
  user: {
    id: "student-1",
    username: "student1",
    nickname: "学生一",
    avatar: null,
  },
  joinedAt: "2026-11-01T09:00:00.000Z",
  plans: [PLAN],
  workspaces: [
    {
      id: "ws-1",
      planId: "plan-a",
      title: "社团报名助手",
      updatedAt: "2026-11-12T09:00:00.000Z",
      tasks: [
        {
          title: "完成报名表单",
          status: "completed",
          checkins: [
            {
              score: 80,
              passed: true,
              summary: "初版表单",
              createdAt: "2026-11-11T09:00:00.000Z",
            },
            {
              score: 90,
              passed: true,
              summary: "补充字段配置与名单导出",
              createdAt: "2026-11-12T09:00:00.000Z",
            },
          ],
        },
        {
          title: "编写验收说明",
          status: "needs_work",
          checkins: [
            {
              score: 60,
              passed: false,
              summary: "缺少测试记录",
              createdAt: "2026-11-13T09:00:00.000Z",
            },
          ],
        },
        {
          title: "上线部署",
          status: "todo",
          checkins: [],
        },
      ],
    },
  ],
};

describe("course invite code helpers", () => {
  it("规范化邀请码并去除分隔符", () => {
    expect(normalizeInviteCode(" ab-cd 12 ")).toBe("ABCD12");
    expect(normalizeInviteCode("")).toBe("");
  });

  it("按指定长度生成不易混淆的邀请码", () => {
    expect(generateInviteCode(6, () => 0)).toBe("AAAAAA");
    expect(generateInviteCode(6, () => 0.999999)).toBe("999999");
    const code = generateInviteCode(6);
    expect(code).toHaveLength(6);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]+$/);
  });
});

describe("course process metrics", () => {
  it("计算成员方案、任务完成率与最新打卡均分", () => {
    const metrics = buildMemberMetrics(MEMBER_RAW);
    expect(metrics.plans).toHaveLength(1);
    expect(metrics.plans[0]).toMatchObject({
      id: "plan-a",
      hasWorkspace: true,
      visibility: "private",
    });
    expect(metrics.plans[0].title).toContain("社团报名");
    expect(metrics.taskCount).toBe(3);
    expect(metrics.completedCount).toBe(1);
    expect(metrics.needsWorkCount).toBe(1);
    expect(metrics.todoCount).toBe(1);
    expect(metrics.taskCompletionRate).toBe(33);
    expect(metrics.checkinCount).toBe(3);
    expect(metrics.gradedTaskCount).toBe(2);
    expect(metrics.avgCheckinScore).toBe(75);
    expect(metrics.passedCheckinCount).toBe(1);
    expect(metrics.checkinPassRate).toBe(50);
    expect(metrics.latestCheckin).toMatchObject({
      score: 60,
      passed: false,
      taskTitle: "编写验收说明",
      createdAt: "2026-11-13T09:00:00.000Z",
    });
    expect(metrics.latestActivityAt).toBe("2026-11-13T09:00:00.000Z");
  });

  it("无方案无任务时指标平滑归零", () => {
    const empty = buildMemberMetrics({
      user: { id: "s2", username: "s2", nickname: null, avatar: null },
      joinedAt: "2026-11-02T09:00:00.000Z",
      plans: [],
      workspaces: [],
    });
    expect(empty.taskCompletionRate).toBe(0);
    expect(empty.avgCheckinScore).toBeNull();
    expect(empty.checkinPassRate).toBeNull();
    expect(empty.latestCheckin).toBeNull();
    expect(empty.latestActivityAt).toBe("2026-11-02T09:00:00.000Z");
  });

  it("汇总课程整体指标并按已检验任务加权平均分", () => {
    const first = buildMemberMetrics(MEMBER_RAW);
    const second = buildMemberMetrics({
      user: { id: "student-2", username: "student2", nickname: "学生二", avatar: null },
      joinedAt: "2026-11-03T09:00:00.000Z",
      plans: [],
      workspaces: [
        {
          id: "ws-2",
          planId: "plan-b",
          title: "创业方案",
          updatedAt: "2026-11-14T09:00:00.000Z",
          tasks: [
            {
              title: "用户访谈",
              status: "completed",
              checkins: [
                {
                  score: 100,
                  passed: true,
                  summary: "完成 12 位用户访谈",
                  createdAt: "2026-11-14T09:00:00.000Z",
                },
              ],
            },
          ],
        },
      ],
    });
    const aggregate = buildCourseAggregate([first, second]);
    expect(aggregate.memberCount).toBe(2);
    expect(aggregate.activeMembers).toBe(2);
    expect(aggregate.planCount).toBe(1);
    expect(aggregate.workspaceCount).toBe(2);
    expect(aggregate.taskCount).toBe(4);
    expect(aggregate.completedCount).toBe(2);
    expect(aggregate.taskCompletionRate).toBe(50);
    expect(aggregate.gradedTaskCount).toBe(3);
    // (90 + 60 + 100) / 3 = 83.3
    expect(aggregate.avgCheckinScore).toBe(83.3);
    expect(aggregate.checkinPassRate).toBe(67);
    expect(aggregate.latestActivityAt).toBe("2026-11-14T09:00:00.000Z");
  });
});

describe("course report", () => {
  it("生成为教师可读的 Markdown 过程评估报告", () => {
    const member = buildMemberMetrics(MEMBER_RAW);
    const detail: CourseDetail = {
      course: {
        id: "course-1",
        name: "创新创业实践课",
        description: "2026 秋季试点班",
        inviteCode: "PILOT6",
        owner: {
          id: "teacher-1",
          username: "teacher",
          nickname: "苏老师",
          avatar: null,
        },
        role: "teacher",
        memberCount: 1,
        createdAt: "2026-10-01T00:00:00.000Z",
        updatedAt: "2026-11-14T00:00:00.000Z",
      },
      aggregate: buildCourseAggregate([member]),
      members: [member],
      me: null,
    };
    const report = buildCourseReport(detail, new Date("2026-12-21T08:00:00.000Z"));
    expect(report).toContain("# 创新创业实践课 · 课程过程评估报告");
    expect(report).toContain("课程教师：苏老师");
    expect(report).toContain("学生成员：1 人");
    expect(report).toContain("AI 成果检验平均分 | 75.0");
    expect(report).toContain("### 学生一（@student1）");
    expect(report).toContain("/plans/plan-a");
    expect(report).toContain("评估说明");
    expect(report).toContain("导出时间：2026-12-21 08:00 UTC");
  });

  it("空课程报告给出明确提示", () => {
    const report = buildCourseReport({
      course: {
        id: "course-2",
        name: "空白课程",
        description: "",
        inviteCode: "EMPTY6",
        owner: { id: "t", username: "t", nickname: null, avatar: null },
        role: "teacher",
        memberCount: 0,
        createdAt: "2026-10-01T00:00:00.000Z",
        updatedAt: "2026-10-01T00:00:00.000Z",
      },
      aggregate: buildCourseAggregate([]),
      members: [],
      me: null,
    });
    expect(report).toContain("课程暂无学生成员");
    expect(report).toContain("暂无学生成员");
  });
});
