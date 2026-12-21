"use client";

import { memo } from "react";
import { useLanguage } from "@/components/language-provider";
import {
  Brain,
  BookOpen,
  Wrench,
  PenLine,
  ShieldCheck,
  Check,
  Loader2,
  X,
  Minus,
  Sparkles,
} from "lucide-react";
import type { AgentDecision, AgentStage } from "@/lib/agent/types";

const COMPLEXITY_LABEL_KEY: Record<AgentDecision["complexity"], string> = {
  low: "低",
  medium: "中",
  high: "高",
};

export type StageStatus = "pending" | "running" | "done" | "error" | "skip";

export interface StageView {
  stage: AgentStage;
  label: string;
  status: StageStatus;
  detail?: string;
  durationMs?: number;
}

const ICONS: Record<AgentStage, typeof Brain> = {
  analyze: Brain,
  retrieve: BookOpen,
  tools: Wrench,
  generate: PenLine,
  quality: ShieldCheck,
};

function formatDuration(ms?: number) {
  if (!ms || ms < 0) return "";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

/**
 * Agent 工作流时间线
 * 展示自主决策结果与五个阶段的实时状态、耗时，让生成过程可观测、可解释。
 */
export const AgentTimeline = memo(function AgentTimeline({
  stages,
  decision,
}: {
  stages: StageView[];
  decision?: AgentDecision | null;
}) {
  const { t } = useLanguage();
  return (
    <div className="rounded-xl border bg-muted/30 p-3">
      {decision && (
        <div className="mb-3 rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              {t("自主决策")}
            </span>
            <span className="rounded-full bg-background/80 px-2 py-0.5">
              {t("策略")}：
              {decision.strategy === "deep" ? t("深度模式") : t("快速模式")}
            </span>
            <span className="rounded-full bg-background/80 px-2 py-0.5">
              {t("复杂度")}：{t(COMPLEXITY_LABEL_KEY[decision.complexity])}
            </span>
            <span className="rounded-full bg-background/80 px-2 py-0.5">
              {t("检索范围")}：Top {decision.retrievalTopK}
            </span>
            {decision.toolPlan.length > 0 && (
              <span className="rounded-full bg-background/80 px-2 py-0.5">
                {t("工具组合")}：{decision.toolPlan.join(" / ")}
              </span>
            )}
            {decision.webSearchEnabled && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                {t("已启用联网搜索")}
              </span>
            )}
            {decision.replanned && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
                {t("已触发二次检索")}
              </span>
            )}
          </div>
          {decision.reasons.length > 0 && (
            <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
              {decision.reasons.join("；")}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        {stages.map((item, index) => {
          const Icon = ICONS[item.stage];
          const running = item.status === "running";
          const done = item.status === "done";
          const failed = item.status === "error";
          const skipped = item.status === "skip";

          return (
            <div key={item.stage} className="flex flex-1 items-start gap-2">
              <div className="flex flex-col items-center">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    failed
                      ? "border-destructive bg-destructive/10 text-destructive"
                      : done
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : running
                          ? "border-primary bg-primary/10 text-primary"
                          : skipped
                            ? "border-muted-foreground/30 bg-muted text-muted-foreground"
                            : "border-muted-foreground/30 bg-background text-muted-foreground"
                  }`}
                >
                  {failed ? (
                    <X className="h-4 w-4" />
                  ) : done ? (
                    <Check className="h-4 w-4" />
                  ) : running ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : skipped ? (
                    <Minus className="h-4 w-4" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </div>
                {index < stages.length - 1 && (
                  <div
                    className={`mt-1 hidden h-px w-full min-w-4 sm:block ${
                      done ? "bg-emerald-500/50" : "bg-border"
                    }`}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 pb-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-xs font-medium ${
                      running ? "text-primary" : done ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {t(item.label)}
                  </span>
                  {item.durationMs ? (
                    <span className="text-[10px] text-muted-foreground">
                      {formatDuration(item.durationMs)}
                    </span>
                  ) : null}
                </div>
                {item.detail && (
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                    {item.detail}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

export function createInitialStages(): StageView[] {
  return (["analyze", "retrieve", "tools", "generate", "quality"] as AgentStage[]).map(
    (stage) => ({
      stage,
      label:
        stage === "analyze"
          ? "需求解析"
          : stage === "retrieve"
            ? "知识检索"
            : stage === "tools"
              ? "工具推理"
              : stage === "generate"
                ? "方案生成"
                : "质检与架构图",
      status: "pending" as StageStatus,
    })
  );
};
