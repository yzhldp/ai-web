import {
  truncateText,
  type BuiltInMaterialKind,
  type ExecutionMaterialCategory,
  type GeneratedExecutionTask,
  type PreparedExecutionTask,
  type TaskMaterialRef,
} from "./shared";

export interface BuiltInMaterial {
  id: string;
  title: string;
  description: string;
  content: string;
  kind: BuiltInMaterialKind;
  category: ExecutionMaterialCategory;
  /** 站内静态资源路径或外部网页链接 */
  url: string;
  keywords: string[];
}

/** 方案执行工作区内置资料库：覆盖图片、PDF、文档与网页链接 */
export const BUILT_IN_MATERIALS: BuiltInMaterial[] = [
  {
    id: "doc-prd",
    title: "需求说明（PRD）模板",
    description: "梳理背景问题、目标、核心功能、用户流程与验收标准的完整模板。",
    content: "适合需求解析、功能梳理与原型设计任务，帮助把零散想法整理成可执行的需求说明。",
    kind: "doc",
    category: "learning",
    url: "/execution-library/prd-template.md",
    keywords: ["需求", "痛点", "功能", "原型", "用户流程", "PRD", "范围", "设计", "目标"],
  },
  {
    id: "doc-test-checklist",
    title: "测试与验收清单",
    description: "覆盖功能测试、边界输入、异常处理、安全与验收记录模板。",
    content: "自测和验收前逐项检查，确保核心流程可走通、异常有提示、权限与限流有效。",
    kind: "doc",
    category: "learning",
    url: "/execution-library/test-checklist.md",
    keywords: ["测试", "自测", "验收", "回归", "质量", "用例", "功能", "检查", "bug", "问题"],
  },
  {
    id: "pdf-execution-checklist",
    title: "任务执行与验收检查表",
    description: "可打印的任务执行检查表：启动前准备、过程记录、成果验收与打卡模板。",
    content: "把每个任务拆成目标对齐、资料准备、执行记录、自检与打卡说明，适合所有执行任务参考。",
    kind: "pdf",
    category: "resource",
    url: "/execution-library/execution-checklist.pdf",
    keywords: ["任务", "执行", "验收", "检查表", "交付", "目标", "成果", "打卡", "排期", "风险", "清单"],
  },
  {
    id: "pdf-mvp-worksheet",
    title: "MVP 验证工作纸",
    description: "围绕核心假设、最小实验、用户访谈与验证指标的可填写工作纸。",
    content: "适合最小可用版本、原型验证、商业模式与创业方向验证任务，帮助快速验证需求是否真实。",
    kind: "pdf",
    category: "resource",
    url: "/execution-library/mvp-worksheet.pdf",
    keywords: ["MVP", "最小可行", "最小可用", "验证", "假设", "原型", "实验", "迭代", "种子用户", "商业"],
  },
  {
    id: "img-architecture-map",
    title: "系统架构与技术选型图",
    description: "展示前端、API、业务服务、数据层边界与四步技术选型检查。",
    content: "适合技术选型、架构设计、模块拆分任务，帮助快速确认技术方案是否覆盖核心场景与风险。",
    kind: "image",
    category: "learning",
    url: "/execution-library/architecture-map.svg",
    keywords: ["架构", "技术选型", "模块", "前后端", "接口", "数据库", "技术", "系统", "框架", "方案", "开发"],
  },
  {
    id: "img-task-board",
    title: "任务看板与执行排期图",
    description: "用待执行 / 进行中 / 已完成三列组织任务，并展示里程碑进度。",
    content: "适合排期规划、任务拆解与进度跟踪任务，建议把任务拆到 1-2 天内可以完成并验收。",
    kind: "image",
    category: "learning",
    url: "/execution-library/task-board.svg",
    keywords: ["排期", "任务", "看板", "计划", "里程碑", "进度", "拆解", "阶段", "管理", "里程碑", "执行"],
  },
  {
    id: "img-growth-funnel",
    title: "用户增长漏斗图",
    description: "曝光 → 访问 → 注册 → 付费 → 复购的转化漏斗与每周优化动作。",
    content: "适合获客、转化、运营增长与推广计划任务，帮助定位最需要优先优化的转化环节。",
    kind: "image",
    category: "learning",
    url: "/execution-library/growth-funnel.svg",
    keywords: ["增长", "获客", "转化", "漏斗", "运营", "推广", "营销", "复购", "渠道", "用户", "商业模式"],
  },
  {
    id: "doc-user-interview",
    title: "用户访谈提纲",
    description: "包含访谈目标、对象选择、6 个关键问题与结论整理模板。",
    content: "适合目标用户调研、需求确认、种子用户访谈任务，建议至少访谈 5-8 位真实目标用户。",
    kind: "doc",
    category: "learning",
    url: "/execution-library/user-interview-guide.md",
    keywords: ["用户", "访谈", "调研", "反馈", "目标用户", "痛点", "需求", "种子用户", "价值", "核心价值", "人群"],
  },
  {
    id: "doc-launch-checklist",
    title: "上线发布检查清单",
    description: "覆盖发布前确认、部署检查、上线后验证、回滚预案与交付输出。",
    content: "上线前逐项确认，避免遗漏环境变量、数据库初始化、健康检查与回滚方案。",
    kind: "doc",
    category: "resource",
    url: "/execution-library/launch-checklist.md",
    keywords: ["上线", "发布", "部署", "交付", "运维", "回滚", "检查", "生产", "环境变量", "交付说明", "上线检查"],
  },
  {
    id: "doc-business-model",
    title: "商业模式画布说明",
    description: "九宫格拆解客户细分、价值主张、渠道、收入与成本结构。",
    content: "适合项目定位、商业模式、竞品分析与落地计划任务，帮助验证价值主张与商业化路径。",
    kind: "doc",
    category: "learning",
    url: "/execution-library/business-model-canvas.md",
    keywords: ["商业模式", "画布", "价值主张", "客户细分", "收入", "成本", "竞争", "竞品", "定位", "商业", "差异", "落地"],
  },
  {
    id: "doc-metrics-review",
    title: "数据指标与复盘模板",
    description: "定义激活率、留存率、转化率等指标，并按四步法完成复盘。",
    content: "适合数据验证、效果评估、迭代复盘与运营分析任务，强调用指标与反馈验证假设。",
    kind: "doc",
    category: "learning",
    url: "/execution-library/metrics-review.md",
    keywords: ["数据", "指标", "复盘", "留存", "转化率", "评估", "效果", "分析", "迭代", "反馈"],
  },
  {
    id: "link-mdn",
    title: "MDN Web 开发学习指南",
    description: "Mozilla 官方 Web 开发教程，覆盖 HTML、CSS、JavaScript 与接口基础。",
    content: "前端、后端接口与 Web 实现类任务的首选学习资料，适合技术验证和开发实现阶段查阅。",
    kind: "link",
    category: "learning",
    url: "https://developer.mozilla.org/zh-CN/docs/Learn",
    keywords: ["前端", "后端", "开发", "代码", "接口", "Web", "技术", "实现", "模块", "功能", "HTML", "JavaScript"],
  },
  {
    id: "link-nextjs",
    title: "Next.js 官方学习中心",
    description: "Next.js 全栈开发教程，覆盖路由、数据获取、接口与部署。",
    content: "适合搭建最小可用版本、全栈原型、页面与接口实现任务时参考。",
    kind: "link",
    category: "learning",
    url: "https://nextjs.org/learn",
    keywords: ["Next.js", "全栈", "前端", "开发", "路由", "部署", "原型", "页面", "实现", "最小可用", "自测"],
  },
  {
    id: "link-agile",
    title: "Atlassian 敏捷项目管理指南",
    description: "介绍敏捷迭代、任务拆分、排期与团队协作方法。",
    content: "适合里程碑规划、开发排期、任务管理与团队协作相关任务。",
    kind: "link",
    category: "resource",
    url: "https://www.atlassian.com/agile/project-management",
    keywords: ["项目管理", "排期", "敏捷", "任务", "协作", "迭代", "计划", "进度", "里程碑", "管理"],
  },
  {
    id: "link-yc",
    title: "Y Combinator 创业知识库",
    description: "Y Combinator 公开的创业文章与视频，覆盖用户、产品与增长。",
    content: "适合创业定位、商业模式、用户增长与种子用户验证任务扩展阅读。",
    kind: "link",
    category: "resource",
    url: "https://www.ycombinator.com/library",
    keywords: ["创业", "商业模式", "融资", "增长", "用户", "竞品", "MVP", "最小可行", "产品", "落地", "推广"],
  },
  {
    id: "link-nng",
    title: "Nielsen Norman Group 体验研究文章",
    description: "权威 UX 研究与可用性文章，覆盖用户研究、交互与界面设计。",
    content: "适合原型设计、用户体验、交互优化与可用性测试任务参考。",
    kind: "link",
    category: "learning",
    url: "https://www.nngroup.com/articles/",
    keywords: ["体验", "UI", "交互", "可用性", "原型", "设计", "用户", "测试", "界面", "流程"],
  },
];

