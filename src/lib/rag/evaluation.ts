/**
 * RAG 检索质量评测
 *
 * 使用内置标注集计算多档 Recall@K、HitRate、MRR、Precision@6、nDCG@6 与拒答准确率，
 * 为「检索是否真正有效」提供可复现、可对比的量化证据。
 *
 * 标注集覆盖四类查询：
 * - single：单文档事实型问题；
 * - multi：需要跨文档综合的问题；
 * - paraphrase：口语化 / 同义改写；
 * - no-answer：领域外问题，系统应拒绝给出知识库依据。
 */

import { searchKnowledge, type RetrievalMode } from "./index";

export type EvalCategory = "single" | "multi" | "paraphrase" | "no-answer";

export const EVAL_CATEGORY_LABELS: Record<EvalCategory, string> = {
  single: "单文档",
  multi: "多文档",
  paraphrase: "同义改写",
  "no-answer": "无答案应拒答",
};

interface EvalCase {
  query: string;
  expectedDocIds: string[];
  category: EvalCategory;
}

/**
 * 领域外问题的「应拒答」判定阈值：
 * Top-1 融合得分低于该值视为没有可靠依据，应明确拒答而不是编造。
 * 阈值由 8 条无答案样本与 40 条有答案样本的得分分布共同确定。
 */
export const REFUSAL_SCORE_THRESHOLD = 0.3;

/**
 * 实词覆盖率阈值：领域外问题往往只命中「如何」「推荐」等单个泛词，
 * 覆盖率过低时应拒答，即使融合得分被 BM25 归一化抬高。
 */
export const REFUSAL_COVERAGE_THRESHOLD = 0.34;

