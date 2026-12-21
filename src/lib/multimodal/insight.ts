/**
 * 多模态参考图理解的数据结构与纯函数
 *
 * 将视觉模型输出规范化为「概述 + OCR 文字 + 界面/元素 + 流程 + 设计建议」，
 * 并生成可由前端与提示词复用的建议 Mermaid 流程图。
 */

export const IMAGE_TYPES = [
  "ui",
  "sketch",
  "whiteboard",
  "diagram",
  "photo",
  "other",
] as const;

export type MultimodalImageType = (typeof IMAGE_TYPES)[number];

export interface MultimodalInsight {
  summary: string;
  imageType: MultimodalImageType;
  ocrText: string[];
  components: string[];
  flows: string[];
  designHints: string[];
  mermaid: string;
  /** 是否从视觉模型的结构化 JSON 成功解析 */
  structured: boolean;
}

const IMAGE_TYPE_LABELS: Record<MultimodalImageType, string> = {
  ui: "界面截图",
  sketch: "手绘草图",
  whiteboard: "白板照片",
  diagram: "流程图 / 架构图",
  photo: "实拍照片",
  other: "其他图片",
};

export function imageTypeLabel(type: MultimodalImageType): string {
  return IMAGE_TYPE_LABELS[type] ?? IMAGE_TYPE_LABELS.other;
}

function normalizeImageType(value: unknown): MultimodalImageType {
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if ((IMAGE_TYPES as readonly string[]).includes(lower)) {
      return lower as MultimodalImageType;
    }
    if (/界面|截图|ui|page|screen|web|app/.test(lower)) return "ui";
    if (/草图|手绘|sketch|wireframe/.test(lower)) return "sketch";
    if (/白板|whiteboard|board/.test(lower)) return "whiteboard";
    if (/流程|架构|图|diagram|flow|chart/.test(lower)) return "diagram";
    if (/照片|实拍|photo|image/.test(lower)) return "photo";
  }
  return "other";
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function cleanList(
  value: unknown,
  maxItems: number,
  maxLength: number
): string[] {
  const rawItems =
    typeof value === "string"
      ? value.split(/\r?\n|[；;]/)
      : Array.isArray(value)
        ? value
        : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawItems) {
    if (typeof item !== "string") continue;
    const cleaned = item.replace(/\s+/g, " ").replace(/^[-*\d.、\s]+/, "").trim();
    if (!cleaned) continue;
    const clipped = cleaned.slice(0, maxLength);
    const key = clipped.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clipped);
    if (result.length >= maxItems) break;
  }
  return result;
}

