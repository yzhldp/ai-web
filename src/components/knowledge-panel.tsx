"use client";

import { useCallback, useEffect, useState } from "react";
import { Database, Loader2, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SourceRef } from "@/lib/agent/types";
import { useLanguage } from "@/components/language-provider";

interface KnowledgeStats {
  documents: number;
  chunks: number;
  dimensions: number;
  categories: string[];
  docs: { id: string; title: string; category: string; tags: string[]; chunks: number }[];
}

type EvalCategory = "single" | "multi" | "paraphrase" | "no-answer";

interface RagEvalCase {
  query: string;
  category: EvalCategory;
  expectedDocIds: string[];
  recall: number;
  hit: boolean;
  reciprocalRank: number;
  precisionAt6: number;
  ndcgAt6: number;
  firstRelevantRank: number | null;
  top1Coverage: number;
  refused: boolean | null;
  retrieved: { docId: string; docTitle: string; score: number; coverage: number }[];
}

interface RagEvalSummary {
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
  cases: RagEvalCase[];
}

const CATEGORY_LABELS: Record<EvalCategory, string> = {
  single: "单文档",
  multi: "多文档",
  paraphrase: "同义改写",
  "no-answer": "无答案",
};

const SAMPLE_QUERIES = ["AI 应用如何做 RAG", "小团队开发排期怎么估", "教育产品合规风险"];

/**
 * 知识库面板
 * 展示 RAG 语料规模与分类，并提供混合检索调试，便于评委验证检索效果。
 */
