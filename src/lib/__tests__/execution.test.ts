import { describe, expect, it } from "vitest";
import {
  deriveWorkspaceTitle,
  fallbackTasksFromPlan,
  parseGeneratedTasks,
} from "@/lib/execution/tasks";
import {
  localVerifyTask,
  parseVerifyResult,
} from "@/lib/execution/verify";
import { isSafeHttpUrl, parseStringArray, truncateText } from "@/lib/execution/shared";

const PLAN = {
  mode: "tool",
  painPoint: "社团活动报名靠群接龙，统计混乱",
  demand: "要做在线报名工具",
  idea: "加 AI 自动生成活动海报",
  content: `## 一、项目总览
一句话简介。

## 四、核心功能
- **在线报名表单**：支持字段配置与名单导出
- 名额管理与自动候补提醒

## 八、开发排期
1. 第一周完成原型设计与技术选型
2. 第二周开发报名与名额模块
3. 第三周联调测试并上线试用

> 本方案仅为创意参考，不代表绝对可行性。`,
};

describe("execution task helpers", () => {
  it("根据痛点/需求生成工作区标题并截断", () => {
    expect(deriveWorkspaceTitle(PLAN)).toContain("社团活动报名");
    const long = deriveWorkspaceTitle({
      ...PLAN,
      painPoint: "这是一个非常非常长的痛点描述用于测试标题截断逻辑是否生效",
      demand: "",
      idea: "",
    });
    expect(long.length).toBeLessThanOrEqual(33);
    expect(deriveWorkspaceTitle({ ...PLAN, painPoint: "", demand: "", idea: "", content: "# 我的方案\n内容" })).toBe("我的方案");
  });

  it("解析模型返回的任务 JSON（对象与数组、代码围栏）", () => {
    const fromObject = parseGeneratedTasks(
      '```json\n{"tasks":[{"title":"搭建原型","description":"完成首页原型","phase":"第一周"},{"title":"搭建原型","description":"重复项"}]}\n```'
    );
    expect(fromObject).toHaveLength(1);
    expect(fromObject[0]).toEqual({
      title: "搭建原型",
      description: "完成首页原型",
      phase: "第一周",
    });

    const fromArray = parseGeneratedTasks(
      '[{"title":"实现报名表单","description":"支持字段配置","phase":"开发"}]'
    );
    expect(fromArray[0].title).toBe("实现报名表单");
    expect(parseGeneratedTasks("不是 JSON")).toEqual([]);
  });

  it("无 AI 时从方案 Markdown 提取任务并补充默认任务", () => {
    const tasks = fallbackTasksFromPlan(PLAN);
    expect(tasks.length).toBeGreaterThanOrEqual(4);
    expect(tasks.some((task) => task.title.includes("在线报名表单"))).toBe(true);
    expect(tasks.some((task) => task.title.includes("第一周"))).toBe(true);
    expect(tasks.every((task) => task.title.length > 0)).toBe(true);
  });
});

describe("execution verification helpers", () => {
  it("解析 AI 检验 JSON 并归一化分数与字段", () => {
    const report = parseVerifyResult(
      '```json\n{"score":120,"passed":true,"summary":"完成度高","strengths":["有测试"],"suggestions":[]}\n```'
    );
    expect(report).not.toBeNull();
    expect(report?.score).toBe(100);
    expect(report?.passed).toBe(true);
    expect(report?.strengths).toEqual(["有测试"]);
    expect(report?.suggestions).toEqual([]);
    expect(parseVerifyResult("not json")).toBeNull();
  });

  it("本地校验对空泛描述判不通过，对具体成果判通过", () => {
    const weak = localVerifyTask({
      taskTitle: "实现报名表单",
      taskDescription: "支持字段配置与导出",
      planContext: "",
      note: "做完了",
    });
    expect(weak.passed).toBe(false);
    expect(weak.score).toBeLessThan(60);

    const strong = localVerifyTask({
      taskTitle: "实现报名表单",
      taskDescription: "支持字段配置与导出",
      planContext: "",
      note: "已完成报名表单开发并通过测试，支持 3 种字段配置，导出功能已验证，测试截图见链接。",
      evidenceUrl: "https://example.com/demo",
    });
    expect(strong.passed).toBe(true);
    expect(strong.score).toBeGreaterThanOrEqual(60);
    expect(strong.strengths.length).toBeGreaterThan(0);
  });
});

describe("execution shared helpers", () => {
  it("仅允许 http/https 链接", () => {
    expect(isSafeHttpUrl("https://example.com/a")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:3000")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("not-a-url")).toBe(false);
  });

  it("安全解析字符串数组与截断文本", () => {
    expect(parseStringArray('["a","",1,"b"]')).toEqual(["a", "b"]);
    expect(parseStringArray("invalid")).toEqual([]);
    expect(truncateText("  a   b  ", 10)).toBe("a b");
  });
});
