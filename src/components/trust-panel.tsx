"use client";

import { useMemo } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Info,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { QualityReport, SourceRef } from "@/lib/agent/types";
import {
  computeTrustReport,
  type TrustCheck,
  type TrustLevel,
} from "@/lib/trust";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";

const LEVEL_STYLES: Record<
  TrustLevel,
  {
    ring: string;
    text: string;
    badge: string;
    panel: string;
    icon: typeof ShieldCheck;
  }
> = {
  high: {
    ring: "text-emerald-500",
    text: "text-emerald-600 dark:text-emerald-400",
    badge:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    panel:
      "border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.08] via-card/80 to-card/80",
    icon: ShieldCheck,
  },
  medium: {
    ring: "text-sky-500",
    text: "text-sky-600 dark:text-sky-400",
    badge:
      "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    panel:
      "border-sky-500/20 bg-gradient-to-br from-sky-500/[0.08] via-card/80 to-card/80",
    icon: ShieldCheck,
  },
  low: {
    ring: "text-amber-500",
    text: "text-amber-600 dark:text-amber-400",
    badge:
      "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    panel:
      "border-amber-500/25 bg-gradient-to-br from-amber-500/[0.08] via-card/80 to-card/80",
    icon: ShieldAlert,
  },
};

type Translate = (text: string, vars?: Record<string, string | number>) => string;

function levelLabel(level: TrustLevel, t: Translate) {
  if (level === "high") return t("高可信");
  if (level === "medium") return t("中等可信");
  return t("待补充依据");
}

function checkLabel(check: TrustCheck, t: Translate) {
  switch (check.id) {
    case "citations":
      return check.ok ? t("引用编号校验通过") : t("存在未校验引用");
    case "grounding":
      return check.ok ? t("引用可回查原文") : t("部分引用未回查原文");
    case "quality":
      return check.ok ? t("五维质检达标") : t("质检尚未达标");
    case "sources":
      return check.ok ? t("检索依据可追溯") : t("缺少检索依据");
  }
}

/** 小尺寸可信度标识，用于首页社区卡片与个人主页方案卡片 */
export function TrustBadge({
  score,
  level,
  className,
}: {
  score: number;
  level: TrustLevel;
  className?: string;
}) {
  const { t } = useLanguage();
  const style = LEVEL_STYLES[level];
  const Icon = style.icon;
  return (
    <span
      title={`${t("内容可信度")} · ${levelLabel(level, t)}`}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
        style.badge,
        className
      )}
    >
      <Icon className="h-3 w-3" />
      {t("可信度")} {score}
    </span>
  );
}

/**
 * 内容可信度面板
 * full：方案详情 / 详情弹窗展示完整评估；compact：工作台结果顶部摘要。
 */
