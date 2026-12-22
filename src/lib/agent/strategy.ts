/**
 * Agent 自主决策器
 *
 * 在进入流水线之前评估输入复杂度、迭代/多模态上下文与实时信息需求，
 * 自主决定检索范围、工具组合与是否启用联网搜索；
 * 检索阶段召回不足时自动扩展关键词二次检索，形成可观测的自主编排行为。
 */
import type { AgentDecision, SourceRef } from "./types";

export interface AgentStrategyInput {
  mode: "tool" | "business";
  action?: "generate" | "iterate";
  painPoint: string;
  demand: string;
  idea: string;
  instruction?: string;
  context?: string;
  deep: boolean;
  hasImage?: boolean;
  /** 是否附带音频 / 视频素材上下文 */
  hasMedia?: boolean;
  tavilyConfigured?: boolean;
}

const WEB_INTENT_PATTERN = /(最新|实时|市场|竞品|竞争|政策|法规|价格|定价|融资|趋势|新闻|今年|20\d{2})/;
const COMPLEXITY_HINT_PATTERN =
  /(多端|实时|支付|权限|合规|推荐|大模型|知识库|小程序|国际化|多租户|审批|工作流)/i;
const CONSTRAINT_HINT_PATTERN = /(预算|成本|工期|时间|上线|团队|排期|里程碑)/;

const COMPLEXITY_LABEL: Record<AgentDecision["complexity"], string> = {
  low: "低",
  medium: "中",
  high: "高",
};

export function decideAgentStrategy(input: AgentStrategyInput): AgentDecision {
  const raw = [
    input.painPoint,
    input.demand,
    input.idea,
    input.instruction,
    input.context?.slice(0, 1200),
  ]
    .filter(Boolean)
    .join(" ");

  let score = 0;
  if (raw.length >= 80) score += 1;
  if (raw.length >= 220) score += 1;
  if ((input.idea?.trim().length ?? 0) >= 24) score += 1;
  if (input.mode === "business") score += 1;
  if (input.hasImage) score += 1;
  if (input.hasMedia) score += 1;
  if (input.action === "iterate") score += 1;
  if (COMPLEXITY_HINT_PATTERN.test(raw)) score += 1;
  if (CONSTRAINT_HINT_PATTERN.test(raw)) score += 1;

  const complexity: AgentDecision["complexity"] =
    score >= 5 ? "high" : score >= 3 ? "medium" : "low";
  const retrievalTopK = complexity === "high" ? 8 : complexity === "medium" ? 6 : 4;

  const webSearchRequested =
    WEB_INTENT_PATTERN.test(raw) ||
    (input.mode === "business" &&
      /(目标人群|商业模式|落地计划|用户增长|竞品分析)/.test(raw));
  const webSearchEnabled = Boolean(
    input.deep && webSearchRequested && input.tavilyConfigured
  );

  const toolPlan: string[] = [];
  if (input.deep) {
    toolPlan.push(
      "search_knowledge_base",
      "recommend_tech_stack",
      "estimate_schedule",
      "risk_checklist"
    );
    if (webSearchEnabled) toolPlan.push("web_search");
  }

  const reasons: string[] = [];
  reasons.push(
    input.deep
      ? "用户选择深度模式，启用完整五阶段流水线与工具推理"
      : "快速模式：保留需求解析、知识检索与单次流式生成"
  );
  reasons.push(
    `输入复杂度评估为${COMPLEXITY_LABEL[complexity]}（素材 ${raw.length} 字），检索召回 Top ${retrievalTopK}`
  );
  if (input.action === "iterate") {
    reasons.push("迭代场景：结合历史方案与补充需求重新检索并输出完整方案");
  }
  if (input.hasImage) {
    reasons.push("检测到参考图，先执行多模态理解再解析需求");
  }
  if (input.hasMedia) {
    reasons.push("检测到音视频素材，将结合关键帧与转写文本上下文解析需求");
  }
  if (webSearchEnabled) {
    reasons.push("检测到实时信息需求且已配置 Tavily，自主启用 web_search 联网检索");
  } else if (webSearchRequested && input.deep && !input.tavilyConfigured) {
    reasons.push("检测到实时信息需求但未配置 TAVILY_API_KEY，改用内置知识库与规则推理");
  } else {
    reasons.push("当前需求以内置知识库与确定性工具为主，无需联网搜索");
  }
  reasons.push("若首轮检索召回不足将自动扩展关键词进行二次检索");

  return {
    strategy: input.deep ? "deep" : "fast",
    complexity,
    reasons,
    retrievalTopK,
    toolPlan,
    webSearchEnabled,
    webSearchRequested,
    adaptiveRetrieval: true,
    replanThreshold: 0.28,
  };
}

/** 判断首轮召回是否不足，需要自主扩展检索 */
export function shouldExpandRetrieval(
  sources: { score: number }[],
  threshold = 0.28
): boolean {
  if (sources.length < 2) return true;
  return (sources[0]?.score ?? 0) < threshold;
}

const sourceKey = (source: SourceRef) =>
  `${source.sourceType ?? "knowledge"}:${source.docId}:${source.heading}:${source.content.slice(0, 48)}`;

/** 合并首轮与扩展检索结果，去重后按得分排序 */
export function mergeSourceRefs(
  primary: SourceRef[],
  extra: SourceRef[],
  limit = 8
): SourceRef[] {
  const map = new Map<string, SourceRef>();
  for (const source of [...primary, ...extra]) {
    const key = sourceKey(source);
    const existing = map.get(key);
    if (!existing || source.score > existing.score) {
      map.set(key, source);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
