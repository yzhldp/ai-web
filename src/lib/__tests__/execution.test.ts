import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  deriveWorkspaceTitle,
  fallbackTasksFromPlan,
  parseGeneratedTasks,
} from "@/lib/execution/tasks";
import {
  BUILT_IN_MATERIALS,
  enrichExecutionTask,
  getBuiltInMaterial,
  matchBuiltInMaterials,
} from "@/lib/execution/library";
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

  it("解析模型返回的任务 JSON（对象与数组、代码围栏、教程与资料 ID）", () => {
    const fromObject = parseGeneratedTasks(
      '```json\n{"tasks":[{"title":"搭建原型","description":"完成首页原型","phase":"第一周","tutorial":"先画流程图再搭建页面","steps":["拆解页面","完成实现"],"builtinMaterialIds":["doc-prd","not-exist"]},{"title":"搭建原型","description":"重复项"}]}\n```'
    );
    expect(fromObject).toHaveLength(1);
    expect(fromObject[0]).toEqual({
      title: "搭建原型",
      description: "完成首页原型",
      phase: "第一周",
      tutorial: "先画流程图再搭建页面",
      steps: ["拆解页面", "完成实现"],
      builtinMaterialIds: ["doc-prd"],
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

describe("built-in execution library", () => {
  it("内置资料覆盖图片、PDF、文档与网页链接且静态资源存在", () => {
    const kinds = new Set(BUILT_IN_MATERIALS.map((item) => item.kind));
    expect(kinds.has("image")).toBe(true);
    expect(kinds.has("pdf")).toBe(true);
    expect(kinds.has("doc")).toBe(true);
    expect(kinds.has("link")).toBe(true);
    expect(BUILT_IN_MATERIALS.length).toBeGreaterThanOrEqual(12);

    for (const item of BUILT_IN_MATERIALS) {
      expect(item.title.length).toBeGreaterThan(0);
      expect(item.keywords.length).toBeGreaterThan(0);
      if (item.url.startsWith("/")) {
        const filePath = path.join(process.cwd(), "public", item.url.replace(/^\//, ""));
        expect(fs.existsSync(filePath)).toBe(true);
      } else {
        expect(isSafeHttpUrl(item.url)).toBe(true);
      }
    }
    expect(getBuiltInMaterial("pdf-execution-checklist")?.kind).toBe("pdf");
    expect(getBuiltInMaterial("missing")).toBeUndefined();
  });

  it("按任务内容检索并匹配对应的内置资料", () => {
    const launch = matchBuiltInMaterials({ title: "整理交付说明与上线检查清单" });
    expect(launch.map((item) => item.id)).toContain("doc-launch-checklist");

    const business = matchBuiltInMaterials({ title: "梳理商业模式与推广计划" });
    expect(
      business.some((item) =>
        ["doc-business-model", "img-growth-funnel", "link-yc"].includes(item.id)
      )
    ).toBe(true);

    const fallback = matchBuiltInMaterials({ title: "自定义随机任务xyz" });
    expect(fallback.length).toBeGreaterThan(0);
  });

  it("为任务补齐教程、步骤并合并 AI 选择、检索结果与用户资料", () => {
    const enriched = enrichExecutionTask(
      {
        title: "开展用户访谈与需求确认",
        description: "完成 5 位目标用户访谈",
        phase: "需求调研",
        tutorial: "AI 生成的专属教程",
        steps: ["准备提纲", "完成访谈"],
        builtinMaterialIds: ["doc-user-interview", "invalid-id"],
      },
      [
        {
          id: "mat-1",
          title: "用户访谈记录模板",
          content: "用于记录用户访谈结果",
        },
        { id: "mat-2", title: "无关财务表格", content: "报销记录" },
      ]
    );
    expect(enriched.tutorial).toBe("AI 生成的专属教程");
    expect(enriched.steps).toEqual(["准备提纲", "完成访谈"]);
    expect(enriched.materialRefs).toContainEqual({
      source: "builtin",
      id: "doc-user-interview",
    });
    expect(enriched.materialRefs.some((ref) => ref.id === "invalid-id")).toBe(false);
    expect(enriched.materialRefs).toContainEqual({
      source: "material",
      id: "mat-1",
    });
    expect(enriched.materialRefs.some((ref) => ref.id === "mat-2")).toBe(false);

    const fallback = enrichExecutionTask({
      title: "实现报名表单",
      description: "",
      phase: "开发实现",
    });
    expect(fallback.tutorial.length).toBeGreaterThan(20);
    expect(fallback.steps.length).toBeGreaterThanOrEqual(4);
    expect(fallback.materialRefs.length).toBeGreaterThan(0);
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
