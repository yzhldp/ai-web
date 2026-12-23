/**
 * 站内悬浮助手「点子」知识库与路由目录
 *
 * - 统一的页面路由目录：本地意图、服务端 Prompt、AI 回复解析与前端跳转共用同一份数据；
 * - 本地 FAQ + 导航指令识别，不依赖大模型也能用；
 * - 导航意图区分「明确跳转」与「功能提问」，命中多个页面时主动澄清而不乱跳；
 * - 解析 AI 回复中的 [[NAV:id]] 标记，兼容 /path、中文名称等容错写法。
 */

export type AssistantRouteId =
  | "home"
  | "tool"
  | "business"
  | "execution"
  | "resources"
  | "evaluation"
  | "courses"
  | "profile";

export interface AssistantRoute {
  id: AssistantRouteId;
  path: string;
  label: string;
  description: string;
  hint?: string;
  keywords: string[];
}

export interface AssistantNavigation {
  id: AssistantRouteId;
  path: string;
  label: string;
}

export const ASSISTANT_ROUTES: AssistantRoute[] = [
  {
    id: "home",
    path: "/home",
    label: "首页",
    description: "项目介绍、今日灵感模板、社区动态与使用入口",
    keywords: ["首页", "回到首页", "主页面", "主页", "/home", "home"],
  },
  {
    id: "tool",
    path: "/tool",
    label: "工具创新工作台",
    description: "软件产品方案生成，支持痛点/需求/灵感输入、多模态素材、五阶段 Agent 与知识库标签",
    hint: "需要查看检索评测时，点击工作台右侧「知识库」标签即可。",
    keywords: [
      "工具创新",
      "工具创新工作台",
      "工具工作台",
      "工具页面",
      "软件创新",
      "/tool",
      "tool",
    ],
  },
  {
    id: "business",
    path: "/business",
    label: "创业创新工作台",
    description: "商业项目方案生成，覆盖目标用户、商业模式、成本收益与市场风险",
    keywords: [
      "创业创新",
      "创业创新工作台",
      "商业创新",
      "商业工作台",
      "创业工作台",
      "创业页面",
      "商业页面",
      "商业项目",
      "/business",
      "business",
    ],
  },
  {
    id: "execution",
    path: "/execution",
    label: "方案执行工作区",
    description: "将方案拆解为可执行任务，支持打卡、AI 成果检验与资料沉淀",
    hint: "进入后可以选择已有方案，拆解任务并完成打卡。",
    keywords: [
      "方案执行",
      "执行工作区",
      "执行任务",
      "任务打卡",
      "执行页面",
      "执行",
      "打卡",
      "/execution",
      "execution",
    ],
  },
  {
    id: "resources",
    path: "/resources",
    label: "资源库",
    description: "上传 PDF、Word、文本或图片并自动切块，展示内置领域知识库",
    hint: "上传的资料与内置知识库会在生成方案时一起参与检索。",
    keywords: [
      "资源库",
      "资源页面",
      "我的资源",
      "资料库",
      "上传资料",
      "上传文件",
      "内置知识库",
      "知识库",
      "/resources",
      "resources",
    ],
  },
  {
    id: "evaluation",
    path: "/evaluation",
    label: "评测中心",
    description: "RAG 100 条标注评测、四通道消融、Agent/Critic A/B、模型能力与离线基准",
    hint: "可在评测中心一键运行评测并导出 Markdown 报告。",
    keywords: [
      "评测中心",
      "能力评测",
      "评测页面",
      "检索评测",
      "离线基准",
      "公开基准",
      "评测",
      "评估",
      "/evaluation",
      "evaluation",
    ],
  },
  {
    id: "courses",
    path: "/courses",
    label: "课程与导师空间",
    description: "教师建课与邀请码加入、成员过程指标、AI 导师简报与过程评估报告导出",
    hint: "教师可以复制邀请码邀请学生加入课程。",
    keywords: [
      "课程中心",
      "课程页面",
      "导师空间",
      "课程与导师",
      "我的课程",
      "课程",
      "导师",
      "/courses",
      "courses",
    ],
  },
  {
    id: "profile",
    path: "/profile",
    label: "个人主页",
    description: "历史方案、我的方案管理、头像昵称与个人资料",
    keywords: [
      "个人主页",
      "我的主页",
      "个人中心",
      "我的方案",
      "历史方案",
      "个人资料",
      "/profile",
      "profile",
    ],
  },
];