const MATERIAL_MAP = new Map(BUILT_IN_MATERIALS.map((item) => [item.id, item]));

export function getBuiltInMaterial(id: string): BuiltInMaterial | undefined {
  return MATERIAL_MAP.get(id);
}

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "to",
  "of",
  "in",
  "on",
  "a",
  "an",
  "is",
  "are",
]);

function extractTerms(text: string): Set<string> {
  const lower = text.toLowerCase();
  const terms = new Set<string>();
  for (const word of lower.match(/[a-z0-9+#.]{2,}/g) ?? []) {
    if (!STOP_WORDS.has(word)) terms.add(word);
  }
  for (const segment of lower.match(/[\u4e00-\u9fa5]{2,}/g) ?? []) {
    for (let index = 0; index < segment.length - 1; index += 1) {
      terms.add(segment.slice(index, index + 2));
    }
  }
  return terms;
}

function queryText(input: {
  title: string;
  description?: string;
  phase?: string;
  tutorial?: string;
}) {
  return [input.title, input.description, input.phase, input.tutorial]
    .filter(Boolean)
    .join(" ");
}

/** 计算任务与内置资料的匹配得分 */
export function scoreBuiltInMaterial(material: BuiltInMaterial, query: string): number {
  const lowerQuery = query.toLowerCase();
  let score = 0;
  for (const keyword of material.keywords) {
    const key = keyword.toLowerCase();
    if (key.length >= 2 && lowerQuery.includes(key)) {
      score += key.length >= 3 ? 6 : 4;
    }
  }
  const materialTerms = extractTerms(
    [material.title, material.description, material.keywords.join(" ")].join(" ")
  );
  const queryTerms = extractTerms(query);
  let overlap = 0;
  for (const term of materialTerms) {
    if (queryTerms.has(term)) overlap += 1;
  }
  score += Math.min(10, overlap * 1.5);
  return score;
}

const DEFAULT_MATERIAL_IDS = ["pdf-execution-checklist", "img-task-board"];

/** 根据任务内容检索最匹配的内置资料（至少返回默认基础资料） */
export function matchBuiltInMaterials(
  input: { title: string; description?: string; phase?: string; tutorial?: string },
  limit = 3
): BuiltInMaterial[] {
  const query = queryText(input);
  const ranked = BUILT_IN_MATERIALS.map((material) => ({
    material,
    score: scoreBuiltInMaterial(material, query),
  }))
    .filter((item) => item.score >= 4)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.material);

  if (ranked.length > 0) return ranked;
  return DEFAULT_MATERIAL_IDS.map((id) => getBuiltInMaterial(id)).filter(
    (item): item is BuiltInMaterial => Boolean(item)
  );
}

export interface MatchableWorkspaceMaterial {
  id: string;
  title: string;
  content?: string;
  category?: string;
}

/** 根据任务内容检索当前工作区中用户添加的资料 */
export function matchUserMaterials(
  input: { title: string; description?: string; phase?: string; tutorial?: string },
  materials: MatchableWorkspaceMaterial[],
  limit = 2
): string[] {
  if (!materials.length) return [];
  const query = queryText(input);
  const lowerQuery = query.toLowerCase();
  const queryTerms = extractTerms(query);

  return materials
    .map((material) => {
      const title = material.title.trim();
      let score = 0;
      const lowerTitle = title.toLowerCase();
      if (title.length >= 2 && lowerQuery.includes(lowerTitle)) score += 6;
      const haystack = `${title} ${material.content ?? ""}`.toLowerCase();
      for (const term of queryTerms) {
        if (term.length >= 2 && haystack.includes(term)) score += 1;
      }
      return { id: material.id, score };
    })
    .filter((item) => item.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.id);
}

/** 生成任务默认教程与执行步骤 */
export function buildTaskTutorial(
  task: Pick<GeneratedExecutionTask, "title" | "description" | "phase">
): { tutorial: string; steps: string[] } {
  const phase = task.phase?.trim() || "当前阶段";
  const goal = task.description?.trim() || `完成「${task.title}」并提交可验证成果`;
  return {
    tutorial: `本任务属于「${phase}」，目标是：${goal}。开始前请对照原方案确认交付物与验收标准，结合下方配套资料推进；完成后整理过程记录、产出物或验证结果，在打卡说明中写清具体动作与证据。`,
    steps: [
      `明确目标：用一句话写清「${task.title}」的交付物与验收标准`,
      "查阅资料：阅读下方配套资料，整理所需信息、工具与前置条件",
      "拆解执行：把任务拆成 2-3 个可完成的小步骤并逐步落实",
      "自检验收：检查产出物是否完整、可验证，补充链接或截图",
      "提交打卡：填写执行成果说明并提交，根据检验反馈继续完善",
    ],
  };
}

function dedupeMaterials(items: BuiltInMaterial[]): BuiltInMaterial[] {
  const seen = new Set<string>();
  const result: BuiltInMaterial[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
    if (result.length >= 3) break;
  }
  return result;
}

/** 为单个任务补齐教程、步骤，并匹配内置资料与用户资料 */
export function enrichExecutionTask(
  task: GeneratedExecutionTask,
  userMaterials: MatchableWorkspaceMaterial[] = []
): PreparedExecutionTask {
  const fallback = buildTaskTutorial(task);
  const tutorial = task.tutorial?.trim()
    ? truncateText(task.tutorial, 700)
    : fallback.tutorial;
  const aiSteps = Array.isArray(task.steps)
    ? task.steps
        .map((step) => (typeof step === "string" ? truncateText(step, 180) : ""))
        .filter(Boolean)
        .slice(0, 6)
    : [];
  const steps = aiSteps.length ? aiSteps : fallback.steps;

  const aiPicked = (task.builtinMaterialIds ?? [])
    .map((id) => getBuiltInMaterial(id))
    .filter((item): item is BuiltInMaterial => Boolean(item));
  const matchedBuiltIn = matchBuiltInMaterials({
    title: task.title,
    description: task.description,
    phase: task.phase,
    tutorial,
  });
  const builtIn = dedupeMaterials([...aiPicked, ...matchedBuiltIn]);
  const matchedUser = matchUserMaterials(
    {
      title: task.title,
      description: task.description,
      phase: task.phase,
      tutorial,
    },
    userMaterials
  );

  const materialRefs: TaskMaterialRef[] = [
    ...builtIn.map((material) => ({ source: "builtin" as const, id: material.id })),
    ...matchedUser.map((id) => ({ source: "material" as const, id })),
  ];

  return {
    title: task.title,
    description: task.description,
    phase: task.phase,
    tutorial,
    steps,
    materialRefs,
  };
}

/** 批量补齐任务教程、步骤与配套资料 */
export function enrichExecutionTasks(
  tasks: GeneratedExecutionTask[],
  userMaterials: MatchableWorkspaceMaterial[] = []
): PreparedExecutionTask[] {
  return tasks.map((task) => enrichExecutionTask(task, userMaterials));
}