export const RAG_EVAL_CASES: EvalCase[] = [
  // ===== 单文档（20）=====
  { query: "小团队开发排期怎么估算", expectedDocIds: ["schedule-and-team"], category: "single" },
  { query: "RAG 检索增强怎么做", expectedDocIds: ["ai-app-architecture"], category: "single" },
  { query: "如何设计 MVP 并验证需求", expectedDocIds: ["mvp-validation"], category: "single" },
  { query: "Web 应用前端后端数据库怎么选", expectedDocIds: ["web-tech-stack"], category: "single" },
  { query: "AI 产品交互和视觉设计原则", expectedDocIds: ["ui-ux-principles"], category: "single" },
  { query: "JWT 和 Session 鉴权怎么选", expectedDocIds: ["auth-design"], category: "single" },
  { query: "SSE 流式接口如何设计事件协议", expectedDocIds: ["sse-streaming"], category: "single" },
  { query: "数据库表结构和索引怎么设计", expectedDocIds: ["data-modeling"], category: "single" },
  { query: "线上服务怎么做日志监控和告警", expectedDocIds: ["ops-observability"], category: "single" },
  { query: "提示词怎么写才稳定", expectedDocIds: ["prompt-engineering"], category: "single" },
  { query: "如何让大模型稳定输出 JSON", expectedDocIds: ["structured-output"], category: "single" },
  { query: "大模型应用评测指标有哪些", expectedDocIds: ["llm-evaluation"], category: "single" },
  { query: "怎么降低大模型 Token 成本", expectedDocIds: ["ai-cost-control"], category: "single" },
  { query: "如何防止提示词注入攻击", expectedDocIds: ["ai-safety-alignment"], category: "single" },
  { query: "SaaS 产品怎么定价", expectedDocIds: ["pricing-strategy"], category: "single" },
  { query: "产品冷启动怎么获客", expectedDocIds: ["growth-playbook"], category: "single" },
  { query: "创业项目怎么做财务测算", expectedDocIds: ["financial-model"], category: "single" },
  { query: "校园二手交易平台怎么做", expectedDocIds: ["campus-scene"], category: "single" },
  { query: "政务数字化项目要注意什么", expectedDocIds: ["gov-scene"], category: "single" },
  { query: "农业数字化落地难点", expectedDocIds: ["agriculture-scene"], category: "single" },

  // ===== 多文档（10）=====
  {
    query: "教育产品有哪些合规风险",
    expectedDocIds: ["risk-and-compliance", "industry-cases"],
    category: "multi",
  },
  {
    query: "校园项目怎么获客和定价",
    expectedDocIds: ["campus-scene", "growth-playbook", "pricing-strategy"],
    category: "multi",
  },
  {
    query: "AI 应用如何同时控制成本并保证安全",
    expectedDocIds: ["ai-cost-control", "ai-safety-alignment"],
    category: "multi",
  },
  {
    query: "SaaS 多租户和计费怎么设计",
    expectedDocIds: ["saas-product", "pricing-strategy"],
    category: "multi",
  },
  {
    query: "文旅项目怎么做内容和商业化",
    expectedDocIds: ["culture-tourism", "business-models"],
    category: "multi",
  },
  {
    query: "政务项目等保和隐私合规要求",
    expectedDocIds: ["gov-scene", "security-compliance"],
    category: "multi",
  },
  {
    query: "从需求验证到技术选型怎么做",
    expectedDocIds: ["mvp-validation", "web-tech-stack"],
    category: "multi",
  },
  {
    query: "Agent 工作流和结构化输出怎么配合",
    expectedDocIds: ["ai-app-architecture", "structured-output"],
    category: "multi",
  },
  {
    query: "农业项目的商业模式和落地路径",
    expectedDocIds: ["agriculture-scene", "business-models"],
    category: "multi",
  },
  {
    query: "AIGC 内容产品如何做质量和版权",
    expectedDocIds: ["content-creation", "risk-and-compliance"],
    category: "multi",
  },

  // ===== 同义改写（10）=====
  {
    query: "社团活动报名名单总是统计乱，想要个在线工具",
    expectedDocIds: ["campus-scene"],
    category: "paraphrase",
  },
  {
    query: "大模型老是胡说八道，怎么让它回答有依据",
    expectedDocIds: ["ai-app-architecture"],
    category: "paraphrase",
  },
  {
    query: "接口等半天不吐字，怎么让前端先看到内容",
    expectedDocIds: ["sse-streaming"],
    category: "paraphrase",
  },
  {
    query: "老板要我算这个项目多久能回本",
    expectedDocIds: ["financial-model"],
    category: "paraphrase",
  },
  {
    query: "同学之间卖旧书，信息太分散了",
    expectedDocIds: ["campus-scene"],
    category: "paraphrase",
  },
  {
    query: "上线后不知道服务有没有挂，怎么盯着",
    expectedDocIds: ["ops-observability"],
    category: "paraphrase",
  },
  {
    query: "调用模型太烧钱，有没有省一点的办法",
    expectedDocIds: ["ai-cost-control"],
    category: "paraphrase",
  },
  {
    query: "客户数据不能混在一起，系统要怎么隔离",
    expectedDocIds: ["saas-product"],
    category: "paraphrase",
  },
  {
    query: "景区想做个会给游客讲解的小助手",
    expectedDocIds: ["culture-tourism"],
    category: "paraphrase",
  },
  {
    query: "用户上传的内容里可能藏着坏指令，怎么防",
    expectedDocIds: ["ai-safety-alignment"],
    category: "paraphrase",
  },

  // ===== 无答案应拒答（8）=====
  { query: "如何修理汽车发动机", expectedDocIds: [], category: "no-answer" },
  { query: "今天北京天气怎么样", expectedDocIds: [], category: "no-answer" },
  { query: "红烧肉怎么做才好吃", expectedDocIds: [], category: "no-answer" },
  { query: "世界杯冠军是谁", expectedDocIds: [], category: "no-answer" },
  { query: "怎么治疗近视眼", expectedDocIds: [], category: "no-answer" },
  { query: "推荐一款性价比高的手机", expectedDocIds: [], category: "no-answer" },
  { query: "如何提高英语口语", expectedDocIds: [], category: "no-answer" },
  { query: "股票明天会涨吗", expectedDocIds: [], category: "no-answer" },
];

interface RetrievedDoc {
  docId: string;
  docTitle: string;
  score: number;
  /** 该文档在 Top-K 中的最好名次（从 1 开始） */
  rank: number;
}

export interface RagEvalCaseResult {
  query: string;
  category: EvalCategory;
  expectedDocIds: string[];
  retrieved: { docId: string; docTitle: string; score: number; coverage: number }[];
  /** Top-1 的实词覆盖率，用于解释拒答判定 */
  top1Coverage: number;
  /** Top-6 是否命中任一期望文档 */
  hit: boolean;
  /** Top-6 召回率（多文档时为命中比例） */
  recall: number;
  reciprocalRank: number;
  precisionAt6: number;
  ndcgAt6: number;
  firstRelevantRank: number | null;
  /** 无答案样本：Top-1 低于阈值视为正确拒答 */
  refused: boolean | null;
}