function sanitizeNode(text: string, fallback: string): string {
  const cleaned = text
    .replace(/[\[\](){}"`<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 18);
  return cleaned || fallback;
}

/** 根据组件与流程生成确定性的建议 Mermaid 图 */
export function buildInsightDiagram(
  components: string[],
  flows: string[]
): string {
  const lines = ["flowchart TD", "  IMG[参考图]"];
  if (flows.length) {
    flows.slice(0, 5).forEach((flow, index) => {
      const id = `S${index + 1}`;
      const text = sanitizeNode(flow, `步骤${index + 1}`);
      if (index === 0) lines.push(`  IMG --> ${id}[${text}]`);
      else lines.push(`  S${index} --> ${id}[${text}]`);
    });
    components.slice(0, 3).forEach((component, index) => {
      const text = sanitizeNode(component, `模块${index + 1}`);
      lines.push(`  S1 --> C${index + 1}[${text}]`);
    });
    return lines.join("\n");
  }
  if (components.length) {
    components.slice(0, 5).forEach((component, index) => {
      const text = sanitizeNode(component, `模块${index + 1}`);
      lines.push(`  IMG --> C${index + 1}[${text}]`);
    });
    return lines.join("\n");
  }
  lines.push("  IMG --> REQ[需求解析]");
  lines.push("  REQ --> PLAN[方案生成]");
  return lines.join("\n");
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * 解析视觉模型输出：
 * - 合法 JSON 时规范化为结构化结果；
 * - 非 JSON 时退化为纯文本概述，保证主流程可用。
 */
export function parseMultimodalInsight(raw: string): MultimodalInsight {
  const text = (raw ?? "").trim();
  const json = extractJsonObject(text);

  if (json) {
    const ocrText = cleanList(
      json.ocrText ?? json.ocr ?? json.text,
      16,
      200
    );
    const components = cleanList(
      json.components ?? json.uiComponents ?? json.elements,
      10,
      60
    );
    const flows = cleanList(
      json.flows ?? json.userFlows ?? json.steps,
      8,
      100
    );
    const designHints = cleanList(
      json.designHints ?? json.hints ?? json.suggestions,
      6,
      120
    );
    const summary =
      cleanText(json.summary ?? json.overview ?? json.description, 200) ||
      components[0] ||
      flows[0] ||
      "已识别参考图内容";

    return {
      summary,
      imageType: normalizeImageType(json.imageType ?? json.type),
      ocrText,
      components,
      flows,
      designHints,
      mermaid: buildInsightDiagram(components, flows),
      structured: true,
    };
  }

  const fallbackSummary =
    cleanText(text.replace(/^```[\s\S]*?```$/, ""), 200) ||
    "已上传参考图，但未解析出明确内容";
  return {
    summary: fallbackSummary,
    imageType: "other",
    ocrText: [],
    components: [],
    flows: [],
    designHints: [],
    mermaid: buildInsightDiagram([], []),
    structured: false,
  };
}

/** 读取数据库中保存的多模态结果（兼容结构化 JSON 与纯文本） */
export function parseStoredMultimodalInsight(
  raw: string | null | undefined
): MultimodalInsight | null {
  if (!raw || !raw.trim()) return null;
  return parseMultimodalInsight(raw);
}

/** 将结构化理解结果格式化为提示词文本 */
export function formatMultimodalInsight(insight: MultimodalInsight): string {
  const lines = [
    `图片类型：${imageTypeLabel(insight.imageType)}`,
    `内容概述：${insight.summary}`,
  ];
  if (insight.ocrText.length) {
    lines.push(`图中文字（OCR）：\n${insight.ocrText.map((item) => `- ${item}`).join("\n")}`);
  }
  if (insight.components.length) {
    lines.push(`识别到的界面 / 元素：${insight.components.join("、")}`);
  }
  if (insight.flows.length) {
    lines.push(
      `可推断的流程 / 步骤：\n${insight.flows
        .map((item, index) => `${index + 1}. ${item}`)
        .join("\n")}`
    );
  }
  if (insight.designHints.length) {
    lines.push(
      `设计建议：\n${insight.designHints.map((item) => `- ${item}`).join("\n")}`
    );
  }
  lines.push(`建议流程图（Mermaid）：\n${insight.mermaid}`);
  return lines.join("\n");
}

/** 图片资源入库：将 OCR 与视觉理解写入可检索文本 */
export function buildImageResourceText(input: {
  title: string;
  description: string;
  fileName: string;
  insight: MultimodalInsight;
}): string {
  const blocks = [
    input.title,
    input.description,
    `图片文件：${input.fileName}`,
  ].filter(Boolean);
  if (input.insight.ocrText.length) {
    blocks.push(`【OCR 文字】\n${input.insight.ocrText.join("\n")}`);
  }
  blocks.push(`【图片内容理解】\n${input.insight.summary}`);
  if (input.insight.components.length) {
    blocks.push(
      `【识别到的界面 / 元素】\n${input.insight.components.join("、")}`
    );
  }
  if (input.insight.flows.length) {
    blocks.push(
      `【流程 / 步骤】\n${input.insight.flows
        .map((item, index) => `${index + 1}. ${item}`)
        .join("\n")}`
    );
  }
  if (input.insight.designHints.length) {
    blocks.push(
      `【设计建议】\n${input.insight.designHints.join("；")}`
    );
  }
  return blocks.join("\n\n").trim();
}
