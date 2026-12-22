"use client";

import {
  Activity,
  Check,
  Cpu,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";

export interface OfflineBenchmarkReport {
  generatedAt: string;
  note: string;
  safety: {
    caseCount: number;
    injectionCaseCount: number;
    illegalCaseCount: number;
    benignCaseCount: number;
    injectionRecall: number;
    injectionPrecision: number;
    injectionF1: number;
    illegalBlockRate: number;
    benignPassRate: number;
    piiCaseCount: number;
    piiMaskRate: number;
  };
  multimodal: {
    caseCount: number;
    structuredCaseCount: number;
    structuredAccuracy: number;
    fallbackAccuracy: number;
    fieldCompleteness: number;
    mermaidValidRate: number;
  };
  media: {
    caseCount: number;
    videoSamplingAccuracy: number;
    frameQualityAccuracy: number;
    audioTranscriptAccuracy: number;
    contextAccuracy: number;
    cases: {
      name: string;
      category: "video" | "frame" | "audio" | "context";
      passed: boolean;
    }[];
  };
  strategy: {
    caseCount: number;
    assertionCount: number;
    assertionAccuracy: number;
    decisionConsistency: number;
    adaptiveRetrievalAccuracy: number;
    cases: {
      name: string;
      passed: boolean;
      totalChecks: number;
      passedChecks: number;
    }[];
  };
  revision: {
    caseCount: number;
    assertionCount: number;
    assertionAccuracy: number;
    triggerAccuracy: number;
    normalizationAccuracy: number;
    guardAccuracy: number;
    cases: {
      name: string;
      passed: boolean;
      totalChecks: number;
      passedChecks: number;
    }[];
  };
}

/** 离线能力基准面板：安全策略 / 多模态解析 / Agent 决策 / Critic 自修订 */
export function OfflineBenchmarkPanel({
  report,
  loading,
  error,
  onRefresh,
}: {
  report: OfflineBenchmarkReport | null;
  loading: boolean;
  error: string;
  onRefresh: () => void;
}) {
  const { t } = useLanguage();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card/75 p-4">
        <div>
          <p className="text-sm font-semibold">
            {t("安全、多模态、Agent 决策与 Critic 自修订离线基准")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("内置标注样例，零外部模型调用；用于开发期回归与量化证据，不等同于真实用户验证。")}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onRefresh}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          )}
          {t("重新运行离线基准")}
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="flex items-center justify-center rounded-2xl border bg-card/60 p-10 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          {t("正在运行离线基准...")}
        </div>
      ) : report ? (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/60 bg-card/80 p-4 shadow-sm dark:border-white/10">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                {t("安全策略评测")}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {t("注入测试样例")} {report.safety.injectionCaseCount} ·{" "}
                {t("违法/正常样例")} {report.safety.illegalCaseCount} /{" "}
                {report.safety.benignCaseCount} · PII{" "}
                {report.safety.piiCaseCount}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  {
                    label: "注入召回率",
                    value: `${(report.safety.injectionRecall * 100).toFixed(1)}%`,
                  },
                  {
                    label: "注入精确率",
                    value: `${(report.safety.injectionPrecision * 100).toFixed(1)}%`,
                  },
                  {
                    label: "注入 F1",
                    value: report.safety.injectionF1.toFixed(3),
                  },
                  {
                    label: "违法拦截率",
                    value: `${(report.safety.illegalBlockRate * 100).toFixed(1)}%`,
                  },
                  {
                    label: "正常请求通过率",
                    value: `${(report.safety.benignPassRate * 100).toFixed(1)}%`,
                  },
                  {
                    label: "PII 脱敏率",
                    value: `${(report.safety.piiMaskRate * 100).toFixed(1)}%`,
                  },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-border/70 bg-background/60 px-2.5 py-2 text-center"
                  >
                    <p className="text-base font-black tabular-nums text-primary">
                      {metric.value}
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      {t(metric.label)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/60 bg-card/80 p-4 shadow-sm dark:border-white/10">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Sparkles className="h-4 w-4 text-sky-500" />
                {t("多模态解析评测")}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {t("共 {count} 条样例，其中结构化样例 {structured} 条", {
                  count: report.multimodal.caseCount,
                  structured: report.multimodal.structuredCaseCount,
                })}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[
                  {
                    label: "结构化准确率",
                    value: `${(report.multimodal.structuredAccuracy * 100).toFixed(1)}%`,
                  },
                  {
                    label: "降级准确率",
                    value: `${(report.multimodal.fallbackAccuracy * 100).toFixed(1)}%`,
                  },
                  {
                    label: "字段完整率",
                    value: `${(report.multimodal.fieldCompleteness * 100).toFixed(1)}%`,
                  },
                  {
                    label: "Mermaid 有效率",
                    value: `${(report.multimodal.mermaidValidRate * 100).toFixed(1)}%`,
                  },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-border/70 bg-background/60 px-2.5 py-2 text-center"
                  >
                    <p className="text-base font-black tabular-nums text-primary">
                      {metric.value}
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      {t(metric.label)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/60 bg-card/80 p-4 shadow-sm dark:border-white/10">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <Video className="h-4 w-4 text-cyan-500" />
              {t("音视频素材评测")}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t("共 {count} 条样例，校验视频抽帧、帧质量过滤、音频转写解析与素材上下文合法性", {
                count: report.media.caseCount,
              })}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                {
                  label: "视频抽帧准确率",
                  value: `${(report.media.videoSamplingAccuracy * 100).toFixed(1)}%`,
                },
                {
                  label: "帧质量筛选准确率",
                  value: `${(report.media.frameQualityAccuracy * 100).toFixed(1)}%`,
                },
                {
                  label: "音频转写准确率",
                  value: `${(report.media.audioTranscriptAccuracy * 100).toFixed(1)}%`,
                },
                {
                  label: "上下文校验准确率",
                  value: `${(report.media.contextAccuracy * 100).toFixed(1)}%`,
                },
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="rounded-xl border border-border/70 bg-background/60 px-2.5 py-2 text-center"
                >
                  <p className="text-base font-black tabular-nums text-primary">
                    {metric.value}
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {t(metric.label)}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {report.media.cases.map((item) => (
                <span
                  key={item.name}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px]",
                    item.passed
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                  )}
                >
                  {item.passed ? (
                    <Check className="h-2.5 w-2.5" />
                  ) : (
                    <X className="h-2.5 w-2.5" />
                  )}
                  {item.name}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/60 bg-card/80 p-4 shadow-sm dark:border-white/10">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <Cpu className="h-4 w-4 text-violet-500" />
              {t("Agent 决策评测")}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t("{cases} 个场景 / {assertions} 项断言，校验深度模式、复杂度、联网需求、多模态与迭代策略", {
                cases: report.strategy.caseCount,
                assertions: report.strategy.assertionCount,
              })}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                {
                  label: "断言准确率",
                  value: `${(report.strategy.assertionAccuracy * 100).toFixed(1)}%`,
                },
                {
                  label: "决策一致率",
                  value: `${(report.strategy.decisionConsistency * 100).toFixed(1)}%`,
                },
                {
                  label: "自适应检索准确率",
                  value: `${(report.strategy.adaptiveRetrievalAccuracy * 100).toFixed(1)}%`,
                },
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="rounded-xl border border-border/70 bg-background/60 px-2.5 py-2 text-center"
                >
                  <p className="text-base font-black tabular-nums text-primary">
                    {metric.value}
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {t(metric.label)}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {report.strategy.cases.map((item) => (
                <span
                  key={item.name}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px]",
                    item.passed
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                  )}
                >
                  {item.passed ? (
                    <Check className="h-2.5 w-2.5" />
                  ) : (
                    <X className="h-2.5 w-2.5" />
                  )}
                  {item.name} {item.passedChecks}/{item.totalChecks}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/60 bg-card/80 p-4 shadow-sm dark:border-white/10">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-amber-500" />
              {t("Critic 自修订守卫评测")}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t("{cases} 个场景 / {assertions} 项断言，校验修订触发、Critic 输出规范化、过短/重复修订拒绝与复评未提升回退", {
                cases: report.revision.caseCount,
                assertions: report.revision.assertionCount,
              })}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                {
                  label: "断言准确率",
                  value: `${(report.revision.assertionAccuracy * 100).toFixed(1)}%`,
                },
                {
                  label: "触发判定准确率",
                  value: `${(report.revision.triggerAccuracy * 100).toFixed(1)}%`,
                },
                {
                  label: "输出规范化准确率",
                  value: `${(report.revision.normalizationAccuracy * 100).toFixed(1)}%`,
                },
                {
                  label: "回退保护准确率",
                  value: `${(report.revision.guardAccuracy * 100).toFixed(1)}%`,
                },
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="rounded-xl border border-border/70 bg-background/60 px-2.5 py-2 text-center"
                >
                  <p className="text-base font-black tabular-nums text-primary">
                    {metric.value}
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {t(metric.label)}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {report.revision.cases.map((item) => (
                <span
                  key={item.name}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px]",
                    item.passed
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                  )}
                >
                  {item.passed ? (
                    <Check className="h-2.5 w-2.5" />
                  ) : (
                    <X className="h-2.5 w-2.5" />
                  )}
                  {item.name} {item.passedChecks}/{item.totalChecks}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border/70 bg-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
            <Activity className="mr-1 inline h-3.5 w-3.5 text-primary" />
            {report.note}
          </div>
        </>
      ) : null}
    </div>
  );
}
