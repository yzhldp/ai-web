import {
  truncateText,
  type GeneratedExecutionTask,
} from "./shared";
import { BUILT_IN_MATERIALS, getBuiltInMaterial } from "./library";

export interface ExecutionPlanContext {
  mode: string;
  painPoint: string;
  demand: string;
  idea: string;
  content: string;
}

/** 根据方案生成工作区标题 */
export function deriveWorkspaceTitle(plan: ExecutionPlanContext): string {
  const source = [plan.painPoint, plan.demand, plan.idea]
    .map((item) => item.trim())
    .find(Boolean);
  if (source) return truncateText(source, 32);

  const heading = plan.content
    .split("\n")
    .map((line) => line.replace(/^#+\s*/, "").trim())
    .find(Boolean);
  return heading ? truncateText(heading, 32) : "方案执行";
}

/** 构建 AI 任务拆解提示词 */
export function buildTaskGenerationPrompt(plan: ExecutionPlanContext): {
  system: string;
  prompt: string;
} {
  const materialCatalog = BUILT_IN_MATERIALS.map(
    (item) =>
      `- ${item.id}｜${item.title}｜${item.description}｜关键词：${item.keywords.join("、")}`
  ).join("\n");

  const system = `你是一位项目执行教练，负责把已经生成的项目方案拆解成可逐项打卡验收的执行任务，并为每个任务编写详细教程与步骤、匹配内置资料。
请严格输出 JSON 对象，不要输出任何解释文字或 Markdown 围栏，格式如下：
{"tasks":[{"title":"任务标题","description":"具体交付物与验收要点","phase":"所属阶段或模块","tutorial":"详细教程说明（80-200字）","steps":["步骤1","步骤2","步骤3"],"builtinMaterialIds":["资料ID"]}]}
要求：
1. 生成 5-8 个任务，按执行顺序排列，标题使用动词开头、不超过 30 字；
2. description 写明可验证的产出物或完成标准，不超过 120 字；
3. phase 使用方案中的阶段、模块或时间节点名称；
4. tutorial 写清本任务怎么做、关键注意事项和验收要点，80-200 字；
5. steps 给出 3-5 条按顺序执行的具体步骤，每条不超过 60 字；
6. builtinMaterialIds 从下方「可用内置资料」中选择 1-3 个最匹配的 id；只能使用列表中的 id，没有合适资料时可留空；
7. 任务必须紧扣方案内容，不要编造方案之外的无关需求。

可用内置资料：
${materialCatalog}`;

  const prompt = `方案模式：${plan.mode === "business" ? "创业创新" : "工具创新"}
痛点描述：${plan.painPoint || "未填写"}
需求描述：${plan.demand || "未填写"}
奇思妙想：${plan.idea || "未填写"}

方案正文（截取）：
${plan.content.slice(0, 8000)}`;

  return { system, prompt };
}

function extractJson(text: string): unknown | null {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  const objectStart = cleaned.indexOf("{");
  const arrayStart = cleaned.indexOf("[");
  let start = -1;
  let endChar = "}";
  if (objectStart === -1 && arrayStart === -1) return null;
  if (objectStart === -1 || (arrayStart !== -1 && arrayStart < objectStart)) {
    start = arrayStart;
    endChar = "]";
  } else {
    start = objectStart;
    endChar = "}";
  }
  const end = cleaned.lastIndexOf(endChar);
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as unknown;
  } catch {
    return null;
  }
}

/** 解析模型输出的任务 JSON；格式无效时返回空数组 */
export function parseGeneratedTasks(text: string): GeneratedExecutionTask[] {
  const parsed = extractJson(text);
  if (!parsed) return [];

  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { tasks?: unknown }).tasks)
      ? (parsed as { tasks: unknown[] }).tasks
      : [];
  if (!rawList.length) return [];

  const seen = new Set<string>();
  const tasks: GeneratedExecutionTask[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const title = typeof record.title === "string" ? truncateText(record.title, 80) : "";
    if (title.length < 2 || seen.has(title)) continue;
    seen.add(title);
    const description =
      typeof record.description === "string" ? truncateText(record.description, 500) : "";
    const phase = typeof record.phase === "string" ? truncateText(record.phase, 40) : "";
    const tutorial =
      typeof record.tutorial === "string" ? truncateText(record.tutorial, 700) : "";
    const steps = Array.isArray(record.steps)
      ? record.steps
          .filter((step): step is string => typeof step === "string")
          .map((step) => truncateText(step, 180))
          .filter(Boolean)
          .slice(0, 6)
      : [];
    const builtinMaterialIds = Array.isArray(record.builtinMaterialIds)
      ? record.builtinMaterialIds
          .filter((id): id is string => typeof id === "string")
          .map((id) => id.trim())
          .filter((id) => Boolean(getBuiltInMaterial(id)))
          .slice(0, 3)
      : [];
    tasks.push({
      title,
      description,
      phase,
      ...(tutorial ? { tutorial } : {}),
      ...(steps.length ? { steps } : {}),
      ...(builtinMaterialIds.length ? { builtinMaterialIds } : {}),
    });
    if (tasks.length >= 8) break;
  }
  return tasks;
}