export interface RagEvalSummary {
  /** 兼容旧面板字段：本次展示的参考 K */
  topK: number;
  caseCount: number;
  answerableCount: number;
  noAnswerCount: number;
  ks: number[];
  recallAtK: Record<string, number>;
  hitRateAtK: Record<string, number>;
  mrr: number;
  precisionAt6: number;
  ndcgAt6: number;
  refusalAccuracy: number;
  refusalThreshold: number;
  refusalCoverageThreshold: number;
  avgLatencyMs: number;
  cases: RagEvalCaseResult[];
}

/** 按文档去重并按最佳名次排序 */
function collectDocs(
  retrieved: { docId: string; docTitle: string; score: number }[]
): RetrievedDoc[] {
  const map = new Map<string, RetrievedDoc>();
  retrieved.forEach((item, index) => {
    const existing = map.get(item.docId);
    if (!existing) {
      map.set(item.docId, {
        docId: item.docId,
        docTitle: item.docTitle,
        score: item.score,
        rank: index + 1,
      });
    } else if (item.score > existing.score) {
      existing.score = item.score;
    }
  });
  return Array.from(map.values()).sort((a, b) => a.rank - b.rank);
}

function recallAt(docs: RetrievedDoc[], expected: string[], k: number): number {
  if (!expected.length) return 0;
  const top = new Set(docs.filter((doc) => doc.rank <= k).map((doc) => doc.docId));
  return expected.filter((id) => top.has(id)).length / expected.length;
}

function precisionAt(docs: RetrievedDoc[], expected: string[], k: number): number {
  const top = docs.filter((doc) => doc.rank <= k);
  if (!top.length) return 0;
  return top.filter((doc) => expected.includes(doc.docId)).length / k;
}

function ndcgAt(docs: RetrievedDoc[], expected: string[], k: number): number {
  if (!expected.length) return 0;
  let dcg = 0;
  docs
    .filter((doc) => doc.rank <= k)
    .forEach((doc) => {
      const rel = expected.includes(doc.docId) ? 1 : 0;
      dcg += rel / Math.log2(doc.rank + 1);
    });
  const idealHits = Math.min(expected.length, k);
  let idcg = 0;
  for (let rank = 1; rank <= idealHits; rank++) idcg += 1 / Math.log2(rank + 1);
  return idcg ? dcg / idcg : 0;
}

function average(values: number[]): number {
  if (!values.length) return 0;
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(3));
}

/**
 * 运行内置标注集评测
 * @param topK 兼容旧调用：仅影响返回的 topK 字段，实际各指标按固定 K 计算
 */
export function runRagEvaluation(topK = 6): RagEvalSummary {
  const ks = [3, 6, 10];
  const maxK = Math.max(...ks);
  const started = Date.now();

  const cases: RagEvalCaseResult[] = RAG_EVAL_CASES.map((item) => {
    const raw = searchKnowledge(item.query, { topK: maxK });
    const docs = collectDocs(raw);
    const expected = item.expectedDocIds;
    const firstRelevant = docs.find((doc) => expected.includes(doc.docId));
    const top1Score = raw[0]?.score ?? 0;
    const top1Coverage = raw[0]?.coverage ?? 0;

    return {
      query: item.query,
      category: item.category,
      expectedDocIds: expected,
      retrieved: raw.map((result) => ({
        docId: result.docId,
        docTitle: result.docTitle,
        score: result.score,
        coverage: result.coverage,
      })),
      top1Coverage: Number(top1Coverage.toFixed(3)),
      hit: expected.length ? Boolean(firstRelevant && firstRelevant.rank <= 6) : false,
      recall: Number(recallAt(docs, expected, 6).toFixed(3)),
      reciprocalRank: firstRelevant ? Number((1 / firstRelevant.rank).toFixed(3)) : 0,
      precisionAt6: Number(precisionAt(docs, expected, 6).toFixed(3)),
      ndcgAt6: Number(ndcgAt(docs, expected, 6).toFixed(3)),
      firstRelevantRank: firstRelevant?.rank ?? null,
      refused: expected.length
        ? null
        : top1Score < REFUSAL_SCORE_THRESHOLD ||
          top1Coverage < REFUSAL_COVERAGE_THRESHOLD,
    };
  });

  const answerable = cases.filter((item) => item.expectedDocIds.length > 0);
  const noAnswer = cases.filter((item) => item.expectedDocIds.length === 0);

  const recallAtK: Record<string, number> = {};
  const hitRateAtK: Record<string, number> = {};
  for (const k of ks) {
    recallAtK[k] = average(
      answerable.map((item) => {
        const docs = collectDocs(item.retrieved);
        return recallAt(docs, item.expectedDocIds, k);
      })
    );
    hitRateAtK[k] = average(
      answerable.map((item) => {
        const docs = collectDocs(item.retrieved);
        return docs.some((doc) => doc.rank <= k && item.expectedDocIds.includes(doc.docId))
          ? 1
          : 0;
      })
    );
  }

  return {
    topK,
    caseCount: cases.length,
    answerableCount: answerable.length,
    noAnswerCount: noAnswer.length,
    ks,
    recallAtK,
    hitRateAtK,
    mrr: average(answerable.map((item) => item.reciprocalRank)),
    precisionAt6: average(answerable.map((item) => item.precisionAt6)),
    ndcgAt6: average(answerable.map((item) => item.ndcgAt6)),
    refusalAccuracy: average(
      noAnswer.map((item) => (item.refused ? 1 : 0))
    ),
    refusalThreshold: REFUSAL_SCORE_THRESHOLD,
    refusalCoverageThreshold: REFUSAL_COVERAGE_THRESHOLD,
    avgLatencyMs: Math.round((Date.now() - started) / Math.max(cases.length, 1)),
    cases,
  };
}