interface FaqEntry {
  keywords: string[];
  answer: string;
}

const FAQS: FaqEntry[] = [
  {
    keywords: ["怎么用", "怎么使用", "如何使用", "使用步骤", "上手", "怎么开始"],
    answer:
      "三步开始：\n1. 进入「工具创新」或「创业创新」\n2. 填写痛点 / 需求，或点「填入示例」\n3. 点击「创新合成」，等待五阶段完成。",
  },
  {
    keywords: ["功能", "能做什么", "可以做什么", "介绍", "是什么"],
    answer:
      "我可以帮你：\n· 五阶段生成项目方案（工具创新 / 创业创新）\n· 知识库检索与引用、资源上传切块\n· 技术选型 / 排期 / 风险工具、方案质检与架构图\n· 方案迭代、保存与导出\n· 方案执行任务拆解与打卡\n· 课程建课、邀请码加入与 AI 导师简报\n· 评测中心运行检索消融与离线基准",
  },
  {
    keywords: ["区别", "不同", "对比", "工具创新和创业"],
    answer:
      "工具创新偏软件产品：功能、技术栈、模块与排期。\n创业创新偏商业项目：目标用户、商业模式、成本收益与市场风险。",
  },
  {
    keywords: [
      "没接ai能做什么",
      "没接ai",
      "没有ai",
      "离线",
      "没配置",
      "没有密钥",
      "密钥",
      "未接入",
    ],
    answer:
      "没接 AI 也能用：\n· 我可以回答项目使用问题\n· 可以帮你跳转到工具创新、创业创新、方案执行、资源库、评测中心、课程与个人主页\n· 方案生成需要配置 DEEPSEEK_API_KEY / DASHSCOPE_API_KEY 等密钥。",
  },
  {
    keywords: ["安全", "隐私", "数据", "泄露", "权限"],
    answer:
      "私有方案仅本人与课程导师可见；手机号 / 邮箱 / 身份证会脱敏；AI 调用记录只保留摘要并写入审计日志；上传文件会校验内容类型。",
  },
  {
    keywords: ["rag", "知识库", "检索", "引用", "依据", "来源"],
    answer:
      "知识库采用 BM25 + 稀疏向量混合检索并叠加特征重排；100 条标注集默认通道 Recall@6 96.7%、拒答准确率 100%；生成内容用 [编号] 标注依据并可回查原文。",
  },
  {
    keywords: ["评测", "基准", "消融", "recall", "mrr", "ndcg"],
    answer:
      "评测中心集中展示 100 条标注集 RAG 评测、四通道消融（混合+重排 96.7% vs 混合 94.3% vs BM25 91.9% vs 向量 81.1%）、Agent 初稿/Critic 自修订 A/B、模型能力评测与安全/多模态/音视频等离线基准，可一键导出报告。",
  },
  {
    keywords: ["方案执行", "执行", "打卡", "任务拆解", "执行工作区", "怎么执行"],
    answer:
      "进入「方案执行」工作区后：\n1. 选择一份已生成方案并创建执行工作区\n2. 系统拆解任务并可匹配教程、资料\n3. 完成任务后打卡，AI 会检验成果并给出通过/待改进建议。",
  },
  {
    keywords: ["课程", "导师", "邀请码", "建课", "试点"],
    answer:
      "在「课程与导师空间」中，教师可以建课并生成 6 位邀请码，学生凭邀请码加入；系统汇总成员方案、任务完成率与 AI 检验均分，教师可生成 AI 导师简报并导出过程评估报告。",
  },
  {
    keywords: ["资源", "资源库", "上传", "文档", "图片", "ocr"],
    answer:
      "在「资源库」页可上传 PDF、DOCX、文本、Markdown、CSV、JSON 或图片；系统自动抽取文字（图片支持视觉 OCR）并切块，生成方案时会与内置知识库一起参与检索。",
  },
  {
    keywords: ["音视频", "音频", "视频", "关键帧", "语音转写", "转写"],
    answer:
      "工作台支持上传音频/视频：视频会在浏览器端从候选帧中过滤黑屏、过曝与低细节画面后生成关键帧故事板，并可显示进度与取消；音频可调用可选转写服务，未配置时也可以手动填写转写文本。",
  },
  {
    keywords: ["质检", "评分", "质量", "分数"],
    answer:
      "深度模式会从需求覆盖度、技术可行性、落地可执行性、创新性、风险完整性五个维度评分，并给出改进建议与架构图。",
  },
  {
    keywords: ["迭代", "补充需求", "修改方案", "优化方案"],
    answer:
      "生成方案后，在下方输入补充需求并发送；系统会重新执行完整 Agent 工作流，并同步刷新依据、质检和架构图。",
  },
  {
    keywords: ["保存", "导出", "下载", "pdf", "word", "markdown"],
    answer:
      "方案会自动保存到个人主页；详情页支持导出 Markdown，也可以用「打印 / PDF」另存为 PDF。",
  },
  {
    keywords: [
      "模型",
      "供应商",
      "切换",
      "deepseek",
      "qwen",
      "通义",
      "智谱",
      "glm",
      "kimi",
      "豆包",
      "文心",
      "混元",
      "星火",
      "minimax",
      "硅基流动",
      "故障",
    ],
    answer:
      "支持 DeepSeek、通义千问、智谱 GLM、Kimi、豆包、文心一言、腾讯混元、讯飞星火、MiniMax、阶跃星辰、零一万物、百川、商汤、硅基流动等国内平台，以及本地 Ollama；主供应商失败会自动切换，并在工作台显示切换次数。",
  },
  {
    keywords: ["架构图", "mermaid", "流程图"],
    answer: "生成方案后会输出 Mermaid 架构图，可缩放查看并导出 SVG。",
  },
  {
    keywords: ["收费", "价格", "多少钱", "免费"],
    answer: "当前为参赛演示版本，功能免费使用；实际部署成本主要来自模型 Token 与服务器资源。",
  },
  {
    keywords: ["评论", "交流"],
    answer: "方案详情页支持评论；公开方案可被其他登录用户浏览与评论，私有方案仅作者与课程导师可见。",
  },
];

