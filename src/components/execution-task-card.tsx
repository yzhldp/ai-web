"use client";

import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/language-provider";
import { getBuiltInMaterial } from "@/lib/execution/library";
import type {
  ExecutionMaterialView,
  ExecutionTaskStatus,
  ExecutionTaskView,
} from "@/lib/execution/shared";

const STATUS_META: Record<
  ExecutionTaskStatus,
  {
    label: string;
    icon: typeof Circle;
    badge: string;
    border: string;
    iconColor: string;
  }
> = {
  todo: {
    label: "待执行",
    icon: Circle,
    badge: "bg-muted text-muted-foreground",
    border: "border-l-slate-300 dark:border-l-slate-600",
    iconColor: "text-slate-400",
  },
  completed: {
    label: "已通过",
    icon: CheckCircle2,
    badge:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
    border: "border-l-emerald-500",
    iconColor: "text-emerald-500",
  },
  needs_work: {
    label: "待改进",
    icon: AlertCircle,
    badge: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
    border: "border-l-amber-500",
    iconColor: "text-amber-500",
  },
};

function formatDateTime(value: string, locale: string) {
  return new Date(value).toLocaleString(locale, {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function TaskMaterialIcon({ kind }: { kind: string }) {
  if (kind === "image") return <ImageIcon className="h-3 w-3 shrink-0" />;
  if (kind === "link") return <Globe className="h-3 w-3 shrink-0" />;
  return <FileText className="h-3 w-3 shrink-0" />;
}

export interface ExecutionTaskCardProps {
  task: ExecutionTaskView;
  materials: ExecutionMaterialView[];
  locale: string;
  isCheckinOpen: boolean;
  checkinNote: string;
  checkinUrl: string;
  checkingIn: boolean;
  deleting: boolean;
  onOpenCheckin: (task: ExecutionTaskView) => void;
  onCancelCheckin: () => void;
  onCheckinNoteChange: (value: string) => void;
  onCheckinUrlChange: (value: string) => void;
  onSubmitCheckin: (task: ExecutionTaskView) => void;
  onDelete: (task: ExecutionTaskView) => void;
}

/**
 * 执行任务卡片
 * 展示任务教程、配套资料、打卡记录与 AI 检验结果，并承载打卡表单。
 */
export function ExecutionTaskCard({
  task,
  materials,
  locale,
  isCheckinOpen,
  checkinNote,
  checkinUrl,
  checkingIn,
  deleting,
  onOpenCheckin,
  onCancelCheckin,
  onCheckinNoteChange,
  onCheckinUrlChange,
  onSubmitCheckin,
  onDelete,
}: ExecutionTaskCardProps) {
  const { t } = useLanguage();
  const meta = STATUS_META[task.status];
  const StatusIcon = meta.icon;
  const latest = task.latestCheckin;

  const taskMaterials: {
    key: string;
    title: string;
    href: string | null;
    kind: string;
  }[] = [];
  for (const ref of task.materialRefs) {
    if (ref.source === "builtin") {
      const material = getBuiltInMaterial(ref.id);
      if (material) {
        taskMaterials.push({
          key: `builtin:${material.id}`,
          title: material.title,
          href: material.url,
          kind: material.kind,
        });
      }
    } else {
      const material = materials.find((item) => item.id === ref.id);
      if (material) {
        taskMaterials.push({
          key: `material:${material.id}`,
          title: material.title,
          href: material.file?.url ?? material.url ?? null,
          kind: material.file?.kind ?? "link",
        });
      }
    }
  }

  return (
    <article
      className={`rounded-2xl border border-l-4 border-white/60 bg-card/80 p-4 shadow-sm dark:border-white/10 ${meta.border}`}
    >
      <div className="flex items-start gap-3">
        <StatusIcon className={`mt-0.5 h-5 w-5 shrink-0 ${meta.iconColor}`} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold leading-snug sm:text-base">
              {task.title}
            </h3>
            {task.phase && (
              <span className="rounded-full border border-border/70 bg-background/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {task.phase}
              </span>
            )}
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}
            >
              {t(meta.label)}
            </span>
          </div>
          {task.description && (
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {task.description}
            </p>
          )}

          {(task.tutorial || task.steps.length > 0 || taskMaterials.length > 0) && (
            <div className="mt-3 rounded-xl border border-sky-500/20 bg-sky-500/5 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
                  <BookOpen className="h-3.5 w-3.5" />
                  {t("任务教程与配套资料")}
                </p>
                <span className="text-[10px] text-muted-foreground">
                  {t("按步骤执行并查阅对应资料")}
                </span>
              </div>

              {task.tutorial && (
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                  {task.tutorial}
                </p>
              )}

              {task.steps.length > 0 && (
                <ol className="mt-2.5 space-y-1.5">
                  {task.steps.map((step, index) => (
                    <li
                      key={`${task.id}-step-${index}`}
                      className="flex items-start gap-2 text-xs leading-relaxed"
                    >
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              )}

              {taskMaterials.length > 0 && (
                <div className="mt-2.5">
                  <p className="text-[11px] font-semibold text-muted-foreground">
                    {t("配套资料")}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {taskMaterials.map((material) =>
                      material.href ? (
                        <a
                          key={material.key}
                          href={material.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-sky-500/25 bg-background/80 px-2.5 py-1 text-[11px] font-medium text-sky-700 transition-colors hover:border-sky-500/50 hover:bg-sky-500/10 dark:text-sky-300"
                        >
                          <TaskMaterialIcon kind={material.kind} />
                          {material.title}
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ) : (
                        <span
                          key={material.key}
                          className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/70 px-2.5 py-1 text-[11px] text-muted-foreground"
                        >
                          <TaskMaterialIcon kind={material.kind} />
                          {material.title}
                        </span>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {latest && (
            <div className="mt-3 rounded-xl border border-border/70 bg-muted/35 p-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-bold text-foreground">
                  {t("得分 {score} / 100", { score: latest.score })}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-semibold ${
                    latest.passed
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                      : "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                  }`}
                >
                  {latest.passed ? t("通过") : t("待改进")}
                </span>
                <span className="rounded-full bg-background/80 px-2 py-0.5 font-medium text-muted-foreground">
                  {latest.source === "ai" ? t("AI 检验") : t("本地规则校验")}
                </span>
                <span className="ml-auto text-muted-foreground">
                  {formatDateTime(latest.createdAt, locale)}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed sm:text-sm">
                {latest.summary}
              </p>
              {latest.strengths.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {latest.strengths.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-1.5 text-xs text-muted-foreground"
                    >
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
              {latest.suggestions.length > 0 && (
                <ul className="mt-1.5 space-y-1">
                  {latest.suggestions.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-1.5 text-xs text-muted-foreground"
                    >
                      <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 line-clamp-2 text-[11px] text-muted-foreground">
                {t("本次打卡：")}
                {latest.note}
              </p>
              {latest.evidenceUrl && (
                <a
                  href={latest.evidenceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                >
                  {t("查看成果链接")}
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          {isCheckinOpen ? (
            <div className="mt-3 space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-3">
              <Textarea
                value={checkinNote}
                onChange={(event) => onCheckinNoteChange(event.target.value)}
                placeholder={t("描述你完成了什么、产出物与验证结果...")}
                aria-label={t("执行成果说明")}
                rows={3}
                maxLength={4000}
                className="text-xs"
              />
              <Input
                value={checkinUrl}
                onChange={(event) => onCheckinUrlChange(event.target.value)}
                placeholder={t("成果链接（可选，https://...）")}
                aria-label={t("成果链接")}
                maxLength={500}
                className="text-xs"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={checkingIn}
                  onClick={onCancelCheckin}
                >
                  {t("取消")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={checkingIn}
                  onClick={() => onSubmitCheckin(task)}
                >
                  {checkingIn ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  {checkingIn
                    ? t("AI 正在检验成果...")
                    : t("提交打卡并检验")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={task.status === "completed" ? "outline" : "default"}
                disabled={checkingIn}
                onClick={() => onOpenCheckin(task)}
              >
                <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
                {latest
                  ? latest.passed
                    ? t("更新打卡")
                    : t("重新打卡")
                  : t("打卡提交")}
              </Button>
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label={t("删除任务")}
          disabled={deleting}
          onClick={() => onDelete(task)}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
        >
          {deleting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </article>
  );
}
