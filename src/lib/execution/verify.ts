import {
  clampScore,
  truncateText,
  type ExecutionVerifyReport,
} from "./shared";

export interface TaskVerificationInput {
  taskTitle: string;
  taskDescription: string;
  planContext: string;
  note: string;
  evidenceUrl?: string;
}

/** 构建 AI 检验任务成果的提示词 */
export function buildVerifyPrompts(input: TaskVerificationInput): {
  system: string;
  prompt: string;
} {
  const system = `你是一位严谨的项目执行成果检验员。用户会提交某项任务的打卡说明与可选成果链接，请结合原方案和任务要求判断成果是否真实、具体并达到可验收标准。
请严格输出 JSON 对象，不要输出任何解释文字或 Markdown 围栏，格式如下：
{"score":85,"passed":true,"summary":"一句话总体评价","strengths":["做得好的点"],"suggestions":["可改进建议"]}
评分规则：
1. score 为 0-100 的整数，可从成果完整性、具体证据、与任务目标的匹配度、可验证性四个维度综合判断；
2. 60 分及以上才可通过（passed 为 true），描述空泛、缺乏产出物或与任务无关时应判定不通过；
3. summary 不超过 100 字；strengths 与 suggestions 各 1-3 条，简洁具体。`;

  const prompt = `原方案上下文（截取）：
${input.planContext.slice(0, 4000) || "未提供方案上下文"}

当前任务：${input.taskTitle}
任务要求：${input.taskDescription || "按方案目标完成并提交可验证成果"}
成果链接：${input.evidenceUrl?.trim() || "未提供"}

用户打卡说明：
${input.note}`;

  return { system, prompt };
}

function extractJson(text: string): unknown | null {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as unknown;
  } catch {
    return null;
  }
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => truncateText(item, 160))
    .filter(Boolean)
    .slice(0, 5);
}

/** 解析 AI 检验结果，格式不合法时返回 null */
export function parseVerifyResult(text: string): ExecutionVerifyReport | null {
  const parsed = extractJson(text);
  if (!parsed || typeof parsed !== "object") return null;
  const record = parsed as Record<string, unknown>;
  const score = clampScore(record.score);
  const rawPassed = typeof record.passed === "boolean" ? record.passed : undefined;
  const passed = rawPassed ?? score >= 70;
  const summary =
    typeof record.summary === "string" && record.summary.trim()
      ? truncateText(record.summary, 240)
      : passed
        ? "任务成果通过检验，可继续推进下一项任务。"
        : "任务成果仍需补充具体证据与产出说明。";
  const strengths = normalizeStringList(record.strengths);
  const suggestions = normalizeStringList(record.suggestions);
  if (!strengths.length && passed) strengths.push("已提交可验证的执行成果");
  if (!suggestions.length && !passed) suggestions.push("补充更具体的产出物、数据或验证过程后重新打卡");

  return { score, passed, summary, strengths, suggestions };
}

/** AI 不可用时的本地基础校验：依据描述完整度、证据链接与结构化信息给出规则评分 */
export function localVerifyTask(input: TaskVerificationInput): ExecutionVerifyReport {
  const note = input.note.trim();
  const compact = note.replace(/\s+/g, "");
  let score = 40;

  if (compact.length >= 15) score += 10;
  if (compact.length >= 40) score += 10;
  if (compact.length >= 100) score += 10;
  if (input.evidenceUrl?.trim()) score += 10;

  const actionKeywords = [
    "完成",
    "实现",
    "测试",
    "验证",
    "部署",
    "上线",
    "产出",
    "输出",
    "结果",
    "数据",
    "文档",
    "代码",
    "反馈",
    "复盘",
  ];
  const matchedKeywords = actionKeywords.filter((keyword) => note.includes(keyword));
  score += Math.min(20, matchedKeywords.length * 5);

  const hasNumbers = /\d/.test(note);
  if (hasNumbers) score += 5;
  if (/\n/.test(note) || /(^|\n)\s*(?:\d+[.、)]|[-*•])/.test(note)) score += 5;

  const titleBigrams = input.taskTitle
    .replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, "")
    .match(/[\u4e00-\u9fa5a-zA-Z0-9]{2}/g);
  if (titleBigrams?.some((token) => note.includes(token))) score += 10;

  if (compact.length < 8) score = Math.min(score, 50);
  score = clampScore(score);
  const passed = score >= 60;

  const strengths: string[] = [];
  if (compact.length >= 20) strengths.push("执行过程描述较具体");
  if (input.evidenceUrl?.trim()) strengths.push("附带了成果参考链接");
  if (matchedKeywords.length >= 2) strengths.push("覆盖了关键执行动作与产出");
  if (hasNumbers) strengths.push("包含可量化的结果或数据");
  if (!strengths.length) strengths.push("已记录本次打卡");

  const suggestions: string[] = [];
  if (compact.length < 40) suggestions.push("补充更具体的执行过程、产出物或验证方式");
  if (!input.evidenceUrl?.trim()) suggestions.push("如有文档、代码仓库或测试截图，建议补充成果链接");
  if (matchedKeywords.length < 2) suggestions.push("说明你如何验证成果（例如测试结果、数据指标或用户反馈）");
  if (passed && suggestions.length === 0) suggestions.push("可把本次成果沉淀到工作区资料库，方便后续复盘");

  return {
    score,
    passed,
    summary: passed
      ? "执行成果描述较完整，已通过基础校验，可继续推进下一项任务。"
      : "成果描述还不够具体，建议补充产出物与验证依据后重新打卡。",
    strengths: strengths.slice(0, 3),
    suggestions: suggestions.slice(0, 3),
  };
}