export interface RagAblationEntry {
  mode: RetrievalMode;
  label: string;
  recallAt6: number;
  hitRateAt6: number;
  mrr: number;
  ndcgAt6: number;
  precisionAt6: number;
  avgLatencyMs: number;
}

export interface RagAblationSummary {
  caseCount: number;
  strategies: RagAblationEntry[];
  bestStrategy: RetrievalMode;
}

const ABLATION_LABELS: Record<RetrievalMode, string> = {
  hybrid: "混合检索（0.6 向量 + 0.4 BM25）",
  bm25: "仅 BM25 关键词检索",
  vector: "仅稀疏向量检索",
};

/**
 * 检索通道消融对比：在同一组可回答标注查询上，仅替换检索通道，
 * 对比混合检索与单通道的 Recall@6、MRR、nDCG@6 与平均耗时。
 * 不调用任何外部模型，可在评测中心重复运行。
 */
export function runRagAblation(): RagAblationSummary {
  const answerable = RAG_EVAL_CASES.filter((item) => item.expectedDocIds.length > 0);
  const modes: RetrievalMode[] = ["hybrid", "bm25", "vector"];

  const strategies = modes.map((mode) => {
    const started = Date.now();
    const rows = answerable.map((item) => {
      const raw = searchKnowledge(item.query, { topK: 10, mode });
      const docs = collectDocs(raw);
      const firstRelevant = docs.find((doc) =>
        item.expectedDocIds.includes(doc.docId)
      );
      return {
        recallAt6: recallAt(docs, item.expectedDocIds, 6),
        hitAt6: firstRelevant && firstRelevant.rank <= 6 ? 1 : 0,
        reciprocalRank: firstRelevant ? 1 / firstRelevant.rank : 0,
        precisionAt6: precisionAt(docs, item.expectedDocIds, 6),
        ndcgAt6: ndcgAt(docs, item.expectedDocIds, 6),
      };
    });

    return {
      mode,
      label: ABLATION_LABELS[mode],
      recallAt6: average(rows.map((row) => row.recallAt6)),
      hitRateAt6: average(rows.map((row) => row.hitAt6)),
      mrr: average(rows.map((row) => row.reciprocalRank)),
      ndcgAt6: average(rows.map((row) => row.ndcgAt6)),
      precisionAt6: average(rows.map((row) => row.precisionAt6)),
      avgLatencyMs: Math.round((Date.now() - started) / Math.max(rows.length, 1)),
    };
  });

  const best = strategies.reduce((current, item) => {
    if (item.recallAt6 > current.recallAt6) return item;
    if (item.recallAt6 === current.recallAt6 && item.mrr > current.mrr) {
      return item;
    }
    return current;
  }, strategies[0]);

  return {
    caseCount: answerable.length,
    strategies,
    bestStrategy: best.mode,
  };
}
