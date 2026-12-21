"use client";

import { useState } from "react";
import {
  BookOpen,
  ChevronDown,
  Image as ImageIcon,
  Lightbulb,
  ListChecks,
  Sparkles,
} from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import {
  imageTypeLabel,
  type MultimodalInsight,
} from "@/lib/multimodal/insight";
import { cn } from "@/lib/utils";

/** 参考图结构化理解结果卡片（OCR / 组件 / 流程 / 设计建议 / 建议流程图） */
export function MultimodalInsightCard({
  insight,
  className,
}: {
  insight: MultimodalInsight | null;
  className?: string;
}) {
  const { t } = useLanguage();
  const [showDiagram, setShowDiagram] = useState(false);
  if (!insight) return null;

  return (
    <div
      className={cn(
        "rounded-xl border border-sky-500/25 bg-sky-500/5 p-3.5 text-xs",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 dark:text-sky-300">
          <ImageIcon className="h-4 w-4" />
          {t("多模态理解结果")}
        </span>
        <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
          {t(imageTypeLabel(insight.imageType))}
        </span>
        <span className="rounded-full bg-background/70 px-2 py-0.5 text-[10px] text-muted-foreground">
          {insight.structured ? t("结构化解析") : t("文本降级描述")}
        </span>
        {insight.ocrText.length > 0 && (
          <span className="rounded-full bg-background/70 px-2 py-0.5 text-[10px] text-muted-foreground">
            {t("OCR {count} 条", { count: insight.ocrText.length })}
          </span>
        )}
      </div>

      <p className="mt-2 text-xs leading-relaxed text-foreground/90 sm:text-sm">
        {insight.summary}
      </p>

      {insight.ocrText.length > 0 && (
        <div className="mt-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <BookOpen className="h-3.5 w-3.5" />
            {t("图中文字（OCR）")}
          </p>
          <pre className="mt-1.5 max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border/60 bg-background/75 p-2 font-sans text-[11px] leading-relaxed text-muted-foreground">
            {insight.ocrText.join("\n")}
          </pre>
        </div>
      )}

      {insight.components.length > 0 && (
        <div className="mt-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <ListChecks className="h-3.5 w-3.5" />
            {t("识别到的界面 / 元素")}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {insight.components.map((item) => (
              <span
                key={item}
                className="rounded-full border border-sky-500/25 bg-background/75 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      )}

      {insight.flows.length > 0 && (
        <div className="mt-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5" />
            {t("流程 / 交互")}
          </p>
          <ol className="mt-1.5 space-y-1">
            {insight.flows.map((item, index) => (
              <li
                key={`${index}-${item}`}
                className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground"
              >
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                  {index + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {insight.designHints.length > 0 && (
        <div className="mt-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <Lightbulb className="h-3.5 w-3.5" />
            {t("设计建议")}
          </p>
          <ul className="mt-1.5 space-y-1">
            {insight.designHints.map((item) => (
              <li
                key={item}
                className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground"
              >
                <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-sky-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-3">
        <button
          type="button"
          onClick={() => setShowDiagram((value) => !value)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:underline dark:text-sky-300"
        >
          {showDiagram ? t("收起建议流程图") : t("查看建议流程图")}
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 transition-transform",
              showDiagram && "rotate-180"
            )}
          />
        </button>
        {showDiagram && (
          <pre className="mt-1.5 overflow-x-auto rounded-lg border border-border/60 bg-background/75 p-2 text-[11px] leading-relaxed text-muted-foreground">
            {insight.mermaid}
          </pre>
        )}
      </div>
    </div>
  );
}
