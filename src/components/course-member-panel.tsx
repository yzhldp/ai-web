"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { UserAvatar } from "@/components/user-avatar";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";
import type { CourseMemberMetrics } from "@/lib/course/shared";

export function formatDate(iso: string, locale: string, withTime = false) {
  return new Date(iso).toLocaleString(locale, {
    month: "2-digit",
    day: "2-digit",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

/**
 * 课程成员过程数据面板
 * 展示方案列表、任务完成率、AI 检验均分、最近打卡与执行进度。
 */
export function MemberMetricsPanel({
  member,
  locale,
  showExecutionLink = false,
}: {
  member: CourseMemberMetrics;
  locale: string;
  showExecutionLink?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <div className="rounded-2xl border border-white/60 bg-card/80 p-4 shadow-sm backdrop-blur-xl dark:border-white/10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <UserAvatar
            user={{
              id: member.userId,
              username: member.username,
              nickname: member.nickname,
              avatar: member.avatar,
            }}
            className="h-9 w-9"
            fallbackClassName="text-xs"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">
              {member.nickname || member.username}
            </p>
            <p className="text-[11px] text-muted-foreground">
              @{member.username} · {t("加入于")} {formatDate(member.joinedAt, locale)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary">
            {t("任务完成率")} {member.taskCompletionRate}%
          </span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
            {t("最近活跃")} {formatDate(member.latestActivityAt, locale, true)}
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          {
            label: "任务进度",
            value: `${member.completedCount}/${member.taskCount}`,
            hint: t("待改进 {needs} · 待执行 {todo}", {
              needs: member.needsWorkCount,
              todo: member.todoCount,
            }),
          },
          {
            label: "AI 检验均分",
            value:
              member.avgCheckinScore === null
                ? "—"
                : member.avgCheckinScore.toFixed(1),
            hint: t("已检验 {count} 项", { count: member.gradedTaskCount }),
          },
          {
            label: "检验通过率",
            value:
              member.checkinPassRate === null
                ? "—"
                : `${member.checkinPassRate}%`,
            hint: t("通过 {count} 项", { count: member.passedCheckinCount }),
          },
          {
            label: "打卡次数",
            value: String(member.checkinCount),
            hint: t("工作区 {count} 个", { count: member.workspaceCount }),
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-border/70 bg-background/60 px-2.5 py-2"
          >
            <p className="text-[10px] text-muted-foreground">{t(item.label)}</p>
            <p className="mt-0.5 text-base font-black tabular-nums">{item.value}</p>
            <p className="text-[10px] text-muted-foreground">{item.hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-500"
          style={{ width: `${member.taskCompletionRate}%` }}
        />
      </div>

      {member.latestCheckin && (
        <div className="mt-3 rounded-xl border border-border/70 bg-muted/30 p-2.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">
              {t("最近打卡：")}
              {member.latestCheckin.taskTitle || t("任务")}
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 font-semibold",
                member.latestCheckin.passed
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
              )}
            >
              {member.latestCheckin.score} {t("分")} ·{" "}
              {member.latestCheckin.passed ? t("通过") : t("待改进")}
            </span>
            <span className="ml-auto text-muted-foreground">
              {formatDate(member.latestCheckin.createdAt, locale, true)}
            </span>
          </div>
          {member.latestCheckin.summary && (
            <p className="mt-1.5 line-clamp-2 text-muted-foreground">
              {member.latestCheckin.summary}
            </p>
          )}
        </div>
      )}

      <div className="mt-3">
        <p className="text-[11px] font-semibold text-muted-foreground">
          {t("方案列表")}
        </p>
        {member.plans.length ? (
          <div className="mt-1.5 space-y-1.5">
            {member.plans.map((plan) => (
              <div
                key={plan.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/70 px-2.5 py-1.5 text-[11px]"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                      plan.mode === "tool"
                        ? "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                        : "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                    )}
                  >
                    {plan.mode === "tool" ? t("工具创新") : t("创业创新")}
                  </span>
                  <Link
                    href={`/plans/${plan.id}`}
                    className="max-w-[16rem] truncate font-medium text-primary hover:underline"
                  >
                    {plan.title}
                  </Link>
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    {plan.visibility === "public" ? t("公开") : t("私有")}
                  </span>
                  {plan.hasWorkspace && (
                    <span className="rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300">
                      {t("已建执行区")}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <span>{formatDate(plan.updatedAt, locale)}</span>
                  <Link
                    href={`/plans/${plan.id}`}
                    className="inline-flex items-center gap-0.5 text-primary hover:underline"
                  >
                    {t("查看方案")}
                    <ArrowUpRight className="h-2.5 w-2.5" />
                  </Link>
                  {showExecutionLink && (
                    <Link
                      href={`/execution?plan=${plan.id}`}
                      className="text-primary hover:underline"
                    >
                      {t("去执行")}
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-1.5 rounded-lg border border-dashed border-border/70 px-2.5 py-2 text-[11px] text-muted-foreground">
            {t("暂无方案，去生成第一份项目方案吧。")}
          </p>
        )}
      </div>
    </div>
  );
}
