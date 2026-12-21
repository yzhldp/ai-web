import { describe, expect, it } from "vitest";
import {
  buildCourseBriefingPrompt,
  buildLocalCourseBriefing,
  normalizeCourseBriefing,
} from "@/lib/course/briefing";
import {
  buildCourseAggregate,
  buildMemberMetrics,
  type CourseRawMember,
} from "@/lib/course/metrics";
import type { CourseDetail } from "@/lib/course/shared";

function makeDetail(): CourseDetail {
  const good: CourseRawMember = {
    user: { id: "s1", username: "good", nickname: "优秀同学", avatar: null },
    joinedAt: "2026-11-01T09:00:00.000Z",
    plans: [
      {
        id: "p1",
        mode: "tool",
        painPoint: "社团报名统计混乱",
        demand: "在线报名工具",
        idea: "自动名单导出",
        content: "# 社团报名助手",
        visibility: "private",
        createdAt: "2026-11-01T10:00:00.000Z",
        updatedAt: "2026-11-05T10:00:00.000Z",
      },
    ],
    workspaces: [
      {
        id: "w1",
        planId: "p1",
        title: "社团报名助手",
        updatedAt: "2026-11-08T10:00:00.000Z",
        tasks: [
          {
            title: "完成报名表单",
            status: "completed",
            checkins: [
              {
                score: 92,
                passed: true,
                summary: "完成字段配置与测试",
                createdAt: "2026-11-08T10:00:00.000Z",
              },
            ],
          },
        ],
      },
    ],
  };
  const needHelp: CourseRawMember = {
    user: { id: "s2", username: "needhelp", nickname: "待帮助同学", avatar: null },
    joinedAt: "2026-11-02T09:00:00.000Z",
    plans: [],
    workspaces: [],
  };
  const members = [buildMemberMetrics(good), buildMemberMetrics(needHelp)];
  return {
    course: {
      id: "c1",
      name: "创新创业实践课",
      description: "试点班级",
      inviteCode: "INVITE",
      owner: { id: "t1", username: "teacher", nickname: "王老师", avatar: null },
      role: "teacher",
      memberCount: 2,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-08T10:00:00.000Z",
    },
    aggregate: buildCourseAggregate(members),
    members,
    me: null,
  };
}

describe("course mentor briefing", () => {
  it("本地规则简报基于过程数据给出亮点、关注与行动", () => {
    const detail = makeDetail();
    const briefing = buildLocalCourseBriefing(detail, new Date("2026-12-21T08:00:00.000Z"));
    expect(briefing.source).toBe("local");
    expect(briefing.overview).toContain("创新创业实践课");
    expect(briefing.overview).toContain("2 名学生");
    expect(briefing.overview).toContain("100%");
    expect(briefing.highlights.some((item) => item.includes("优秀同学"))).toBe(true);
    expect(briefing.attention.some((item) => item.includes("待帮助同学") && item.includes("尚未生成"))).toBe(true);
    expect(briefing.actions.length).toBeGreaterThan(0);
    expect(briefing.highlights.length).toBeLessThanOrEqual(4);
    expect(briefing.generatedAt).toBe("2026-12-21T08:00:00.000Z");
  });

  it("空成员课程给出邀请与引导建议", () => {
    const detail = makeDetail();
    detail.members = [];
    detail.aggregate = buildCourseAggregate([]);
    detail.course.memberCount = 0;
    const briefing = buildLocalCourseBriefing(detail);
    expect(briefing.overview).toContain("尚未有学生加入");
    expect(briefing.actions.some((item) => item.includes("邀请码"))).toBe(true);
  });

  it("规范化 AI 返回并补全空字段", () => {
    const fallback = buildLocalCourseBriefing(makeDetail());
    const normalized = normalizeCourseBriefing(
      {
        overview: "  课程整体推进顺利  ",
        highlights: ["优秀同学表现突出", "优秀同学表现突出", ""],
        attention: [],
        actions: ["继续跟进"],
      },
      fallback,
      { provider: "deepseek", model: "deepseek-chat" }
    );
    expect(normalized.source).toBe("ai");
    expect(normalized.overview).toBe("课程整体推进顺利");
    expect(normalized.highlights).toEqual(["优秀同学表现突出"]);
    expect(normalized.attention.length).toBeGreaterThan(0);
    expect(normalized.provider).toBe("deepseek");
    expect(normalized.model).toBe("deepseek-chat");
  });

  it("提示词包含总体指标与成员明细", () => {
    const prompt = buildCourseBriefingPrompt(makeDetail());
    expect(prompt).toContain("创新创业实践课");
    expect(prompt).toContain("优秀同学");
    expect(prompt).toContain("待帮助同学");
    expect(prompt).toContain("overview");
    expect(prompt).toContain("不编造");
  });
});
