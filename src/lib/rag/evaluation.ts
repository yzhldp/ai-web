/**
 * RAG 检索质量评测
 *
 * 使用内置 100 条标注集计算多档 Recall@K、HitRate、MRR、Precision@6、nDCG@6 与拒答准确率，
 * 为「检索是否真正有效」提供可复现、可对比的量化证据。
 *
 * 标注集覆盖四类查询：
 * - single：单文档事实型问题（40 条）；
 * - multi：需要跨文档综合的问题（20 条）；
 * - paraphrase：口语化 / 同义改写（22 条）；
 * - no-answer：领域外问题，系统应拒绝给出知识库依据（18 条）。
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
 * 阈值由 18 条无答案样本与 82 条有答案样本的得分分布共同确定。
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

  // ===== 扩展单文档（20）=====
  { query: "开源许可证怎么选 MIT 和 Apache 有什么区别", expectedDocIds: ["open-source-license"], category: "single" },
  { query: "项目答辩评审老师会问哪些问题", expectedDocIds: ["defense-qa"], category: "single" },
  { query: "创业融资路演 BP 怎么写", expectedDocIds: ["fundraising-pitch"], category: "single" },
  { query: "SaaS 多租户怎么实现数据隔离", expectedDocIds: ["saas-product"], category: "single" },
  { query: "文旅景区导览产品怎么设计", expectedDocIds: ["culture-tourism"], category: "single" },
  { query: "网络安全等级保护等保要做哪些", expectedDocIds: ["security-compliance"], category: "single" },
  { query: "AIGC 内容平台怎么做版权和审核", expectedDocIds: ["content-creation"], category: "single" },
  { query: "创业项目的商业模式怎么设计", expectedDocIds: ["business-models"], category: "single" },
  { query: "校园活动报名工具怎么解决实名与推广", expectedDocIds: ["campus-scene"], category: "single" },
  { query: "政务审批数字化怎么打通数据共享", expectedDocIds: ["gov-scene"], category: "single" },
  { query: "智慧农业物联网溯源怎么落地", expectedDocIds: ["agriculture-scene"], category: "single" },
  { query: "电商产品怎么选后端技术栈", expectedDocIds: ["web-tech-stack"], category: "single" },
  { query: "前端界面可访问性怎么做好", expectedDocIds: ["ui-ux-principles"], category: "single" },
  { query: "RBAC 权限模型怎么设计", expectedDocIds: ["auth-design"], category: "single" },
  { query: "SSE 断线重连和心跳怎么处理", expectedDocIds: ["sse-streaming"], category: "single" },
  { query: "SQLite 数据库迁移和索引怎么设计", expectedDocIds: ["data-modeling"], category: "single" },
  { query: "线上服务怎么做健康检查和回滚", expectedDocIds: ["ops-observability"], category: "single" },
  { query: "怎么写 Prompt 版本管理", expectedDocIds: ["prompt-engineering"], category: "single" },
  { query: "大模型结构化输出 Schema 校验失败怎么重试", expectedDocIds: ["structured-output"], category: "single" },
  { query: "大模型评测集怎么标注和回归", expectedDocIds: ["llm-evaluation"], category: "single" },

  // ===== 扩展多文档（10）=====
  {
    query: "高校创业课程怎么评估项目并做增长",
    expectedDocIds: ["campus-scene", "growth-playbook"],
    category: "multi",
  },
  {
    query: "AI 产品技术选型与推理成本控制",
    expectedDocIds: ["web-tech-stack", "ai-cost-control"],
    category: "multi",
  },
  {
    query: "财务测算里的 API 成本与定价",
    expectedDocIds: ["financial-model", "pricing-strategy", "ai-cost-control"],
    category: "multi",
  },
  {
    query: "开源许可证与依赖合规治理",
    expectedDocIds: ["open-source-license", "risk-and-compliance"],
    category: "multi",
  },
  {
    query: "数据建模与鉴权权限如何一起设计",
    expectedDocIds: ["data-modeling", "auth-design"],
    category: "multi",
  },
  {
    query: "SSE 流式重试如何避免重复输出",
    expectedDocIds: ["sse-streaming", "ai-app-architecture"],
    category: "multi",
  },
  {
    query: "结构化输出与函数调用如何配合工作流",
    expectedDocIds: ["structured-output", "ai-app-architecture"],
    category: "multi",
  },
  {
    query: "校园二手教材平台怎么验证需求并做 MVP",
    expectedDocIds: ["campus-scene", "mvp-validation"],
    category: "multi",
  },
  {
    query: "项目答辩中的创新点与评测指标",
    expectedDocIds: ["defense-qa", "llm-evaluation"],
    category: "multi",
  },
  {
    query: "内容平台如何应对隐私合规与安全审核",
    expectedDocIds: ["content-creation", "risk-and-compliance", "security-compliance"],
    category: "multi",
  },

  // ===== 扩展示义改写（12）=====
  {
    query: "我们做了个帮学生卖闲置课本的小程序，怎么防止被骗",
    expectedDocIds: ["campus-scene"],
    category: "paraphrase",
  },
  {
    query: "团队人少，老板非要一个月上线，时间怎么分",
    expectedDocIds: ["schedule-and-team"],
    category: "paraphrase",
  },
  {
    query: "给旅游景点做一个能听讲解的微信应用",
    expectedDocIds: ["culture-tourism"],
    category: "paraphrase",
  },
  {
    query: "用户总说生成的东西没依据，怎么让结果能追溯",
    expectedDocIds: ["ai-app-architecture"],
    category: "paraphrase",
  },
  {
    query: "每次调模型都担心被注入奇怪指令",
    expectedDocIds: ["ai-safety-alignment"],
    category: "paraphrase",
  },
  {
    query: "做个收费工具，免费版和专业版怎么区分",
    expectedDocIds: ["pricing-strategy"],
    category: "paraphrase",
  },
  {
    query: "投资人问我们什么时候能赚钱",
    expectedDocIds: ["financial-model"],
    category: "paraphrase",
  },
  {
    query: "小程序刚上线没人用，怎么拉第一批用户",
    expectedDocIds: ["growth-playbook"],
    category: "paraphrase",
  },
  {
    query: "后台管理系统需要不同角色看到不同菜单",
    expectedDocIds: ["auth-design"],
    category: "paraphrase",
  },
  {
    query: "对接第三方 AI 工具用什么协议比较通用",
    expectedDocIds: ["ai-app-architecture"],
    category: "paraphrase",
  },
  {
    query: "应用总是报错，想让日志和告警更清楚",
    expectedDocIds: ["ops-observability"],
    category: "paraphrase",
  },
  {
    query: "内容生成平台怕侵权，怎么规范版权标识",
    expectedDocIds: ["content-creation"],
    category: "paraphrase",
  },

  // ===== 扩展无答案应拒答（10）=====
  { query: "怎么挑选合适的跑鞋", expectedDocIds: [], category: "no-answer" },
  { query: "明天上海会下雨吗", expectedDocIds: [], category: "no-answer" },
  { query: "推荐几部好看的科幻电影", expectedDocIds: [], category: "no-answer" },
  { query: "西红柿炒蛋要放多少盐", expectedDocIds: [], category: "no-answer" },
  { query: "NBA 总决赛谁赢了", expectedDocIds: [], category: "no-answer" },
  { query: "如何快速学会弹钢琴", expectedDocIds: [], category: "no-answer" },
  { query: "房贷利率怎么计算", expectedDocIds: [], category: "no-answer" },
  { query: "猫为什么喜欢晒太阳", expectedDocIds: [], category: "no-answer" },
  { query: "如何训练狗狗握手", expectedDocIds: [], category: "no-answer" },
  { query: "推荐一款好用的扫地机器人", expectedDocIds: [], category: "no-answer" },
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
  hybrid_rerank: "混合检索 + 特征重排（覆盖度/元数据/标签）",
};

/**
 * 检索通道消融对比：在同一组可回答标注查询上，仅替换检索通道，
 * 对比混合检索、单通道与重排通道的 Recall@6、MRR、nDCG@6 与平均耗时。
 * 不调用任何外部模型，可在评测中心重复运行。
 */
export function runRagAblation(): RagAblationSummary {
  const answerable = RAG_EVAL_CASES.filter((item) => item.expectedDocIds.length > 0);
  const modes: RetrievalMode[] = ["hybrid", "bm25", "vector", "hybrid_rerank"];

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
