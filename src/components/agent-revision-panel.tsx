"use client";

import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { diffLines } from "@/lib/diff";
import type { AgentRevision } from "@/lib/agent/types";

/** 展示 Critic 自评审结果：分数变化、问题清单、修订章节与行级 Diff */
export function AgentRevisionPanel({ revision }: { revision: AgentRevision }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const diff = useMemo(
    () =>
      revision.applied
        ? diffLines(revision.originalContent, revision.revisedContent)
        : [],
    [revision.applied, revision.originalContent, revision.revisedContent]
  );
  const delta = revision.afterScore - revision.beforeScore;

  return (
    <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300">
          <Sparkles className="h-3.5 w-3.5" />
          {t("Critic 自评审与自动修订")}
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            revision.applied
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {revision.applied ? t("已自动修订") : t("保留初稿")}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-semibold tabular-nums">
          {revision.beforeScore}
          <ArrowRight className="h-3 w-3 text-muted-foreground" />
          {revision.afterScore}
          {delta > 0 ? (
            <span className="text-emerald-600 dark:text-emerald-400">
              (+{delta})
            </span>
          ) : delta < 0 ? (
            <span className="text-destructive">({delta})</span>
          ) : null}
        </span>
        {revision.applied && diff.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-violet-500/30 bg-background/70 px-2.5 py-1 text-[11px] font-medium text-violet-700 transition-colors hover:bg-violet-500/10 dark:text-violet-300"
          >
            {open ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
            {open ? t("收起修订对比") : t("查看修订对比")}
          </button>
        )}
      </div>

      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {revision.summary || revision.reason}
      </p>

      {revision.critique.length > 0 && (
        <ul className="mt-2 space-y-1">
          {revision.critique.slice(0, 4).map((item) => (
            <li
              key={item}
              className="flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground"
            >
              <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-violet-500" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}

      {revision.changedSections.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] text-muted-foreground">
            {t("修订章节：")}
          </span>
          {revision.changedSections.map((section) => (
            <span
              key={section}
              className="rounded-full border border-violet-500/25 bg-background/70 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300"
            >
              {section}
            </span>
          ))}
        </div>
      )}

      {open && diff.length > 0 && (
        <div className="mt-3 max-h-72 overflow-auto rounded-lg border bg-background/85 p-2 font-mono text-[11px] leading-relaxed">
          {diff.map((line, index) => (
            <div
              key={`${index}-${line.type}`}
              className={`whitespace-pre-wrap break-words rounded px-1 ${
                line.type === "add"
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : line.type === "remove"
                    ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                    : "text-muted-foreground"
              }`}
            >
              <span className="mr-1.5 select-none opacity-60">
                {line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}
              </span>
              {line.text || " "}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
