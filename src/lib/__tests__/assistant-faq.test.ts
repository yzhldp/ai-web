import { describe, expect, it } from "vitest";
import {
  ASSISTANT_ROUTES,
  buildAssistantSystemPrompt,
  detectNavigationIntent,
  getAssistantRouteByPath,
  matchLocalIntent,
  OFFLINE_FALLBACK,
  parseAssistantReply,
  resolveAssistantRoute,
} from "@/lib/assistant-faq";

describe("offline assistant intents", () => {
  it("answers usage questions without AI", () => {
    const result = matchLocalIntent("这个项目怎么使用？");
    expect(result?.reply).toContain("三步开始");
    expect(result?.path).toBeUndefined();
  });

  it("navigates to tool page when asked", () => {
    const result = matchLocalIntent("跳转到工具创新");
    expect(result?.path).toBe("/tool");
    expect(result?.reply).toContain("工具创新");
  });

  it("navigates to profile with an action verb", () => {
    const result = matchLocalIntent("打开我的个人主页");
    expect(result?.path).toBe("/profile");
  });

  it("prefers the specific mode comparison answer over navigation", () => {
    const result = matchLocalIntent("工具创新和创业创新有什么区别？");
    expect(result?.path).toBeUndefined();
    expect(result?.reply).toContain("商业项目");
  });

  it("explains offline capability", () => {
    const result = matchLocalIntent("没接 AI 能做什么？");
    expect(result?.reply).toContain("没接 AI 也能用");
    expect(OFFLINE_FALLBACK).toContain("离线问答模式");
  });

  it("returns null for unrelated questions so AI can handle them", () => {
    expect(matchLocalIntent("今天天气怎么样")).toBeNull();
  });
});

describe("assistant navigation accuracy", () => {
  it("covers all primary pages with aliases and paths", () => {
    const cases: [string, string][] = [
      ["打开方案执行工作区", "/execution"],
      ["带我去任务打卡", "/execution"],
      ["进入资源库上传资料", "/resources"],
      ["打开知识库", "/resources"],
      ["查看评测中心", "/evaluation"],
      ["带我去离线基准页面", "/evaluation"],
      ["进入课程与导师空间", "/courses"],
      ["打开我的课程", "/courses"],
      ["回到首页", "/home"],
      ["/business", "/business"],
      ["/tool", "/tool"],
      ["打开个人中心", "/profile"],
    ];
    for (const [input, expected] of cases) {
      expect(matchLocalIntent(input)?.path, input).toBe(expected);
    }
  });

  it("answers how-to questions instead of blindly jumping", () => {
    const execution = matchLocalIntent("方案执行怎么用？");
    expect(execution?.path).toBeUndefined();
    expect(execution?.reply).toContain("方案执行");
    const evaluation = matchLocalIntent("评测中心是什么？");
    expect(evaluation?.path).toBeUndefined();
    expect(evaluation?.reply).toContain("评测中心");
  });

  it("clarifies when explicit navigation mentions multiple pages", () => {
    const result = matchLocalIntent("打开工具创新和创业创新");
    expect(result?.path).toBeUndefined();
    expect(result?.clarify).toBe(true);
    expect(result?.reply).toContain("多个页面");
  });

  it("detects routes and does not navigate when already on the page", () => {
    const intent = detectNavigationIntent("请打开评测中心");
    expect(intent.explicit).toBe(true);
    expect(intent.route?.id).toBe("evaluation");

    const same = matchLocalIntent("打开评测中心", { currentPath: "/evaluation" });
    expect(same?.path).toBeUndefined();
    expect(same?.reply).toContain("已经在");
  });

  it("resolves route markers from ids, paths and Chinese labels", () => {
    expect(resolveAssistantRoute("tool")?.path).toBe("/tool");
    expect(resolveAssistantRoute("/execution")?.path).toBe("/execution");
    expect(resolveAssistantRoute("课程与导师空间")?.id).toBe("courses");
    expect(resolveAssistantRoute("unknown")).toBeNull();
    expect(getAssistantRouteByPath("/evaluation?tab=offline")?.id).toBe(
      "evaluation"
    );
    expect(getAssistantRouteByPath("/plans/abc")).toBeNull();
  });

  it("parses tolerant NAV markers and rejects conflicting markers", () => {
    const simple = parseAssistantReply("评测入口在这里 [[NAV:evaluation]]");
    expect(simple.reply).toBe("评测入口在这里");
    expect(simple.navigation).toEqual({
      id: "evaluation",
      path: "/evaluation",
      label: "评测中心",
    });

    const pathForm = parseAssistantReply("已为你打开 [[NAV:/resources]]");
    expect(pathForm.navigation?.id).toBe("resources");

    const labelForm = parseAssistantReply("去课程页 [[NAV:课程与导师空间]]");
    expect(labelForm.navigation?.id).toBe("courses");

    const aliasForm = parseAssistantReply("跳转 [[NAV:tool|工具创新]]");
    expect(aliasForm.navigation?.id).toBe("tool");

    const unknown = parseAssistantReply("说明 [[NAV:unknown]]");
    expect(unknown.navigation).toBeNull();
    expect(unknown.reply).toBe("说明");
    expect(unknown.markerCount).toBe(1);

    const conflict = parseAssistantReply(
      "去这两个页面 [[NAV:tool]] [[NAV:evaluation]]"
    );
    expect(conflict.navigation).toBeNull();
    expect(conflict.markerCount).toBe(2);
    expect(conflict.reply).toBe("去这两个页面");

    const truncated = parseAssistantReply("回答文本 [[NAV:to");
    expect(truncated.navigation).toBeNull();
    expect(truncated.reply).toBe("回答文本");
  });

  it("builds a prompt containing every route and current page context", () => {
    const prompt = buildAssistantSystemPrompt("/evaluation");
    for (const route of ASSISTANT_ROUTES) {
      expect(prompt).toContain(route.id);
      expect(prompt).toContain(route.path);
    }
    expect(prompt).toContain("评测中心");
    expect(prompt).toContain("[[NAV:evaluation]]");
    expect(prompt).toContain("只能输出上面列出的路由 id");
  });
});
