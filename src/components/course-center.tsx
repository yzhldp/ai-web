"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  GraduationCap,
  KeyRound,
  ListChecks,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/user-avatar";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";
import type {
  CourseDetail,
  CourseMemberMetrics,
  CourseSummary,
} from "@/lib/course/shared";

function formatDate(iso: string, locale: string, withTime = false) {
  return new Date(iso).toLocaleString(locale, {
    month: "2-digit",
    day: "2-digit",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

function MemberMetricsPanel({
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

/** 课程与导师空间：创建/加入课程，查看成员方案与执行过程评估数据 */
export function CourseCenter() {
  const { lang, t } = useLanguage();
  const locale = lang === "en" ? "en-US" : "zh-CN";

  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CourseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [createName, setCreateName] = useState("");
  const [createDescription, setCreateDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/courses");
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || t("加载课程失败"));
      }
      const list: CourseSummary[] = Array.isArray(data?.courses)
        ? data.courses
        : [];
      setCourses(list);
      setSelectedId((previous) =>
        previous && list.some((item) => item.id === previous)
          ? previous
          : list[0]?.id ?? null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t("加载课程失败"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    let cancelled = false;
    async function loadDetail() {
      if (!selectedId) {
        setDetail(null);
        setDetailLoading(false);
        return;
      }
      setDetailLoading(true);
      try {
        const response = await fetch(`/api/courses/${selectedId}`);
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error || t("加载课程详情失败"));
        }
        if (!cancelled) setDetail(data as CourseDetail);
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : t("加载课程详情失败"));
          setDetail(null);
        }
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    }
    void loadDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedId, t]);

  const stats = useMemo(() => {
    const teaching = courses.filter((item) => item.role === "teacher").length;
    const joined = courses.filter((item) => item.role === "student").length;
    return { teaching, joined };
  }, [courses]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!createName.trim()) {
      toast.error(t("请输入课程名称"));
      return;
    }
    setCreating(true);
    try {
      const response = await fetch("/api/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: createName.trim(),
          description: createDescription.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || t("创建课程失败"));
      }
      toast.success(t("课程已创建，邀请码已生成"));
      setCreateName("");
      setCreateDescription("");
      await loadCourses();
      if (data?.course?.id) setSelectedId(data.course.id as string);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("创建课程失败"));
    } finally {
      setCreating(false);
    }
  }

  async function handleJoin(event: FormEvent) {
    event.preventDefault();
    if (!joinCode.trim()) {
      toast.error(t("请输入课程邀请码"));
      return;
    }
    setJoining(true);
    try {
      const response = await fetch("/api/courses/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: joinCode.trim() }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || t("加入课程失败"));
      }
      toast.success(
        data?.joined ? t("已加入课程") : t("你已在该课程中，已为你打开课程")
      );
      setJoinCode("");
      await loadCourses();
      if (data?.course?.id) setSelectedId(data.course.id as string);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("加入课程失败"));
    } finally {
      setJoining(false);
    }
  }

  async function handleCopyInviteCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success(t("邀请码已复制"));
      window.setTimeout(() => setCopiedCode((current) => (current === code ? null : current)), 1800);
    } catch {
      toast.error(t("复制失败，请手动选择邀请码复制"));
    }
  }

  async function handleExportReport() {
    if (!detail) return;
    setExporting(true);
    try {
      const response = await fetch(`/api/courses/${detail.course.id}/report`);
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || t("导出过程评估报告失败"));
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${detail.course.name}-${t("过程评估报告")}.md`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success(t("过程评估报告已导出"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("导出过程评估报告失败")
      );
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteCourse(course: CourseSummary) {
    if (
      !window.confirm(
        t("确定删除课程「{name}」吗？成员关系会一并清除。", {
          name: course.name,
        })
      )
    ) {
      return;
    }
    setDeletingId(course.id);
    try {
      const response = await fetch(`/api/courses/${course.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || t("删除课程失败"));
      }
      toast.success(t("课程已删除"));
      const remaining = courses.filter((item) => item.id !== course.id);
      setCourses(remaining);
      if (selectedId === course.id) {
        setSelectedId(remaining[0]?.id ?? null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("删除课程失败"));
    } finally {
      setDeletingId(null);
    }
  }

  const selectedCourse = courses.find((item) => item.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      {/* 顶部介绍与统计 */}
      <div className="relative overflow-hidden rounded-3xl border border-white/60 bg-gradient-to-br from-indigo-50 via-card to-cyan-50 p-6 shadow-xl shadow-indigo-500/10 dark:border-white/10 dark:from-indigo-950/40 dark:via-card dark:to-cyan-950/30 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-indigo-400/20 blur-3xl"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="flex min-w-0 max-w-3xl items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-blue-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/30">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                <Sparkles className="h-3 w-3" />
                {t("课程与导师场景")}
              </span>
              <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
                {t("课程与导师空间")}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {t(
                  "教师创建课程并分享邀请码，学生加入后自动沉淀方案、执行任务与 AI 检验过程数据；导师可查看成员方案并一键导出过程评估报告。"
                )}
              </p>
            </div>
          </div>

          <div className="grid w-full grid-cols-3 gap-2 sm:w-auto">
            {[
              { label: "我创建的课程", value: stats.teaching, icon: GraduationCap },
              { label: "我加入的课程", value: stats.joined, icon: Users },
              {
                label: "当前课程成员",
                value: detail?.course.memberCount ?? 0,
                icon: Target,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="glass-panel rounded-xl border border-white/60 px-3 py-2.5 text-center dark:border-white/10"
              >
                <item.icon className="mx-auto h-3.5 w-3.5 text-primary" />
                <p className="mt-1 text-lg font-black tabular-nums">{item.value}</p>
                <p className="text-[10px] text-muted-foreground">{t(item.label)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 创建与加入 */}
      <div className="grid gap-4 md:grid-cols-2">
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-white/60 bg-card/75 p-4 shadow-sm backdrop-blur-xl dark:border-white/10 sm:p-5"
        >
          <p className="flex items-center gap-1.5 text-sm font-bold">
            <Plus className="h-4 w-4 text-primary" />
            {t("创建课程")}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            {t("教师创建课程后会生成 6 位邀请码，学生凭邀请码加入即可纳入过程评估。")}
          </p>
          <div className="mt-3 space-y-2">
            <Input
              value={createName}
              onChange={(event) => setCreateName(event.target.value)}
              placeholder={t("课程名称，例如：创新创业实践课")}
              aria-label={t("课程名称")}
              maxLength={60}
            />
            <Textarea
              value={createDescription}
              onChange={(event) => setCreateDescription(event.target.value)}
              placeholder={t("课程简介（可选）：教学目标、试点班级或项目要求")}
              aria-label={t("课程简介")}
              rows={2}
              maxLength={300}
              className="text-xs"
            />
            <Button type="submit" disabled={creating} className="w-full sm:w-auto">
              {creating ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Plus className="mr-1.5 h-4 w-4" />
              )}
              {creating ? t("正在创建...") : t("创建课程")}
            </Button>
          </div>
        </form>

        <form
          onSubmit={handleJoin}
          className="rounded-2xl border border-white/60 bg-card/75 p-4 shadow-sm backdrop-blur-xl dark:border-white/10 sm:p-5"
        >
          <p className="flex items-center gap-1.5 text-sm font-bold">
            <UserPlus className="h-4 w-4 text-primary" />
            {t("通过邀请码加入课程")}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            {t("输入教师分享的邀请码加入课程，你创建的方案与执行打卡会同步给课程导师。")}
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              placeholder={t("输入 6 位课程邀请码")}
              aria-label={t("课程邀请码")}
              maxLength={12}
              className="font-mono tracking-widest sm:flex-1"
            />
            <Button type="submit" variant="outline" disabled={joining}>
              {joining ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="mr-1.5 h-4 w-4" />
              )}
              {joining ? t("正在加入...") : t("加入课程")}
            </Button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            {t("加入后可在个人主页继续生成方案，并在方案执行工作区拆解任务、打卡验收。")}
          </p>
        </form>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border bg-card/60 p-12 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          {t("正在加载课程...")}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => void loadCourses()}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            {t("重试")}
          </Button>
        </div>
      ) : courses.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card/60 p-10 text-center">
          <GraduationCap className="mx-auto h-9 w-9 text-primary/70" />
          <h2 className="mt-3 text-base font-bold sm:text-lg">
            {t("还没有课程")}
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {t("教师可在上方创建课程并分享邀请码；学生输入邀请码加入后，即可在这里查看方案与执行过程数据。")}
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* 课程列表 */}
          <aside className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">{t("我的课程")}</h2>
              <span className="text-[11px] text-muted-foreground">
                {t("共 {count} 门课程", { count: courses.length })}
              </span>
            </div>
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1 lg:max-h-[560px]">
              {courses.map((course) => {
                const selected = course.id === selectedId;
                return (
                  <button
                    key={course.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedId(course.id)}
                    className={cn(
                      "w-full rounded-2xl border p-3.5 text-left transition-all",
                      selected
                        ? "border-primary/45 bg-primary/5 shadow-md shadow-primary/10"
                        : "border-white/60 bg-card/65 hover:-translate-y-0.5 hover:border-primary/30 dark:border-white/10"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          course.role === "teacher"
                            ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
                            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                        )}
                      >
                        {course.role === "teacher" ? (
                          <GraduationCap className="h-3 w-3" />
                        ) : (
                          <Users className="h-3 w-3" />
                        )}
                        {course.role === "teacher" ? t("教师") : t("学生")}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {formatDate(course.updatedAt, locale)}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-1 text-sm font-bold">
                      {course.name}
                    </p>
                    {course.description && (
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                        {course.description}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>
                        {t("成员 {count} 人", { count: course.memberCount })}
                      </span>
                      <span className="truncate">
                        {course.owner.nickname || course.owner.username}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* 课程详情 */}
          <section className="min-w-0">
            {detailLoading ? (
              <div className="flex items-center justify-center rounded-2xl border bg-card/60 p-12 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t("正在加载课程数据...")}
              </div>
            ) : detail ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-white/60 bg-card/80 p-5 shadow-sm backdrop-blur-xl dark:border-white/10">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold",
                            detail.course.role === "teacher"
                              ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
                              : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                          )}
                        >
                          {detail.course.role === "teacher"
                            ? t("教师视图")
                            : t("学生视图")}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {t("课程教师：")}
                          {detail.course.owner.nickname ||
                            detail.course.owner.username}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          · {t("成员 {count} 人", { count: detail.course.memberCount })}
                        </span>
                      </div>
                      <h2 className="mt-2 text-xl font-black leading-snug sm:text-2xl">
                        {detail.course.name}
                      </h2>
                      {detail.course.description && (
                        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                          {detail.course.description}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {detail.course.role === "teacher" && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleExportReport()}
                            disabled={exporting}
                          >
                            {exporting ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            {exporting
                              ? t("正在导出...")
                              : t("导出过程评估报告")}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="text-destructive"
                            disabled={deletingId === detail.course.id}
                            onClick={() => void handleDeleteCourse(detail.course)}
                          >
                            {deletingId === detail.course.id ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            {t("删除课程")}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {detail.course.role === "teacher" && (
                    <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5">
                      <KeyRound className="h-4 w-4 text-primary" />
                      <span className="text-xs font-semibold text-primary">
                        {t("课程邀请码")}：
                      </span>
                      <code className="rounded-md bg-background/80 px-2.5 py-1 font-mono text-sm font-bold tracking-[0.2em] text-foreground">
                        {detail.course.inviteCode}
                      </code>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyInviteCode(detail.course.inviteCode)
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-background/70 px-2.5 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10"
                      >
                        {copiedCode === detail.course.inviteCode ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedCode === detail.course.inviteCode
                          ? t("已复制")
                          : t("复制邀请码")}
                      </button>
                      <span className="text-[11px] text-muted-foreground">
                        {t("学生加入并创建方案、执行打卡后，过程指标会实时汇总。")}
                      </span>
                    </div>
                  )}
                </div>

                {detail.course.role === "teacher" && detail.aggregate ? (
                  <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                      {[
                        {
                          label: "学生成员",
                          value: String(detail.aggregate.memberCount),
                          icon: Users,
                        },
                        {
                          label: "活跃成员",
                          value: String(detail.aggregate.activeMembers),
                          icon: Sparkles,
                        },
                        {
                          label: "累计方案",
                          value: String(detail.aggregate.planCount),
                          icon: BookOpen,
                        },
                        {
                          label: "任务完成率",
                          value: `${detail.aggregate.taskCompletionRate}%`,
                          icon: ClipboardCheck,
                        },
                        {
                          label: "AI 检验均分",
                          value:
                            detail.aggregate.avgCheckinScore === null
                              ? "—"
                              : detail.aggregate.avgCheckinScore.toFixed(1),
                          icon: BarChart3,
                        },
                        {
                          label: "检验通过率",
                          value:
                            detail.aggregate.checkinPassRate === null
                              ? "—"
                              : `${detail.aggregate.checkinPassRate}%`,
                          icon: ListChecks,
                        },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="rounded-2xl border border-white/60 bg-card/75 p-3 text-center shadow-sm backdrop-blur-xl dark:border-white/10"
                        >
                          <item.icon className="mx-auto h-4 w-4 text-primary" />
                          <p className="mt-1.5 text-lg font-black tabular-nums">
                            {item.value}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {t(item.label)}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold">
                          {t("成员过程数据")}
                        </h3>
                        <p className="text-[11px] text-muted-foreground">
                          {t("点击方案可查看成员方案详情；AI 检验评分来自执行工作区的任务打卡记录。")}
                        </p>
                      </div>
                    </div>

                    {detail.members.length === 0 ? (
                      <div className="rounded-2xl border border-dashed bg-card/60 p-8 text-center">
                        <UserPlus className="mx-auto h-8 w-8 text-primary/70" />
                        <p className="mt-2 text-sm font-semibold">
                          {t("还没有学生加入课程")}
                        </p>
                        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                          {t("将邀请码 {code} 发给学生，学生加入并创建方案后，这里会显示过程指标与方案列表。", {
                            code: detail.course.inviteCode,
                          })}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {detail.members.map((member) => (
                          <MemberMetricsPanel
                            key={member.userId}
                            member={member}
                            locale={locale}
                          />
                        ))}
                      </div>
                    )}
                  </>
                ) : detail.me ? (
                  <>
                    <div>
                      <h3 className="text-sm font-bold">{t("我的过程数据")}</h3>
                      <p className="text-[11px] text-muted-foreground">
                        {t("你的方案与执行打卡会同步给课程导师，用于过程性评估。")}
                      </p>
                    </div>
                    <MemberMetricsPanel
                      member={detail.me}
                      locale={locale}
                      showExecutionLink
                    />
                    {detail.me.plans.length === 0 && (
                      <div className="flex flex-wrap gap-2">
                        <Link
                          href="/tool"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-cyan-500/25"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {t("去生成工具方案")}
                          <ArrowRightIcon />
                        </Link>
                        <Link
                          href="/business"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold hover:border-primary/40"
                        >
                          {t("去生成创业方案")}
                          <ArrowRightIcon />
                        </Link>
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            ) : selectedCourse ? (
              <div className="rounded-2xl border bg-card/70 p-8 text-center text-sm text-muted-foreground">
                {t("请选择左侧课程查看详情")}
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}

function ArrowRightIcon() {
  return <ArrowUpRight className="h-3.5 w-3.5" />;
}