export const QUICK_QUESTIONS = [
  "怎么使用这个项目？",
  "工具创新和创业创新有什么区别？",
  "没接 AI 能做什么？",
  "跳转到个人主页",
];

export const OFFLINE_FALLBACK =
  "我现在处于离线问答模式，但还能帮你：\n· 介绍项目功能与使用步骤\n· 说明知识库、评测、执行工作区、课程与导出能力\n· 跳转到工具创新 / 创业创新 / 方案执行 / 资源库 / 评测中心 / 课程 / 个人主页\n配置模型密钥后，我就能生成完整方案。";

export interface LocalIntentResult {
  reply: string;
  path?: string;
  /** 命中的路由 id（便于调用方与测试判断） */
  routeId?: AssistantRouteId;
  /** 多个页面同时命中、需要用户澄清 */
  clarify?: boolean;
}

export interface NavigationIntent {
  route: AssistantRoute | null;
  ambiguous: AssistantRoute[];
  explicit: boolean;
}

export interface AssistantReplyParse {
  reply: string;
  navigation: AssistantNavigation | null;
  /** 回复中出现的标记数量（含无效标记） */
  markerCount: number;
}

const STRONG_NAV_RE =
  /(跳转|跳转到|打开|进入|带我去|带我到|切换到|切到|导航到|导航|前往|转到|回到|返回|直达|去往|查看)/;
const WEAK_NAV_RE =
  /(^去|去(工具|创业|个人|首页|执行|资源|评测|课程|知识库|主页))/;
const INFORMATIONAL_RE =
  /(怎么用|怎么使用|如何使用|有什么区别|区别|是什么|能做什么|可以做什么|功能介绍|为什么|如何|怎么)/;

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[\s，。！？、,.!?：:；;"'“”‘’()（）【】[\]<>]/g, "");
}

function routeKeywords(route: AssistantRoute): string[] {
  return [
    route.id,
    route.path,
    route.label,
    ...route.keywords,
  ].map((item) => normalize(item));
}

function scoreRoute(text: string, route: AssistantRoute): number {
  const keywords = Array.from(new Set(routeKeywords(route))).filter(Boolean);
  let total = 0;
  for (const keyword of keywords) {
    if (!keyword) continue;
    if (text === keyword) {
      total += keyword.length * 3;
    } else if (text.includes(keyword)) {
      total += keyword.length;
    }
  }
  return total;
}

