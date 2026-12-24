"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { toast } from "sonner";
import {
  Activity,
  BarChart3,
  Check,
  Clock,
  Cpu,
  Database,
  Download,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { OfflineBenchmarkReport } from "@/components/offline-benchmark-panel";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";

// 离线基准面板按需加载，降低评测中心首屏 JS
const OfflineBenchmarkPanel = dynamic(
  () =>
    import("@/components/offline-benchmark-panel").then(
      (mod) => mod.OfflineBenchmarkPanel
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center rounded-2xl border bg-card/60 p-10 text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        正在加载离线基准面板...
      </div>
    ),
  }
);

interface RagCase {
  query: string;
  category: string;
  expectedDocIds: string[];
  retrieved: { docId: string; docTitle: string; score: number; coverage: number }[];
  hit: boolean;
  recall: number;
  reciprocalRank: number;
  firstRelevantRank: number | null;
  refused: boolean | null;
}

interface RagAblationEntry {
  mode: "hybrid" | "bm25" | "vector" | "hybrid_rerank";
  label: string;
  recallAt6: number;
  hitRateAt6: number;
  mrr: number;
  ndcgAt6: number;
  precisionAt6: number;
  avgLatencyMs: number;
}

interface RagAblationSummary {
  caseCount: number;
  strategies: RagAblationEntry[];
  bestStrategy: string;
}

interface RagSummary {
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
  avgLatencyMs: number;
  cases: RagCase[];
  generatedAt?: string;
  cached?: boolean;
  ablation?: RagAblationSummary;
}

interface KnowledgeStats {
  documents: number;
  chunks: number;
}

interface AgentRunItem {
  id: string;
  mode: string;
  action: string;
  inputPreview: string;
  provider: string | null;
  model: string | null;
  fallbacks: number;
  latencyMs: number;
  totalTokens: number;
  sourcesCount: number;
  toolsCount: number;
  decision: {
    strategy: string;
    complexity: string;
    reasons: string[];
    retrievalTopK: number;
    toolPlan: string[];
    webSearchEnabled: boolean;
    replanned?: boolean;
  } | null;
  revision: {
    applied: boolean;
    reason: string;
    summary: string;
    critique: string[];
    changedSections: string[];
    beforeScore: number;
    afterScore: number;
  } | null;
  scores: { before: number | null; after: number | null; final: number | null };
  createdAt: string;
}

interface AgentEvaluation {
  generatedAt: string;
  summary: {
    totalRuns: number;
    revisedRuns: number;
    revisionRate: number;
    gradedRuns: number;
    avgFinalScore: number | null;
    pairCount: number;
    avgBeforeScore: number | null;
    avgAfterScore: number | null;
    avgDelta: number | null;
    avgLatencyMs: number;
    totalTokens: number;
    totalFallbacks: number;
    complexityBreakdown: Record<string, number>;
  };
  runs: AgentRunItem[];
}

interface ModelEvalTest {
  ok: boolean;
  latencyMs: number;
  tokens: number;
  error?: string;
}

interface ModelEvalResult {
  id: string;
  label: string;
  model: string;
  ok: boolean;
  latencyMs: number;
  tokens: number;
  structured: ModelEvalTest;
  tool: ModelEvalTest;
  citation: ModelEvalTest;
}

interface ModelStatus {
  fallbackEnabled: boolean;
  configuredCount: number;
  primaryProvider: string | null;
  providers: {
    id: string;
    label: string;
    model: string;
    configured: boolean;
    active: boolean;
    primary: boolean;
  }[];
}

const CATEGORY_LABELS: Record<string, string> = {
  single: "单文档",
  multi: "多文档",
  paraphrase: "同义改写",
  "no-answer": "无答案",
};

function formatTime(iso: string, locale: string) {
  return new Date(iso).toLocaleString(locale, {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ModelTestBadge({ test }: { test: ModelEvalTest }) {
  return (
    <span
      title={test.error}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px]",
        test.ok
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
          : "bg-red-50 text-red-700 dark:bg-red-500/20 dark:text-red-300"
      )}
    >
      {test.ok ? <Check className="h-2.5 w-2.5" /> : <X className="h-2.5 w-2.5" />}
      {test.latencyMs}ms
    </span>
  );
}