function cleanMarkdownLine(line: string): string {
  return line
    .replace(/\*\*|__|`/g, "")
    .replace(/^[-*•]\s*/, "")
    .replace(/^\d+[.、)]\s*/, "")
    .replace(/^#+\s*/, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** 无 AI 时按方案 Markdown 结构提取基础执行任务 */
export function fallbackTasksFromPlan(plan: ExecutionPlanContext): GeneratedExecutionTask[] {
  const lines = plan.content.split(/\r?\n/);
  let currentPhase = "";
  const preferred: { title: string; phase: string }[] = [];
  const others: { title: string; phase: string }[] = [];
  const phaseKeywords = /(排期|计划|功能|模块|里程碑|步骤|落地|验收|任务|阶段)/;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/^#{1,6}\s+/.test(line)) {
      const heading = cleanMarkdownLine(line);
      if (heading) currentPhase = heading.slice(0, 40);
      continue;
    }
    if (line.includes("本方案仅为创意参考")) continue;

    const bullet = line.match(/^(?:[-*•]|\d+[.、)])\s+(.+)/);
    if (!bullet) continue;
    const title = cleanMarkdownLine(bullet[1]);
    if (title.length < 4 || title.length > 80) continue;
    const entry = {
      title: truncateText(title, 60),
      phase: currentPhase || "执行任务",
    };
    if (phaseKeywords.test(currentPhase)) preferred.push(entry);
    else others.push(entry);
  }

  const picked = [...preferred, ...others];
  const seen = new Set<string>();
  const unique = picked.filter((item) => {
    const key = item.title.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const tasks: GeneratedExecutionTask[] = unique.slice(0, 8).map((item) => ({
    title: item.title,
    description: `来自方案章节「${item.phase}」，请完成后提交执行成果说明。`,
    phase: item.phase,
  }));

  const defaults =
    plan.mode === "business"
      ? [
          { title: "明确目标用户与核心价值", phase: "启动准备" },
          { title: "完成最小可行产品验证", phase: "落地验证" },
          { title: "收集种子用户反馈并迭代", phase: "落地验证" },
          { title: "梳理商业模式与推广计划", phase: "商业化" },
        ]
      : [
          { title: "明确核心目标与验收标准", phase: "启动准备" },
          { title: "完成关键模块原型与技术验证", phase: "开发实现" },
          { title: "开发最小可用版本并完成自测", phase: "开发实现" },
          { title: "整理交付说明与上线检查清单", phase: "交付上线" },
        ];

  for (const item of defaults) {
    if (tasks.length >= 4) break;
    if (seen.has(item.title.toLowerCase())) continue;
    tasks.push({
      title: item.title,
      description: `围绕方案目标推进「${item.title}」，完成后提交可验证成果。`,
      phase: item.phase,
    });
  }

  return tasks.slice(0, 8);
}