function scoreFaq(text: string, entry: FaqEntry): number {
  return entry.keywords.reduce(
    (total, keyword) => {
      const normalized = normalize(keyword);
      return text.includes(normalized) ? total + normalized.length : total;
    },
    0
  );
}

function toNavigation(route: AssistantRoute): AssistantNavigation {
  return { id: route.id, path: route.path, label: route.label };
}

/** 根据路由 id、路径、标签或别名解析页面 */
export function resolveAssistantRoute(raw: string | null | undefined): AssistantRoute | null {
  const token = normalize((raw ?? "").trim());
  if (!token) return null;
  for (const route of ASSISTANT_ROUTES) {
    if (routeKeywords(route).some((keyword) => keyword === token)) {
      return route;
    }
  }
  return null;
}

/** 根据当前访问路径获取页面信息（忽略 query 与末尾斜杠） */
export function getAssistantRouteByPath(pathname: string | null | undefined): AssistantRoute | null {
  const clean = (pathname ?? "").split("?")[0].replace(/\/+$/, "") || "/";
  return ASSISTANT_ROUTES.find((route) => route.path === clean) ?? null;
}

/** 识别导航意图：明确跳转动词、精确页面名、歧义路由 */
export function detectNavigationIntent(raw: string): NavigationIntent {
  const text = normalize(raw);
  if (!text) return { route: null, ambiguous: [], explicit: false };
  const explicit = STRONG_NAV_RE.test(text) || WEAK_NAV_RE.test(text);
  const scored = ASSISTANT_ROUTES.map((route) => ({
    route,
    score: scoreRoute(text, route),
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (!scored.length) return { route: null, ambiguous: [], explicit };

  const exactMatches = scored.filter((item) => {
    const keywords = Array.from(new Set(routeKeywords(item.route)));
    return keywords.includes(text);
  });
  if (exactMatches.length === 1) {
    return { route: exactMatches[0].route, ambiguous: [], explicit: true };
  }

  const top = scored[0];
  const ambiguous = scored
    .filter((item) => top.score - item.score <= 1)
    .map((item) => item.route);
  if (ambiguous.length > 1 && explicit) {
    return { route: null, ambiguous, explicit };
  }
  return { route: top.route, ambiguous: [], explicit };
}

/** 生成导航回复；若已位于目标页面则不再返回路径，避免重复跳转 */
export function buildNavigationReply(
  route: AssistantRoute,
  currentPath?: string | null
): LocalIntentResult {
  const current = getAssistantRouteByPath(currentPath);
  if (current?.path === route.path) {
    return {
      reply: `你已经在「${route.label}」页面了，无需再次跳转。${route.hint ?? ""}`.trim(),
      routeId: route.id,
    };
  }
  return {
    reply: `已为你打开「${route.label}」。${route.hint ?? ""}`.trim(),
    path: route.path,
    routeId: route.id,
  };
}

/** 本地意图识别：明确导航优先；功能提问优先 FAQ；歧义导航主动澄清 */
export function matchLocalIntent(
  raw: string,
  options: { currentPath?: string | null } = {}
): LocalIntentResult | null {
  const text = normalize(raw);
  if (!text) return null;

  const nav = detectNavigationIntent(raw);
  const faqRanked = FAQS.map((entry) => ({
    entry,
    hits: scoreFaq(text, entry),
  }))
    .filter((item) => item.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  const bestFaq = faqRanked[0];

  if (nav.explicit) {
    if (nav.ambiguous.length > 1) {
      const labels = nav.ambiguous.map((route) => `「${route.label}」`).join(" 或 ");
      return {
        reply: `你同时提到了多个页面：${labels}。请直接说「打开某个页面」，我再帮你跳转。`,
        clarify: true,
      };
    }
    if (nav.route) {
      return buildNavigationReply(nav.route, options.currentPath);
    }
  }

  const isInformational = INFORMATIONAL_RE.test(text) || /[？?]/.test(raw);
  if (bestFaq && (isInformational || !nav.route)) {
    return { reply: bestFaq.entry.answer };
  }
  if (nav.route && nav.ambiguous.length === 0) {
    return buildNavigationReply(nav.route, options.currentPath);
  }
  if (bestFaq) {
    return { reply: bestFaq.entry.answer };
  }
  return null;
}

const NAV_MARKER_RE = /\[\[\s*NAV\s*[:：]\s*([^\]\n]{1,60}?)\s*\]\]/gi;

/**
 * 解析 AI 回复中的导航标记：
 * - 支持 [[NAV:tool]]、[[NAV:/tool]]、[[NAV:工具创新工作台]]、[[NAV:tool|工具创新]];
 * - 多个互相冲突的标记不做跳转，仅清理标记文本；
 * - 未识别的标记会被清理但不产生导航。
 */
export function parseAssistantReply(raw: string): AssistantReplyParse {
  const source = typeof raw === "string" ? raw : "";
  const routes: AssistantRoute[] = [];
  let markerCount = 0;
  for (const match of source.matchAll(NAV_MARKER_RE)) {
    markerCount += 1;
    const token = match[1].split(/[|｜]/)[0].trim();
    const route = resolveAssistantRoute(token);
    if (route && !routes.some((item) => item.id === route.id)) {
      routes.push(route);
    }
  }
  let reply = source.replace(NAV_MARKER_RE, "");
  // 容错处理模型输出到一半被截断或格式错误的 NAV 标记
  reply = reply.replace(/\[\[\s*NAV\s*[:：]?[\s\S]*$/i, "").trim();
  return {
    reply,
    navigation: routes.length === 1 ? toNavigation(routes[0]) : null,
    markerCount,
  };
}

/** 未命中本地意图时，根据页面路由目录生成 AI 系统提示词 */
export function buildAssistantSystemPrompt(currentPath?: string | null): string {
  const currentRoute = getAssistantRouteByPath(currentPath);
  const routeLines = ASSISTANT_ROUTES.map(
    (route) => `- ${route.id}（${route.path}，${route.label}）：${route.description}`
  ).join("\n");
  return `你是「创意雏形合成助手」的站内悬浮助手「点子」，回答必须简洁、准确、不超过 120 字。

项目事实：
- 两大模式：工具创新（软件开发方案）、创业创新（商业方案）。
- 工作流：需求解析 → 知识检索 → 工具推理 → 方案生成 → Critic 自修订 → 质检与架构图。
- 支持方案迭代、知识库检索与引用（100 条标注评测，混合+重排 Recall@6 96.7%）、AI 审计、Markdown/PDF 导出。
- 方案支持公开 / 私有；公开方案可被其他登录用户浏览与评论，私有方案仅作者与课程导师可见。
- 方案执行工作区支持任务拆解、打卡、AI 成果检验与资料沉淀。
- 资源库支持上传 PDF / 文档 / 文本 / 图片（图片 OCR）。
- 工作台支持参考图结构化理解、语音输入、音频转写（可选）与视频关键帧故事板，并过滤低质量帧、支持进度与取消。
- 课程与导师空间支持邀请码建课、过程指标、AI 导师简报与过程评估报告导出。
- 评测中心支持 RAG 评测与四通道消融、Agent/Critic A/B、模型能力评测与离线基准。
- 悬浮助手支持上传图片识别（会先由视觉模型提取内容概述、OCR 文字、界面元素与可能流程），也支持选中任意页面文字后确认填入对话框再提问。
- 未接 AI 时仍支持本地 FAQ 与页面跳转。

可选页面路由（只能使用这些 id 输出导航标记）：
${routeLines}
${currentRoute ? `用户当前位于：${currentRoute.label}（${currentRoute.path}）。若用户要求去当前页，可提示已在当前页。` : ""}

导航规则：
1. 只有当用户明确要求“跳转 / 打开 / 进入 / 去 / 带我去”某个页面时，才在回答末尾追加一个标记，例如 [[NAV:evaluation]]；
2. 只能输出上面列出的路由 id，不要输出路径、中文名称或自行编造 id；
3. 一次只输出一个 NAV 标记，不要在解释功能时附带 NAV 标记；
4. 如果用户同时提到多个页面且没有明确目标，请先反问，不要输出 NAV 标记；
5. 其余问题直接回答，不输出任何 NAV 标记；
6. 不编造本站没有的功能。`;
}
