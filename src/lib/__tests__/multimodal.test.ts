import { describe, expect, it } from "vitest";
import {
  buildImageResourceText,
  buildInsightDiagram,
  formatMultimodalInsight,
  parseMultimodalInsight,
  parseStoredMultimodalInsight,
} from "@/lib/multimodal/insight";

describe("multimodal insight parsing", () => {
  it("解析视觉模型返回的结构化 JSON 并清洗数组", () => {
    const raw = `\`\`\`json
    {
      "summary": "活动报名小程序首页，包含活动列表与报名按钮",
      "imageType": "界面截图",
      "ocrText": ["社团活动", "立即报名", "社团活动", ""],
      "components": ["顶部搜索栏", "活动卡片", "底部导航"],
      "flows": ["进入首页", "选择活动", "点击报名", "填写信息"],
      "designHints": ["突出剩余名额", "报名按钮固定在底部"]
    }
    \`\`\``;
    const insight = parseMultimodalInsight(raw);
    expect(insight.structured).toBe(true);
    expect(insight.imageType).toBe("ui");
    expect(insight.summary).toContain("活动报名");
    expect(insight.ocrText).toEqual(["社团活动", "立即报名"]);
    expect(insight.components).toEqual(["顶部搜索栏", "活动卡片", "底部导航"]);
    expect(insight.flows).toHaveLength(4);
    expect(insight.mermaid).toMatch(/^flowchart TD/);
    expect(insight.mermaid).toContain("S1");
    expect(insight.mermaid).toContain("C1");
  });

  it("非 JSON 输出降级为文本概述并保留建议流程图", () => {
    const insight = parseMultimodalInsight(
      "这是一张手绘草图，画了登录页和报名页，中间用箭头连接。"
    );
    expect(insight.structured).toBe(false);
    expect(insight.imageType).toBe("other");
    expect(insight.summary).toContain("手绘草图");
    expect(insight.ocrText).toEqual([]);
    expect(insight.mermaid).toContain("flowchart TD");
  });

  it("兼容数据库中保存的结构化 JSON 与空值", () => {
    expect(parseStoredMultimodalInsight(null)).toBeNull();
    expect(parseStoredMultimodalInsight("  ")).toBeNull();
    const parsed = parseStoredMultimodalInsight(
      JSON.stringify({ summary: "白板流程图", imageType: "whiteboard", flows: ["需求", "开发"] })
    );
    expect(parsed?.imageType).toBe("whiteboard");
    expect(parsed?.flows).toEqual(["需求", "开发"]);
  });

  it("生成的 Mermaid 图对特殊字符做清洗且保持结构", () => {
    const diagram = buildInsightDiagram(
      ["[首页](home)", "报名按钮"],
      ["打开首页", "点击报名"]
    );
    expect(diagram).toMatch(/^flowchart TD/);
    expect(diagram).not.toContain("[首页](home)");
    expect(diagram).toContain("IMG --> S1");
    expect(diagram).toContain("S1 --> S2");
  });
});

describe("multimodal formatting", () => {
  it("格式化为提示词文本包含 OCR、组件、流程、建议与 Mermaid", () => {
    const insight = parseMultimodalInsight(
      JSON.stringify({
        summary: "共享厨房预约页面",
        imageType: "ui",
        ocrText: ["选择时段", "立即预约"],
        components: ["日历", "预约按钮"],
        flows: ["选择门店", "选择时段", "确认预约"],
        designHints: ["展示剩余时段"],
      })
    );
    const text = formatMultimodalInsight(insight);
    expect(text).toContain("界面截图");
    expect(text).toContain("选择时段");
    expect(text).toContain("日历");
    expect(text).toContain("1. 选择门店");
    expect(text).toContain("展示剩余时段");
    expect(text).toContain("flowchart TD");
  });

  it("图片资源入库文本包含 OCR 与理解结果用于检索", () => {
    const insight = parseMultimodalInsight(
      JSON.stringify({
        summary: "产品路线图，分为三个阶段",
        imageType: "diagram",
        ocrText: ["阶段一：需求验证", "阶段二：MVP"],
        components: ["时间轴", "里程碑"],
        flows: ["需求验证", "MVP 开发", "试点推广"],
      })
    );
    const text = buildImageResourceText({
      title: "产品路线图",
      description: "团队规划",
      fileName: "roadmap.png",
      insight,
    });
    expect(text).toContain("产品路线图");
    expect(text).toContain("【OCR 文字】");
    expect(text).toContain("阶段二：MVP");
    expect(text).toContain("时间轴");
    expect(text).toContain("试点推广");
  });
});