export function KnowledgePanel() {
  const { t } = useLanguage();
  const [stats, setStats] = useState<KnowledgeStats | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SourceRef[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [evaluating, setEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<RagEvalSummary | null>(null);
  const [evalError, setEvalError] = useState("");

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/knowledge");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("知识库加载失败"));
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("知识库加载失败"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  async function handleSearch(value?: string) {
    const keyword = (value ?? query).trim();
    if (!keyword) return;
    setQuery(keyword);
    setSearching(true);
    setError("");
    try {
      const res = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: keyword, topK: 5 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("检索失败"));
      setResults(data.results ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("检索失败"));
    } finally {
      setSearching(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t("正在加载知识库索引...")}
      </div>
    );
  }

  async function runEvaluation() {
    setEvaluating(true);
    setEvalError("");
    try {
      const res = await fetch("/api/knowledge/evaluate", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("评测失败"));
      setEvaluation(data);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : t("评测失败"));
    } finally {
      setEvaluating(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "领域文档", value: stats?.documents ?? 0 },
          { label: "知识切块", value: stats?.chunks ?? 0 },
          { label: "向量维度", value: stats?.dimensions ?? 0 },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border bg-background p-3 text-center">
            <p className="text-lg font-bold text-primary">{item.value}</p>
            <p className="text-[11px] text-muted-foreground">{t(item.label)}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border bg-background p-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
          <Database className="h-3.5 w-3.5 text-primary" />
          {t("内置知识库（随服务端打包，无需外部向量库）")}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {stats?.docs.map((doc) => (
            <span
              key={doc.id}
              className="rounded-md bg-muted px-2 py-1 text-[11px]"
              title={doc.tags.join("、")}
            >
              {doc.title} · {doc.chunks}
            </span>
          ))}
        </div>
      </div>

      <div>
        <div className="flex gap-2">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") handleSearch();
            }}
            placeholder={t("输入关键词体验混合检索...")}
            aria-label={t("知识库检索关键词")}
            className="flex-1"
          />
          <Button
            onClick={() => handleSearch()}
            disabled={searching || !query.trim()}
            aria-label={t("检索知识库")}
            className="gap-1"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {t("检索")}
          </Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Sparkles className="h-3 w-3" />
            {t("试试：")}
          </span>
          {SAMPLE_QUERIES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => handleSearch(sample)}
              className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary hover:text-primary"
            >
              {t(sample)}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      {results && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {t("命中")} {results.length} {t("条（融合得分 = 0.6 × 向量余弦 + 0.4 × BM25 归一化）")}
          </p>
          {results.map((item, index) => (
            <div key={item.id} className="rounded-lg border bg-background p-3">
              <div className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-[11px] font-semibold text-primary">
                  {index + 1}
                </span>
                <span className="text-xs font-medium">
                  {item.docTitle} · {item.heading}
                </span>
                <span className="ml-auto text-[10px] text-emerald-600">{item.score}</span>
              </div>
              <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                {item.content}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* RAG 量化评测 */}
      <div className="rounded-lg border bg-background p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold">{t("检索质量评测")}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {t("内置 100 条标注查询与混合检索 + 特征重排，计算 Recall@K / HitRate / MRR / Precision / nDCG / 拒答准确率")}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="gap-1"
            onClick={runEvaluation}
            disabled={evaluating}
          >
            {evaluating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {evaluating ? t("评测中...") : t("运行评测")}
          </Button>
        </div>

        {evalError && <p className="mt-2 text-xs text-destructive">{evalError}</p>}

        {evaluation && (
          <>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {t("共")} {evaluation.caseCount} {t("条：有答案")} {evaluation.answerableCount}{" "}
              {t("条 · 无答案")} {evaluation.noAnswerCount} {t("条 · 平均单条耗时")}{" "}
              {evaluation.avgLatencyMs}ms
            </p>

            <div className="mt-2 overflow-x-auto rounded-md border">
              <table className="w-full text-[11px]">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1.5 text-left font-medium">Top-K</th>
                    <th className="px-2 py-1.5 text-right font-medium">Recall@K</th>
                    <th className="px-2 py-1.5 text-right font-medium">HitRate@K</th>
                  </tr>
                </thead>
                <tbody>
                  {evaluation.ks.map((k) => (
                    <tr key={k} className="border-t">
                      <td className="px-2 py-1.5">K = {k}</td>
                      <td className="px-2 py-1.5 text-right font-semibold text-primary">
                        {(evaluation.recallAtK[String(k)] * 100).toFixed(1)}%
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {(evaluation.hitRateAtK[String(k)] * 100).toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "MRR", value: evaluation.mrr.toFixed(3) },
                { label: "Precision@6", value: evaluation.precisionAt6.toFixed(3) },
                { label: "nDCG@6", value: evaluation.ndcgAt6.toFixed(3) },
                { label: "拒答准确率", value: `${(evaluation.refusalAccuracy * 100).toFixed(1)}%` },
              ].map((metric) => (
                <div key={metric.label} className="rounded-md bg-muted/40 p-2 text-center">
                  <p className="text-sm font-bold text-primary">{metric.value}</p>
                  <p className="text-[10px] text-muted-foreground">{t(metric.label)}</p>
                </div>
              ))}
            </div>

            <div className="mt-3 space-y-1">
              {evaluation.cases.map((item) => {
                const passed =
                  item.category === "no-answer" ? item.refused === true : item.hit;
                return (
                  <details
                    key={item.query}
                    className="rounded bg-muted/30 px-2 py-1 text-[11px]"
                  >
                    <summary className="flex cursor-pointer list-none items-center gap-1.5">
                      <span className="shrink-0 rounded bg-background px-1 text-[9px] text-muted-foreground">
                        {t(CATEGORY_LABELS[item.category])}
                      </span>
                      <span className="min-w-0 flex-1 truncate" title={item.query}>
                        {item.query}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] ${
                          passed
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : "bg-red-50 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                        }`}
                      >
                        {item.category === "no-answer"
                          ? item.refused
                            ? t("正确拒答")
                            : t("未拒答")
                          : item.hit
                            ? t("命中")
                            : t("未命中")}
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        {item.category === "no-answer"
                          ? `${t("覆盖")} ${Math.round(item.top1Coverage * 100)}%`
                          : `R ${Math.round(item.recall * 100)}%`}
                      </span>
                    </summary>
                    <div className="mt-1 space-y-0.5 pb-1 text-muted-foreground">
                      <p>
                        {t("期望：")}
                        {item.expectedDocIds.length
                          ? item.expectedDocIds.join("、")
                          : t("无（应拒答）")}
                        {item.firstRelevantRank
                          ? ` · ${t("首个命中名次")} ${item.firstRelevantRank}`
                          : ""}
                      </p>
                      {item.retrieved.slice(0, 3).map((doc, index) => (
                        <p key={`${doc.docId}-${index}`} className="truncate">
                          Top{index + 1}: {doc.docTitle} ({doc.docId}) score{" "}
                          {doc.score} · {t("覆盖")} {Math.round(doc.coverage * 100)}%
                        </p>
                      ))}
                    </div>
                  </details>
                );
              })}
            </div>

            <p className="mt-2 text-[10px] text-muted-foreground">
              {t("拒答判定：Top-1 融合得分低于")} {evaluation.refusalThreshold}{" "}
              {t("或实词覆盖率低于")}{" "}
              {Math.round(evaluation.refusalCoverageThreshold * 100)}%{" "}
              {t("视为无可靠依据。指标用于开发期对比检索策略，不代表线上真实查询分布。")}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