/** 评测中心：RAG 检索评测、Agent 自修订 A/B 对比与模型能力评测 */
export function EvaluationCenter() {
  const { lang, t } = useLanguage();
  const locale = lang === "en" ? "en-US" : "zh-CN";

  const [tab, setTab] = useState("rag");
  const lazyLoadedRef = useRef({ agent: false, models: false, offline: false });
  const [rag, setRag] = useState<RagSummary | null>(null);
  const [ragLoading, setRagLoading] = useState(true);
  const [ragError, setRagError] = useState("");
  const [knowledge, setKnowledge] = useState<KnowledgeStats | null>(null);

  const [agentData, setAgentData] = useState<AgentEvaluation | null>(null);
  const [agentLoading, setAgentLoading] = useState(true);
  const [agentError, setAgentError] = useState("");

  const [modelStatus, setModelStatus] = useState<ModelStatus | null>(null);
  const [modelLoading, setModelLoading] = useState(true);
  const [modelEvalLoading, setModelEvalLoading] = useState(false);
  const [modelResults, setModelResults] = useState<ModelEvalResult[] | null>(null);
  const [modelError, setModelError] = useState("");

  const [offline, setOffline] = useState<OfflineBenchmarkReport | null>(null);
  const [offlineLoading, setOfflineLoading] = useState(true);
  const [offlineError, setOfflineError] = useState("");

  const runRagEvaluation = useCallback(async (force = false) => {
    setRagLoading(true);
    setRagError("");
    try {
      const response = await fetch(
        `/api/knowledge/evaluate${force ? "?force=1" : ""}`,
        { method: "POST" }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || t("检索评测失败"));
      setRag(data as RagSummary);
    } catch (error) {
      setRagError(error instanceof Error ? error.message : t("检索评测失败"));
    } finally {
      setRagLoading(false);
    }
  }, [t]);

  const loadAgentEvaluation = useCallback(async () => {
    setAgentLoading(true);
    setAgentError("");
    try {
      const response = await fetch("/api/agent/evaluation?limit=20");
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || t("Agent 评测数据加载失败"));
      setAgentData(data as AgentEvaluation);
    } catch (error) {
      setAgentError(
        error instanceof Error ? error.message : t("Agent 评测数据加载失败")
      );
    } finally {
      setAgentLoading(false);
    }
  }, [t]);

  const loadModelStatus = useCallback(async () => {
    setModelLoading(true);
    try {
      const response = await fetch("/api/agent/models");
      const data = await response.json().catch(() => null);
      if (response.ok) setModelStatus(data as ModelStatus);
    } catch {
      // 模型状态加载失败不影响其他评测
    } finally {
      setModelLoading(false);
    }
  }, []);

  const loadOfflineBenchmark = useCallback(async () => {
    setOfflineLoading(true);
    setOfflineError("");
    try {
      const response = await fetch("/api/evaluation/offline");
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || t("离线能力基准加载失败"));
      }
      setOffline(data as OfflineBenchmarkReport);
    } catch (error) {
      setOfflineError(
        error instanceof Error ? error.message : t("离线能力基准加载失败")
      );
    } finally {
      setOfflineLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/knowledge");
        if (response.ok && !cancelled) {
          const data = (await response.json()) as KnowledgeStats;
          setKnowledge({ documents: data.documents ?? 0, chunks: data.chunks ?? 0 });
        }
      } catch {
        // 忽略知识库统计失败
      }
    })();
    void runRagEvaluation();
    return () => {
      cancelled = true;
    };
  }, [runRagEvaluation]);

  // 其余评测页按需加载：切换到对应标签时才请求，减少首屏并发请求与服务器计算
  useEffect(() => {
    if (tab === "agent" && !lazyLoadedRef.current.agent) {
      lazyLoadedRef.current.agent = true;
      void loadAgentEvaluation();
    } else if (tab === "models" && !lazyLoadedRef.current.models) {
      lazyLoadedRef.current.models = true;
      void loadModelStatus();
    } else if (tab === "offline" && !lazyLoadedRef.current.offline) {
      lazyLoadedRef.current.offline = true;
      void loadOfflineBenchmark();
    }
  }, [tab, loadAgentEvaluation, loadModelStatus, loadOfflineBenchmark]);

  async function runModelEvaluation() {
    setModelEvalLoading(true);
    setModelError("");
    try {
      const response = await fetch("/api/agent/models/evaluate", { method: "POST" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || t("模型评测失败"));
      setModelResults(Array.isArray(data.results) ? data.results : []);
    } catch (error) {
      setModelError(error instanceof Error ? error.message : t("模型评测失败"));
    } finally {
      setModelEvalLoading(false);
    }
  }

  const categoryStats = useMemo(() => {
    if (!rag) return [];
    return Object.keys(CATEGORY_LABELS).map((category) => {
      const rows = rag.cases.filter((item) => item.category === category);
      const answerable = rows.filter((item) => item.expectedDocIds.length > 0);
      const refusalRows = rows.filter((item) => item.category === "no-answer");
      const avg = (values: number[]) =>
        values.length
          ? values.reduce((sum, value) => sum + value, 0) / values.length
          : 0;
      return {
        category,
        count: rows.length,
        recall: avg(answerable.map((item) => item.recall)),
        hitRate: answerable.length
          ? answerable.filter((item) => item.hit).length / answerable.length
          : null,
        mrr: avg(answerable.map((item) => item.reciprocalRank)),
        refusal: refusalRows.length
          ? refusalRows.filter((item) => item.refused).length / refusalRows.length
          : null,
      };
    });
  }, [rag]);

  function exportReport() {
    const lines: string[] = [
      "# 评测中心报告",
      "",
      `生成时间：${new Date().toLocaleString(locale)}`,
    ];
    if (rag) {
      lines.push(
        "",
        "## RAG 检索评测",
        `- 样本数：${rag.caseCount}（可回答 ${rag.answerableCount} / 无答案 ${rag.noAnswerCount}）`,
        `- Recall@3：${(rag.recallAtK["3"] * 100).toFixed(1)}%`,
        `- Recall@6：${(rag.recallAtK["6"] * 100).toFixed(1)}%`,
        `- Recall@10：${(rag.recallAtK["10"] * 100).toFixed(1)}%`,
        `- HitRate@6：${(rag.hitRateAtK["6"] * 100).toFixed(1)}%`,
        `- MRR：${rag.mrr}`,
        `- Precision@6：${rag.precisionAt6}`,
        `- nDCG@6：${rag.ndcgAt6}`,
        `- 拒答准确率：${(rag.refusalAccuracy * 100).toFixed(1)}%`,
        `- 平均单条耗时：${rag.avgLatencyMs}ms`
      );
      if (rag.ablation?.strategies?.length) {
        lines.push("", "### 检索通道消融对比");
        for (const item of rag.ablation.strategies) {
          lines.push(
            `- ${item.label}${item.mode === rag.ablation.bestStrategy ? "（最佳）" : ""}：Recall@6 ${(item.recallAt6 * 100).toFixed(1)}% / MRR ${item.mrr} / nDCG@6 ${item.ndcgAt6} / 平均 ${item.avgLatencyMs}ms`
          );
        }
      }
    }
    if (agentData) {
      const s = agentData.summary;
      lines.push(
        "",
        "## Agent 自修订 A/B 评测",
        `- 运行次数：${s.totalRuns}`,
        `- 自修订次数：${s.revisedRuns}（${s.revisionRate}%）`,
        `- 修订前均分：${s.avgBeforeScore ?? "-"}`,
        `- 修订后均分：${s.avgAfterScore ?? "-"}`,
        `- 平均提升：${s.avgDelta ?? "-"}`,
        `- 当前方案均分：${s.avgFinalScore ?? "-"}`,
        `- 平均耗时：${s.avgLatencyMs}ms`,
        `- Token 总消耗：${s.totalTokens}`,
        `- 自动切换次数：${s.totalFallbacks}`
      );
    }
    if (modelResults?.length) {
      lines.push("", "## 模型能力评测");
      for (const result of modelResults) {
        lines.push(
          `- ${result.label}（${result.model}）：结构化 ${result.structured.ok ? "通过" : "失败"} / 工具 ${result.tool.ok ? "通过" : "失败"} / 引用 ${result.citation.ok ? "通过" : "失败"} / ${result.latencyMs}ms / ${result.tokens} tokens`
        );
      }
    }
    if (offline) {
      lines.push(
        "",
        "## 离线能力基准（零外部调用）",
        `- 安全策略：${offline.safety.caseCount} 条样例，注入召回率 ${(offline.safety.injectionRecall * 100).toFixed(1)}% / 精确率 ${(offline.safety.injectionPrecision * 100).toFixed(1)}% / F1 ${offline.safety.injectionF1} / 违法拦截率 ${(offline.safety.illegalBlockRate * 100).toFixed(1)}% / 正常请求通过率 ${(offline.safety.benignPassRate * 100).toFixed(1)}% / PII 脱敏率 ${(offline.safety.piiMaskRate * 100).toFixed(1)}%`,
        `- 多模态解析：${offline.multimodal.caseCount} 条样例，结构化准确率 ${(offline.multimodal.structuredAccuracy * 100).toFixed(1)}% / 降级准确率 ${(offline.multimodal.fallbackAccuracy * 100).toFixed(1)}% / 字段完整率 ${(offline.multimodal.fieldCompleteness * 100).toFixed(1)}% / Mermaid 有效率 ${(offline.multimodal.mermaidValidRate * 100).toFixed(1)}%`,
        `- 音视频素材：${offline.media.caseCount} 条样例，视频抽帧准确率 ${(offline.media.videoSamplingAccuracy * 100).toFixed(1)}% / 帧质量筛选准确率 ${(offline.media.frameQualityAccuracy * 100).toFixed(1)}% / 音频转写准确率 ${(offline.media.audioTranscriptAccuracy * 100).toFixed(1)}% / 上下文校验准确率 ${(offline.media.contextAccuracy * 100).toFixed(1)}%`,
        `- Agent 决策：${offline.strategy.caseCount} 个场景 / ${offline.strategy.assertionCount} 项断言，断言准确率 ${(offline.strategy.assertionAccuracy * 100).toFixed(1)}% / 决策一致率 ${(offline.strategy.decisionConsistency * 100).toFixed(1)}% / 自适应检索准确率 ${(offline.strategy.adaptiveRetrievalAccuracy * 100).toFixed(1)}%`,
        `- Critic 自修订守卫：${offline.revision.caseCount} 个场景 / ${offline.revision.assertionCount} 项断言，断言准确率 ${(offline.revision.assertionAccuracy * 100).toFixed(1)}% / 触发判定 ${(offline.revision.triggerAccuracy * 100).toFixed(1)}% / 输出规范化 ${(offline.revision.normalizationAccuracy * 100).toFixed(1)}% / 回退保护 ${(offline.revision.guardAccuracy * 100).toFixed(1)}%`,
        `- 说明：${offline.note}`
      );
    }
    const blob = new Blob([lines.join("\n")], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "evaluation-report.md";
    link.click();
    URL.revokeObjectURL(url);
    toast.success(t("评测报告已导出"));
  }

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl border border-white/60 bg-gradient-to-br from-indigo-50 via-card to-cyan-50 p-6 shadow-xl shadow-indigo-500/10 dark:border-white/10 dark:from-indigo-950/40 dark:via-card dark:to-cyan-950/30 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-indigo-400/20 blur-3xl"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 max-w-3xl items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/30">
              <BarChart3 className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                <Sparkles className="h-3 w-3" />
                {t("量化评测与 A/B 对比")}
              </span>
              <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
                {t("评测中心")}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {t("用可复现的指标验证效果：RAG 混合检索与消融评测、Agent 初稿 vs Critic 自修订 A/B 对比、模型结构化与工具调用能力评测、安全与多模态离线基准。")}
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={exportReport}>
            <Download className="mr-1.5 h-3.5 w-3.5" />
            {t("导出评测报告")}
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-4">
          <TabsTrigger value="rag">
            <Database className="mr-1.5 h-4 w-4" />
            {t("RAG 检索评测")}
          </TabsTrigger>
          <TabsTrigger value="agent">
            <TrendingUp className="mr-1.5 h-4 w-4" />
            {t("Agent 自修订 A/B")}
          </TabsTrigger>
          <TabsTrigger value="models">
            <Cpu className="mr-1.5 h-4 w-4" />
            {t("模型能力评测")}
          </TabsTrigger>
          <TabsTrigger value="offline">
            <ShieldCheck className="mr-1.5 h-4 w-4" />
            {t("离线能力基准")}
          </TabsTrigger>
        </TabsList>

        {/* RAG 检索评测 */}
        <TabsContent value="rag" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card/75 p-4">
            <div>
              <p className="text-sm font-semibold">{t("内置标注集检索评测")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {knowledge
                  ? t("语料：{docs} 篇文档 · {chunks} 个切块；评测集：{cases} 条标注查询", {
                      docs: knowledge.documents,
                      chunks: knowledge.chunks,
                      cases: rag?.caseCount ?? 0,
                    })
                  : t("正在读取知识库统计...")}
                {rag?.cached ? ` · ${t("使用 10 分钟内缓存结果，点击重新运行可强制刷新")}` : ""}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void runRagEvaluation(true)}
              disabled={ragLoading}
            >
              {ragLoading ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("重新运行检索评测")}
            </Button>
          </div>

          {ragError && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {ragError}
            </div>
          )}

          {ragLoading && !rag ? (
            <div className="flex items-center justify-center rounded-2xl border bg-card/60 p-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t("正在运行检索评测...")}
            </div>
          ) : rag ? (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
                {[
                  { label: "Recall@3", value: `${(rag.recallAtK["3"] * 100).toFixed(1)}%` },
                  { label: "Recall@6", value: `${(rag.recallAtK["6"] * 100).toFixed(1)}%` },
                  { label: "Recall@10", value: `${(rag.recallAtK["10"] * 100).toFixed(1)}%` },
                  { label: "HitRate@6", value: `${(rag.hitRateAtK["6"] * 100).toFixed(1)}%` },
                  { label: "MRR", value: rag.mrr.toFixed(3) },
                  { label: "Precision@6", value: rag.precisionAt6.toFixed(3) },
                  { label: "nDCG@6", value: rag.ndcgAt6.toFixed(3) },
                  { label: "拒答准确率", value: `${(rag.refusalAccuracy * 100).toFixed(1)}%` },
                  { label: "平均单条耗时", value: `${rag.avgLatencyMs}ms` },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-white/60 bg-card/80 p-3 text-center shadow-sm dark:border-white/10"
                  >
                    <p className="text-lg font-black tabular-nums text-primary">
                      {metric.value}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {t(metric.label)}
                    </p>
                  </div>
                ))}
              </div>

              {rag.ablation?.strategies?.length ? (
                <div className="rounded-2xl border bg-card/75 p-4">
                  <p className="text-sm font-semibold">
                    {t("检索消融对比（同一标注集）")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("仅替换检索通道：混合检索 / 仅 BM25 / 仅稀疏向量 / 混合检索 + 特征重排；不调用大模型，可随时复现。")}
                  </p>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b">
                          <th className="px-2 py-2 font-medium">{t("检索策略")}</th>
                          <th className="px-2 py-2 font-medium">Recall@6</th>
                          <th className="px-2 py-2 font-medium">MRR</th>
                          <th className="px-2 py-2 font-medium">nDCG@6</th>
                          <th className="px-2 py-2 font-medium">{t("平均耗时")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rag.ablation.strategies.map((strategy) => {
                          const modeLabel =
                            strategy.mode === "hybrid"
                              ? t("混合检索")
                              : strategy.mode === "bm25"
                                ? t("仅 BM25")
                                : strategy.mode === "vector"
                                  ? t("仅稀疏向量")
                                  : t("混合检索 + 特征重排");
                          const isBest = strategy.mode === rag.ablation?.bestStrategy;
                          return (
                            <tr
                              key={strategy.mode}
                              className={cn(
                                "border-b border-border/50",
                                isBest && "bg-primary/5"
                              )}
                            >
                              <td className="px-2 py-2 font-medium">
                                <span className="inline-flex items-center gap-1.5">
                                  {modeLabel}
                                  {isBest && (
                                    <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                                      {t("最佳")}
                                    </span>
                                  )}
                                </span>
                              </td>
                              <td className="px-2 py-2 tabular-nums">
                                {(strategy.recallAt6 * 100).toFixed(1)}%
                              </td>
                              <td className="px-2 py-2 tabular-nums">
                                {strategy.mrr.toFixed(3)}
                              </td>
                              <td className="px-2 py-2 tabular-nums">
                                {strategy.ndcgAt6.toFixed(3)}
                              </td>
                              <td className="px-2 py-2 tabular-nums">
                                {strategy.avgLatencyMs}ms
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              <div className="rounded-2xl border bg-card/75 p-4">
                <p className="mb-3 text-sm font-semibold">
                  {t("分类表现（{count} 条标注查询）", { count: rag.caseCount })}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-xs">
                    <thead className="text-muted-foreground">
                      <tr className="border-b">
                        <th className="px-2 py-2 font-medium">{t("类别")}</th>
                        <th className="px-2 py-2 font-medium">{t("样本数")}</th>
                        <th className="px-2 py-2 font-medium">{t("平均 Recall")}</th>
                        <th className="px-2 py-2 font-medium">{t("命中率")}</th>
                        <th className="px-2 py-2 font-medium">MRR</th>
                        <th className="px-2 py-2 font-medium">{t("拒答准确率")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categoryStats.map((row) => (
                        <tr key={row.category} className="border-b border-border/50">
                          <td className="px-2 py-2 font-medium">
                            {t(CATEGORY_LABELS[row.category])}
                          </td>
                          <td className="px-2 py-2 tabular-nums">{row.count}</td>
                          <td className="px-2 py-2 tabular-nums">
                            {row.hitRate === null ? "—" : `${(row.recall * 100).toFixed(1)}%`}
                          </td>
                          <td className="px-2 py-2 tabular-nums">
                            {row.hitRate === null ? "—" : `${(row.hitRate * 100).toFixed(1)}%`}
                          </td>
                          <td className="px-2 py-2 tabular-nums">
                            {row.hitRate === null ? "—" : row.mrr.toFixed(3)}
                          </td>
                          <td className="px-2 py-2 tabular-nums">
                            {row.refusal === null ? "—" : `${(row.refusal * 100).toFixed(1)}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <details className="rounded-2xl border bg-card/75 p-4">
                <summary className="cursor-pointer text-sm font-semibold">
                  {t("查看逐条检索结果")}
                </summary>
                <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
                  {rag.cases.map((item) => (
                    <div key={item.query} className="rounded-lg border bg-background/60 p-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{item.query}</span>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                          {t(CATEGORY_LABELS[item.category] ?? item.category)}
                        </span>
                        {item.category === "no-answer" ? (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px]",
                              item.refused
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            )}
                          >
                            {item.refused ? t("正确拒答") : t("未拒答")}
                          </span>
                        ) : (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px]",
                              item.hit
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            )}
                          >
                            {item.hit ? t("命中") : t("未命中")} · Recall {Math.round(item.recall * 100)}%
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {t("期望文档：")}
                        {item.expectedDocIds.join("、") || t("无（应拒答）")}
                        {" · "}
                        {t("Top 召回：")}
                        {item.retrieved
                          .slice(0, 3)
                          .map((doc) => `${doc.docTitle}(${doc.score})`)
                          .join(" / ")}
                      </p>
                    </div>
                  ))}
                </div>
              </details>
            </>
          ) : null}
        </TabsContent>

        {/* Agent 自修订 A/B */}
        <TabsContent value="agent" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card/75 p-4">
            <div>
              <p className="text-sm font-semibold">
                {t("Agent 初稿 vs Critic 自修订 A/B 对比")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("数据来自深度模式真实运行轨迹（已持久化到 AgentRun），记录修订前后质检均分、耗时、Token 与自动切换次数。")}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void loadAgentEvaluation()}
              disabled={agentLoading}
            >
              {agentLoading ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("刷新运行数据")}
            </Button>
          </div>

          {agentError && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {agentError}
            </div>
          )}

          {agentLoading && !agentData ? (
            <div className="flex items-center justify-center rounded-2xl border bg-card/60 p-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t("正在加载 Agent 评测数据...")}
            </div>
          ) : agentData ? (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
                {[
                  { label: "运行次数", value: agentData.summary.totalRuns },
                  {
                    label: "自修订触发率",
                    value: `${agentData.summary.revisionRate}%`,
                  },
                  {
                    label: "修订前均分",
                    value: agentData.summary.avgBeforeScore ?? "—",
                  },
                  {
                    label: "修订后均分",
                    value: agentData.summary.avgAfterScore ?? "—",
                  },
                  {
                    label: "平均提升",
                    value:
                      agentData.summary.avgDelta === null
                        ? "—"
                        : `${agentData.summary.avgDelta >= 0 ? "+" : ""}${agentData.summary.avgDelta}`,
                  },
                  {
                    label: "当前方案均分",
                    value: agentData.summary.avgFinalScore ?? "—",
                  },
                  {
                    label: "平均耗时",
                    value: `${(agentData.summary.avgLatencyMs / 1000).toFixed(1)}s`,
                  },
                  {
                    label: "Token 总消耗",
                    value: agentData.summary.totalTokens.toLocaleString(locale),
                  },
                  {
                    label: "自动切换次数",
                    value: agentData.summary.totalFallbacks,
                  },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-white/60 bg-card/80 p-3 text-center shadow-sm dark:border-white/10"
                  >
                    <p className="text-lg font-black tabular-nums text-primary">
                      {metric.value}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {t(metric.label)}
                    </p>
                  </div>
                ))}
              </div>

              {agentData.runs.length === 0 ? (
                <div className="rounded-2xl border border-dashed bg-card/60 p-8 text-center">
                  <TrendingUp className="mx-auto h-8 w-8 text-primary/60" />
                  <p className="mt-3 text-sm font-semibold">
                    {t("还没有 Agent 运行记录")}
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                    {t("在工具创新或创业创新页使用深度模式生成一次方案后，这里会自动展示初稿与自修订的 A/B 分数对比。")}
                  </p>
                  <Link
                    href="/tool"
                    className="btn-shine mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-cyan-500/25"
                  >
                    {t("去生成深度方案")}
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {agentData.runs.map((run) => {
                    const changed =
                      run.scores.before !== null && run.scores.after !== null
                        ? run.scores.after - run.scores.before
                        : null;
                    return (
                      <div
                        key={run.id}
                        className="rounded-2xl border border-white/60 bg-card/80 p-4 shadow-sm dark:border-white/10"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                  run.mode === "business"
                                    ? "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                                    : "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                                )}
                              >
                                {run.mode === "business" ? t("创业创新") : t("工具创新")}
                              </span>
                              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                                {run.action === "iterate" ? t("迭代") : t("生成")}
                              </span>
                              {run.revision && (
                                <span
                                  className={cn(
                                    "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                    run.revision.applied
                                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                      : "bg-muted text-muted-foreground"
                                  )}
                                >
                                  {run.revision.applied
                                    ? t("已自动修订")
                                    : t("保留初稿")}
                                </span>
                              )}
                              <span className="text-[10px] text-muted-foreground">
                                {formatTime(run.createdAt, locale)}
                              </span>
                            </div>
                            <p className="mt-1.5 line-clamp-2 text-xs font-medium">
                              {run.inputPreview || t("未记录输入摘要")}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 rounded-xl border bg-background/70 px-3 py-2 text-xs font-bold tabular-nums">
                            <span>{run.scores.before ?? "—"}</span>
                            <span className="text-muted-foreground">→</span>
                            <span className="text-primary">{run.scores.final ?? "—"}</span>
                            {changed !== null && changed !== 0 && (
                              <span
                                className={
                                  changed > 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-destructive"
                                }
                              >
                                ({changed > 0 ? "+" : ""}
                                {changed})
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                          {run.decision && (
                            <>
                              <span className="rounded-full bg-background/70 px-2 py-0.5">
                                {t("复杂度")}：
                                {run.decision.complexity === "high"
                                  ? t("高")
                                  : run.decision.complexity === "medium"
                                    ? t("中")
                                    : t("低")}
                              </span>
                              <span className="rounded-full bg-background/70 px-2 py-0.5">
                                {t("检索范围")}：Top {run.decision.retrievalTopK}
                              </span>
                              {run.decision.webSearchEnabled && (
                                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                                  {t("已启用联网搜索")}
                                </span>
                              )}
                              {run.decision.replanned && (
                                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                                  {t("已触发二次检索")}
                                </span>
                              )}
                            </>
                          )}
                          <span className="rounded-full bg-background/70 px-2 py-0.5">
                            {t("工具 {count}", { count: run.toolsCount })}
                          </span>
                          <span className="rounded-full bg-background/70 px-2 py-0.5">
                            {t("依据 {count}", { count: run.sourcesCount })}
                          </span>
                          <span className="rounded-full bg-background/70 px-2 py-0.5">
                            {(run.latencyMs / 1000).toFixed(1)}s
                          </span>
                          <span className="rounded-full bg-background/70 px-2 py-0.5">
                            {run.totalTokens} tokens
                          </span>
                          {run.fallbacks > 0 && (
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                              {t("自动切换 {count} 次", { count: run.fallbacks })}
                            </span>
                          )}
                        </div>

                        {(run.revision || run.decision?.reasons?.length) && (
                          <details className="mt-3 rounded-xl border border-border/70 bg-background/50 p-3">
                            <summary className="cursor-pointer text-xs font-semibold">
                              {t("查看决策依据与 Critic 评审")}
                            </summary>
                            {run.decision?.reasons?.length ? (
                              <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                                {run.decision.reasons.map((reason) => (
                                  <li key={reason}>· {reason}</li>
                                ))}
                              </ul>
                            ) : null}
                            {run.revision && (
                              <div className="mt-2 space-y-1.5 text-[11px]">
                                <p className="text-muted-foreground">
                                  {run.revision.summary || run.revision.reason}
                                </p>
                                {run.revision.critique?.length > 0 && (
                                  <ul className="space-y-1 text-muted-foreground">
                                    {run.revision.critique.map((item) => (
                                      <li key={item}>· {item}</li>
                                    ))}
                                  </ul>
                                )}
                                {run.revision.changedSections?.length > 0 && (
                                  <p className="text-muted-foreground">
                                    {t("修订章节：")}
                                    {run.revision.changedSections.join("、")}
                                  </p>
                                )}
                              </div>
                            )}
                          </details>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : null}
        </TabsContent>

        {/* 模型能力评测 */}
        <TabsContent value="models" className="mt-4 space-y-4">
          <div className="rounded-2xl border bg-card/75 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{t("模型能力评测")}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {modelStatus
                    ? t("已配置 {count} 个供应商，自动故障转移：{fallback}", {
                        count: modelStatus.configuredCount,
                        fallback: modelStatus.fallbackEnabled ? t("已开启") : t("已关闭"),
                      })
                    : t("正在加载模型配置...")}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void runModelEvaluation()}
                disabled={
                  modelEvalLoading ||
                  modelLoading ||
                  (modelStatus?.configuredCount ?? 0) === 0
                }
              >
                {modelEvalLoading ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="mr-1.5 h-3.5 w-3.5" />
                )}
                {modelEvalLoading ? t("评测中...") : t("运行模型评测")}
              </Button>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {modelStatus?.providers.map((provider) => (
                <div
                  key={provider.id}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs",
                    provider.active
                      ? "border-primary/30 bg-primary/5"
                      : "bg-muted/20"
                  )}
                >
                  <span className="font-medium">{provider.label}</span>
                  {provider.primary && (
                    <span className="rounded-full bg-primary px-1.5 py-0.5 text-[9px] text-primary-foreground">
                      {t("主")}
                    </span>
                  )}
                  <span
                    className={cn(
                      "ml-auto rounded-full px-1.5 py-0.5 text-[9px]",
                      provider.configured
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {provider.configured ? t("已启用") : t("未配置")}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-muted-foreground">
              {t("评测分别测试结构化 JSON、Function Calling 与引用标记，真实消耗 Token，每小时最多 3 次。")}
            </p>
            {modelError && (
              <p className="mt-2 text-xs text-destructive">{modelError}</p>
            )}
          </div>

          {modelResults && modelResults.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border bg-card/75">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t("供应商")}</th>
                    <th className="px-3 py-2 font-medium">{t("结构化")}</th>
                    <th className="px-3 py-2 font-medium">{t("工具调用")}</th>
                    <th className="px-3 py-2 font-medium">{t("引用")}</th>
                    <th className="px-3 py-2 font-medium">{t("总耗时")}</th>
                    <th className="px-3 py-2 font-medium">Tokens</th>
                    <th className="px-3 py-2 font-medium">{t("结论")}</th>
                  </tr>
                </thead>
                <tbody>
                  {modelResults.map((result) => (
                    <tr key={result.id} className="border-t border-border/60">
                      <td className="px-3 py-2">
                        <p className="font-medium">{result.label}</p>
                        <p className="font-mono text-[10px] text-muted-foreground">
                          {result.model}
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <ModelTestBadge test={result.structured} />
                      </td>
                      <td className="px-3 py-2">
                        <ModelTestBadge test={result.tool} />
                      </td>
                      <td className="px-3 py-2">
                        <ModelTestBadge test={result.citation} />
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {(result.latencyMs / 1000).toFixed(1)}s
                      </td>
                      <td className="px-3 py-2 tabular-nums">{result.tokens}</td>
                      <td className="px-3 py-2">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px]",
                            result.ok
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                              : "bg-red-50 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                          )}
                        >
                          {result.ok ? t("可用") : t("部分失败")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!modelResults && (
            <div className="rounded-2xl border border-dashed bg-card/60 p-8 text-center text-sm text-muted-foreground">
              <Activity className="mx-auto mb-2 h-6 w-6 text-primary/60" />
              {t("点击「运行模型评测」测试当前所有可用供应商的结构化输出、工具调用与引用能力。")}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              {t("评测结果可用于对比不同供应商的稳定性与响应速度")}
            </span>
            <span className="inline-flex items-center gap-1">
              <Wrench className="h-3.5 w-3.5 text-primary" />
              {t("所有指标可一键导出为 Markdown 报告")}
            </span>
          </div>
        </TabsContent>

        {/* 离线能力基准 */}
        <TabsContent value="offline" className="mt-4 space-y-4">
          <OfflineBenchmarkPanel
            report={offline}
            loading={offlineLoading}
            error={offlineError}
            onRefresh={() => void loadOfflineBenchmark()}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