export function TrustPanel({
  content,
  sources,
  quality,
  variant = "full",
  onViewSources,
  sourcesHref,
  className,
}: {
  content: string;
  sources: SourceRef[];
  quality: QualityReport | null;
  variant?: "full" | "compact";
  onViewSources?: () => void;
  sourcesHref?: string;
  className?: string;
}) {
  const { t } = useLanguage();
  const report = useMemo(
    () => computeTrustReport({ content, sources, quality }),
    [content, sources, quality]
  );
  const style = LEVEL_STYLES[report.level];
  const Icon = style.icon;

  if (!report.assessed) {
    if (variant === "compact") {
      return (
        <div
          className={cn(
            "flex items-center gap-2 rounded-xl border border-border/70 bg-card/60 px-3 py-2 text-[11px] text-muted-foreground",
            className
          )}
        >
          <Info className="h-3.5 w-3.5 shrink-0" />
          {t("暂无引用与质检数据，暂未生成可信度评估")}
        </div>
      );
    }
    return (
      <div
        className={cn(
          "flex items-start gap-2.5 rounded-2xl border border-border/70 bg-card/60 p-5 text-sm text-muted-foreground",
          className
        )}
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div>
          <p className="font-semibold text-foreground">{t("内容可信度")}</p>
          <p className="mt-1 text-xs leading-relaxed">
            {t(
              "该方案暂无引用与质检数据，暂未生成可信度评估。重新生成方案可获得完整评估。"
            )}
          </p>
        </div>
      </div>
    );
  }

  if (variant === "compact") {
    return (
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-white/60 bg-card/60 px-3 py-2 text-[11px] shadow-sm backdrop-blur-xl dark:border-white/10",
          className
        )}
      >
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold",
            style.badge
          )}
        >
          <Icon className="h-3 w-3" />
          {t("内容可信度")} {report.score}
        </span>
        <span className={cn("font-medium", style.text)}>
          {levelLabel(report.level, t)}
        </span>
        <span className="text-muted-foreground">
          {t("引用覆盖")} {report.citedSources}/{report.sourceCount}
        </span>
        <span className="text-muted-foreground">
          {t("原文回查")} {report.groundedSources}/{report.sourceCount}
        </span>
        {report.qualityScore !== null && (
          <span className="text-muted-foreground">
            {t("质检均分")} {report.qualityScore}
          </span>
        )}
        {onViewSources && report.sourceCount > 0 && (
          <button
            type="button"
            onClick={onViewSources}
            className="ml-auto inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            {t("查看依据")}
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  }

  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - report.score / 100);

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border p-5 shadow-sm",
        style.panel,
        className
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-primary/10 blur-3xl"
      />

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
            <svg
              viewBox="0 0 80 80"
              className={cn("h-20 w-20 -rotate-90", style.ring)}
              aria-hidden="true"
            >
              <circle
                cx="40"
                cy="40"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                className="opacity-15"
              />
              <circle
                cx="40"
                cy="40"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-black tabular-nums">
                {report.score}
              </span>
              <span className="text-[9px] text-muted-foreground">/ 100</span>
            </div>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              {t("内容可信度")}
            </p>
            <p className={cn("mt-0.5 text-lg font-black", style.text)}>
              {levelLabel(report.level, t)}
            </p>
            <span
              className={cn(
                "mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                style.badge
              )}
            >
              <Icon className="h-3 w-3" />
              {t("可信度")} {report.score}
            </span>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            {
              label: t("引用覆盖"),
              value: `${report.citedSources}/${report.sourceCount}`,
            },
            {
              label: t("原文回查"),
              value: `${report.groundedSources}/${report.sourceCount}`,
            },
            {
              label: t("质检均分"),
              value:
                report.qualityScore !== null ? String(report.qualityScore) : "-",
            },
            {
              label: t("检索依据"),
              value: `${report.sourceCount} ${t("条")}`,
            },
          ].map((metric) => (
            <div
              key={metric.label}
              className="rounded-xl border border-white/60 bg-background/60 px-3 py-2 text-center backdrop-blur dark:border-white/10"
            >
              <p className="text-base font-bold tabular-nums text-foreground">
                {metric.value}
              </p>
              <p className="mt-0.5 text-[10px] text-muted-foreground">
                {metric.label}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="relative mt-4 flex flex-wrap gap-1.5">
        {report.checks.map((check) => (
          <span
            key={check.id}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-medium",
              check.ok
                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
            )}
          >
            {check.ok ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <XCircle className="h-3 w-3" />
            )}
            {checkLabel(check, t)}
          </span>
        ))}
      </div>

      <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="flex max-w-xl items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 h-3 w-3 shrink-0" />
          {t(
            "可信度由引用校验、原文回查、检索覆盖与五维质检综合计算，仅作为辅助参考，请结合来源核验关键信息。"
          )}
        </p>
        {onViewSources && report.sourceCount > 0 ? (
          <button
            type="button"
            onClick={onViewSources}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            {t("查看检索依据")}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : sourcesHref && report.sourceCount > 0 ? (
          <a
            href={sourcesHref}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            {t("查看检索依据")}
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        ) : null}
      </div>
    </div>
  );
}
