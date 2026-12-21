"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  ListChecks,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/components/language-provider";
import { deriveWorkspaceTitle } from "@/lib/execution/tasks";

const ExecutionMaterialLibrary = dynamic(
  () =>
    import("@/components/execution-material-library").then(
      (mod) => mod.ExecutionMaterialLibrary
    ),
  {
    loading: () => (
      <div className="h-48 animate-pulse rounded-2xl bg-muted/50" />
    ),
  }
);
import { getBuiltInMaterial } from "@/lib/execution/library";
import type {
  ExecutionCheckinView,
  ExecutionTaskStatus,
  ExecutionTaskView,
  ExecutionWorkspaceDetail,
  ExecutionWorkspaceSummary,
} from "@/lib/execution/shared";

interface UserPlan {
  id: string;
  mode: string;
  painPoint: string;
  demand: string;
  idea: string;
  content: string;
  visibility?: string;
  createdAt: string;
  updatedAt: string;
}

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

function formatDate(value: string, locale: string) {
  return new Date(value).toLocaleDateString(locale, {
    month: "2-digit",
    day: "2-digit",
  });
}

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

/**
 * 方案执行工作区
 * - 选择已生成的方案，AI 拆解为可执行任务或手动添加；
 * - 任务打卡提交成果，由 AI 检验并给出评分与改进建议；
 * - 工作区内置资料库，沉淀执行任务所需的学习资料与常用资源。
 */
export function ExecutionWorkspace({ initialPlanId }: { initialPlanId?: string }) {
  const { lang, t } = useLanguage();
  const locale = lang === "en" ? "en-US" : "zh-CN";

  const [plans, setPlans] = useState<UserPlan[]>([]);
  const [workspaces, setWorkspaces] = useState<ExecutionWorkspaceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<ExecutionWorkspaceDetail | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [creating, setCreating] = useState(false);
  const [activeTab, setActiveTab] = useState<"tasks" | "materials">("tasks");

  const [generatingTasks, setGeneratingTasks] = useState(false);
  const [showAddTask, setShowAddTask] = useState(false);
  const [manualTitle, setManualTitle] = useState("");
  const [manualPhase, setManualPhase] = useState("");
  const [manualDesc, setManualDesc] = useState("");
  const [addingTask, setAddingTask] = useState(false);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);

  const [checkinTaskId, setCheckinTaskId] = useState<string | null>(null);
  const [checkinNote, setCheckinNote] = useState("");
  const [checkinUrl, setCheckinUrl] = useState("");
  const [checkingInId, setCheckingInId] = useState<string | null>(null);

  const refreshWorkspaces = useCallback(async () => {
    try {
      const response = await fetch("/api/execution/workspaces");
      const data = await response.json().catch(() => null);
      if (response.ok && Array.isArray(data?.items)) {
        setWorkspaces(data.items as ExecutionWorkspaceSummary[]);
      }
    } catch {
      // 统计刷新失败不影响主流程
    }
  }, []);

  const loadWorkspace = useCallback(
    async (workspaceId: string) => {
      setLoadingWorkspace(true);
      try {
        const response = await fetch(`/api/execution/workspaces/${workspaceId}`);
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error || t("加载执行工作区失败"));
        setWorkspace(data.workspace as ExecutionWorkspaceDetail);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("加载执行工作区失败"));
        setWorkspace(null);
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [t]
  );

  useEffect(() => {
    let cancelled = false;
    async function init() {
      setLoading(true);
      setError("");
      try {
        const [plansResponse, workspacesResponse] = await Promise.all([
          fetch("/api/plans"),
          fetch("/api/execution/workspaces"),
        ]);
        const plansData = await plansResponse.json().catch(() => null);
        if (!plansResponse.ok) {
          throw new Error(plansData?.error || t("加载方案失败"));
        }
        const workspacesData = await workspacesResponse.json().catch(() => null);
        if (!workspacesResponse.ok) {
          throw new Error(workspacesData?.error || t("加载执行工作区失败"));
        }
        if (cancelled) return;

        const planList: UserPlan[] = Array.isArray(plansData.plans)
          ? plansData.plans
          : [];
        const workspaceList: ExecutionWorkspaceSummary[] = Array.isArray(
          workspacesData.items
        )
          ? workspacesData.items
          : [];
        setPlans(planList);
        setWorkspaces(workspaceList);

        const preferredPlanId =
          (initialPlanId && planList.some((plan) => plan.id === initialPlanId)
            ? initialPlanId
            : null) ??
          workspaceList.find((item) =>
            planList.some((plan) => plan.id === item.planId)
          )?.planId ??
          planList[0]?.id ??
          null;
        setSelectedPlanId(preferredPlanId);

        const existing = workspaceList.find(
          (item) => item.planId === preferredPlanId
        );
        if (existing) {
          await loadWorkspace(existing.id);
        } else if (!cancelled) {
          setWorkspace(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t("加载执行工作区失败"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [initialPlanId, loadWorkspace, t]);

  const selectedPlan = useMemo(
    () => plans.find((plan) => plan.id === selectedPlanId) ?? null,
    [plans, selectedPlanId]
  );

  const summaryStats = useMemo(() => {
    const totalTasks = workspaces.reduce((sum, item) => sum + item.taskCount, 0);
    const completedTasks = workspaces.reduce(
      (sum, item) => sum + item.completedCount,
      0
    );
    const materials = workspaces.reduce(
      (sum, item) => sum + item.materialCount,
      0
    );
    return { totalTasks, completedTasks, materials };
  }, [workspaces]);

  const tasks = workspace?.tasks ?? [];
  const completedCount = tasks.filter((task) => task.status === "completed").length;
  const needsWorkCount = tasks.filter((task) => task.status === "needs_work").length;
  const todoCount = tasks.filter((task) => task.status === "todo").length;
  const progress = tasks.length
    ? Math.round((completedCount / tasks.length) * 100)
    : 0;

  async function handleSelectPlan(planId: string) {
    setSelectedPlanId(planId);
    setActiveTab("tasks");
    setCheckinTaskId(null);
    setShowAddTask(false);
    setWorkspace(null);
    const existing = workspaces.find((item) => item.planId === planId);
    if (existing) {
      await loadWorkspace(existing.id);
    }
  }

  async function handleCreateWorkspace() {
    if (!selectedPlanId) return;
    setCreating(true);
    try {
      const response = await fetch("/api/execution/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: selectedPlanId }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || t("创建执行工作区失败"));
      }
      toast.success(
        data?.created ? t("已创建执行工作区") : t("已打开该方案的执行工作区")
      );
      await refreshWorkspaces();
      await loadWorkspace(data.workspace.id as string);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("创建执行工作区失败"));
    } finally {
      setCreating(false);
    }
  }

  async function handleGenerateTasks(replace: boolean) {
    if (!workspace) return;
    if (
      replace &&
      !window.confirm(
        t("重新拆解会清空当前任务与打卡记录，确定继续吗？")
      )
    ) {
      return;
    }
    setGeneratingTasks(true);
    try {
      const response = await fetch(
        `/api/execution/workspaces/${workspace.id}/tasks/generate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ replace }),
        }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || t("拆解任务失败，请稍后重试"));
      }
      const nextTasks = Array.isArray(data.tasks)
        ? (data.tasks as ExecutionTaskView[])
        : [];
      setWorkspace((previous) =>
        previous ? { ...previous, tasks: nextTasks } : previous
      );
      setCheckinTaskId(null);
      await refreshWorkspaces();
      if (data.warning) {
        toast.warning(t("AI 暂不可用，已按方案结构生成基础任务"));
      } else {
        toast.success(
          data.source === "ai"
            ? t("AI 已按方案拆解执行任务")
            : t("已按方案生成执行任务")
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("拆解任务失败，请稍后重试"));
    } finally {
      setGeneratingTasks(false);
    }
  }

  async function handleAddTask() {
    if (!workspace) return;
    if (!manualTitle.trim()) {
      toast.error(t("请输入任务标题"));
      return;
    }
    setAddingTask(true);
    try {
      const response = await fetch(
        `/api/execution/workspaces/${workspace.id}/tasks`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: manualTitle.trim(),
            phase: manualPhase.trim(),
            description: manualDesc.trim(),
          }),
        }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || t("添加任务失败，请稍后重试"));
      }
      const created = data.task as ExecutionTaskView;
      setWorkspace((previous) =>
        previous ? { ...previous, tasks: [...previous.tasks, created] } : previous
      );
      setManualTitle("");
      setManualPhase("");
      setManualDesc("");
      setShowAddTask(false);
      await refreshWorkspaces();
      toast.success(t("已添加执行任务"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("添加任务失败，请稍后重试"));
    } finally {
      setAddingTask(false);
    }
  }

  async function handleDeleteTask(task: ExecutionTaskView) {
    if (!workspace) return;
    if (
      !window.confirm(
        t("确定删除任务「{title}」吗？删除后打卡记录也会一并清除。", {
          title: task.title,
        })
      )
    ) {
      return;
    }
    setDeletingTaskId(task.id);
    try {
      const response = await fetch(`/api/execution/tasks/${task.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || t("删除任务失败，请稍后重试"));
      }
      setWorkspace((previous) =>
        previous
          ? {
              ...previous,
              tasks: previous.tasks.filter((item) => item.id !== task.id),
            }
          : previous
      );
      if (checkinTaskId === task.id) setCheckinTaskId(null);
      await refreshWorkspaces();
      toast.success(t("任务已删除"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("删除任务失败，请稍后重试"));
    } finally {
      setDeletingTaskId(null);
    }
  }

  function openCheckin(task: ExecutionTaskView) {
    setCheckinTaskId(task.id);
    setCheckinNote("");
    setCheckinUrl("");
  }

  function resolveTaskMaterials(task: ExecutionTaskView) {
    const resolved: {
      key: string;
      title: string;
      href: string | null;
      kind: string;
    }[] = [];
    for (const ref of task.materialRefs) {
      if (ref.source === "builtin") {
        const material = getBuiltInMaterial(ref.id);
        if (material) {
          resolved.push({
            key: `builtin:${material.id}`,
            title: material.title,
            href: material.url,
            kind: material.kind,
          });
        }
      } else {
        const material = workspace?.materials.find((item) => item.id === ref.id);
        if (material) {
          resolved.push({
            key: `material:${material.id}`,
            title: material.title,
            href: material.file?.url ?? material.url ?? null,
            kind: material.file?.kind ?? "link",
          });
        }
      }
    }
    return resolved;
  }

  async function handleCheckin(task: ExecutionTaskView) {
    if (!workspace) return;
    if (!checkinNote.trim()) {
      toast.error(t("请填写执行成果说明"));
      return;
    }
    setCheckingInId(task.id);
    try {
      const response = await fetch(
        `/api/execution/tasks/${task.id}/checkin`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            note: checkinNote.trim(),
            evidenceUrl: checkinUrl.trim(),
          }),
        }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || t("打卡提交失败，请稍后重试"));
      }
      const checkin = data.checkin as ExecutionCheckinView;
      const status = data.taskStatus as ExecutionTaskStatus;
      setWorkspace((previous) =>
        previous
          ? {
              ...previous,
              tasks: previous.tasks.map((item) =>
                item.id === task.id
                  ? { ...item, status, latestCheckin: checkin }
                  : item
              ),
            }
          : previous
      );
      setCheckinTaskId(null);
      setCheckinNote("");
      setCheckinUrl("");
      await refreshWorkspaces();
      if (checkin.passed) {
        toast.success(
          t("打卡通过检验，得分 {score}", { score: checkin.score })
        );
      } else {
        toast.warning(
          t("已完成打卡，成果还需继续完善（{score} 分）", {
            score: checkin.score,
          })
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("打卡提交失败，请稍后重试"));
    } finally {
      setCheckingInId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* 顶部介绍与统计 */}
      <div className="relative overflow-hidden rounded-3xl border border-white/60 bg-gradient-to-br from-violet-50 via-card to-cyan-50 p-6 shadow-xl shadow-violet-500/10 dark:border-white/10 dark:from-violet-950/40 dark:via-card dark:to-cyan-950/30 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-violet-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-cyan-400/20 blur-3xl"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="flex min-w-0 max-w-3xl items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-indigo-500 to-cyan-500 text-white shadow-lg shadow-violet-500/30">
              <ListChecks className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/25 bg-violet-500/10 px-2.5 py-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                <Sparkles className="h-3 w-3" />
                {t("从方案到落地")}
              </span>
              <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
                {t("方案执行工作区")}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {t("按已生成的方案拆解执行任务，逐项打卡提交成果，由 AI 检验完成质量；在工作区资料库沉淀学习资料与常用资源。")}
              </p>
            </div>
          </div>

          <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-4">
            {[
              { label: "关联方案", value: plans.length, icon: Target },
              { label: "执行工作区", value: workspaces.length, icon: ClipboardCheck },
              { label: "已完成任务", value: summaryStats.completedTasks, icon: CheckCircle2 },
              { label: "沉淀资料", value: summaryStats.materials, icon: BookOpen },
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

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border bg-card/60 p-12 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          {t("正在加载执行工作区...")}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => window.location.reload()}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            {t("重试")}
          </Button>
        </div>
      ) : plans.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card/60 p-10 text-center">
          <ListChecks className="mx-auto h-9 w-9 text-primary/70" />
          <h2 className="mt-3 text-base font-bold sm:text-lg">
            {t("还没有可执行的方案")}
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {t("先在工具创新或创业创新工作台生成一份项目方案，再回到这里拆解任务、打卡执行。")}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link
              href="/tool"
              className="btn-shine inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-cyan-500/25 sm:text-sm"
            >
              <Wrench className="h-4 w-4" />
              {t("去生成工具方案")}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/business"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/60 bg-card/70 px-4 py-2 text-xs font-semibold shadow-sm backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-primary/40 sm:text-sm dark:border-white/10"
            >
              <Briefcase className="h-4 w-4 text-violet-500" />
              {t("去生成创业方案")}
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* 方案列表 */}
          <aside className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">{t("选择要执行的方案")}</h2>
              <span className="text-[11px] text-muted-foreground">
                {t("共 {count} 个方案", { count: plans.length })}
              </span>
            </div>
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1 lg:max-h-[560px]">
              {plans.map((plan) => {
                const selected = plan.id === selectedPlanId;
                const summary = workspaces.find((item) => item.planId === plan.id);
                const planProgress =
                  summary && summary.taskCount > 0
                    ? Math.round((summary.completedCount / summary.taskCount) * 100)
                    : 0;
                const isTool = plan.mode === "tool";
                return (
                  <button
                    key={plan.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => void handleSelectPlan(plan.id)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition-all ${
                      selected
                        ? "border-primary/45 bg-primary/5 shadow-md shadow-primary/10"
                        : "border-white/60 bg-card/65 hover:-translate-y-0.5 hover:border-primary/30 dark:border-white/10"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          isTool
                            ? "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                            : "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                        }`}
                      >
                        {isTool ? (
                          <Wrench className="h-3 w-3" />
                        ) : (
                          <Briefcase className="h-3 w-3" />
                        )}
                        {isTool ? t("工具创新") : t("创业创新")}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {formatDate(plan.updatedAt, locale)}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs font-semibold leading-snug">
                      {deriveWorkspaceTitle({
                        mode: plan.mode,
                        painPoint: plan.painPoint,
                        demand: plan.demand,
                        idea: plan.idea,
                        content: plan.content,
                      })}
                    </p>
                    {summary ? (
                      <div className="mt-2.5">
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                          <span>
                            {t("任务 {done} / {total}", {
                              done: summary.completedCount,
                              total: summary.taskCount,
                            })}
                          </span>
                          <span>
                            {t("资料 {count}", { count: summary.materialCount })}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400"
                            style={{ width: `${planProgress}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2.5 text-[10px] text-muted-foreground">
                        {t("尚未创建执行工作区")}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
            <Link
              href="/tool"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-primary"
            >
              <Plus className="h-3.5 w-3.5" />
              {t("去生成新方案")}
            </Link>
          </aside>

          {/* 主区域 */}
          <section className="min-w-0">
            {loadingWorkspace ? (
              <div className="flex items-center justify-center rounded-2xl border bg-card/60 p-12 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t("正在加载工作区...")}
              </div>
            ) : workspace ? (
              <div className="space-y-4">
                {/* 工作区概览 */}
                <div className="rounded-2xl border border-white/60 bg-card/80 p-5 shadow-sm backdrop-blur-xl dark:border-white/10">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            workspace.mode === "business"
                              ? "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                              : "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                          }`}
                        >
                          {workspace.mode === "business" ? (
                            <Briefcase className="h-3 w-3" />
                          ) : (
                            <Wrench className="h-3 w-3" />
                          )}
                          {workspace.mode === "business"
                            ? t("创业创新")
                            : t("工具创新")}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {t("执行工作区")}
                        </span>
                      </div>
                      <h2 className="mt-2 text-lg font-black leading-snug sm:text-xl">
                        {workspace.title}
                      </h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <Link
                          href={`/plans/${workspace.planId}`}
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          {t("查看原方案")}
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                        <span>
                          {t("已完成 {done} / {total} 项任务", {
                            done: completedCount,
                            total: tasks.length,
                          })}
                        </span>
                      </div>
                    </div>
                    {tasks.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleGenerateTasks(true)}
                        disabled={generatingTasks}
                      >
                        {generatingTasks ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        {t("重新拆解")}
                      </Button>
                    )}
                  </div>

                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-500 transition-all duration-500"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="font-semibold text-primary">
                      {t("执行进度 {percent}%", { percent: progress })}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                        {t("已通过 {count}", { count: completedCount })}
                      </span>
                      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                        {t("待改进 {count}", { count: needsWorkCount })}
                      </span>
                      <span className="rounded-full bg-muted px-2 py-0.5">
                        {t("待执行 {count}", { count: todoCount })}
                      </span>
                      <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-sky-700 dark:text-sky-300">
                        {t("资料 {count}", { count: workspace.materials.length })}
                      </span>
                    </div>
                  </div>
                </div>

                <Tabs
                  value={activeTab}
                  onValueChange={(value) =>
                    setActiveTab(value as "tasks" | "materials")
                  }
                >
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="tasks">
                      <ListChecks className="mr-1.5 h-4 w-4" />
                      {t("任务打卡")}
                    </TabsTrigger>
                    <TabsTrigger value="materials">
                      <BookOpen className="mr-1.5 h-4 w-4" />
                      {t("工作区资料库")}
                      <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 text-[10px] tabular-nums text-primary">
                        {workspace.materials.length}
                      </span>
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="tasks" className="mt-4 space-y-3">
                    {tasks.length === 0 && (
                      <div className="rounded-2xl border border-dashed bg-card/60 p-8 text-center">
                        <Sparkles className="mx-auto h-8 w-8 text-primary/70" />
                        <h3 className="mt-3 text-base font-bold">
                          {t("还没有执行任务")}
                        </h3>
                        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm">
                          {t("让 AI 根据方案拆解出可打卡的执行任务，或手动添加任务后逐项推进。")}
                        </p>
                        <div className="mt-4 flex flex-wrap justify-center gap-2">
                          <Button
                            type="button"
                            onClick={() => void handleGenerateTasks(false)}
                            disabled={generatingTasks}
                          >
                            {generatingTasks ? (
                              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                            ) : (
                              <Sparkles className="mr-1.5 h-4 w-4" />
                            )}
                            {generatingTasks
                              ? t("AI 正在拆解任务...")
                              : t("AI 拆解任务")}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowAddTask(true)}
                          >
                            <Plus className="mr-1.5 h-4 w-4" />
                            {t("手动添加任务")}
                          </Button>
                        </div>
                      </div>
                    )}

                    {tasks.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-muted-foreground">
                          {t("共 {count} 项任务，提交打卡后由 AI 检验成果", {
                            count: tasks.length,
                          })}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setShowAddTask((value) => !value)}
                        >
                          <Plus className="mr-1.5 h-3.5 w-3.5" />
                          {t("手动添加任务")}
                        </Button>
                      </div>
                    )}

                    {showAddTask && (
                      <div className="rounded-2xl border border-primary/25 bg-card/85 p-4 shadow-sm">
                        <p className="flex items-center gap-1.5 text-sm font-semibold">
                          <Plus className="h-4 w-4 text-primary" />
                          {t("手动添加任务")}
                        </p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_180px]">
                          <Input
                            value={manualTitle}
                            onChange={(event) => setManualTitle(event.target.value)}
                            placeholder={t("任务标题")}
                            aria-label={t("任务标题")}
                            maxLength={120}
                          />
                          <Input
                            value={manualPhase}
                            onChange={(event) => setManualPhase(event.target.value)}
                            placeholder={t("所属阶段（可选）")}
                            aria-label={t("所属阶段")}
                            maxLength={60}
                          />
                        </div>
                        <Textarea
                          value={manualDesc}
                          onChange={(event) => setManualDesc(event.target.value)}
                          placeholder={t("任务描述与验收要点（可选）")}
                          aria-label={t("任务描述")}
                          rows={2}
                          maxLength={2000}
                          className="mt-2 text-xs"
                        />
                        <div className="mt-2 flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={addingTask}
                            onClick={() => {
                              setShowAddTask(false);
                              setManualTitle("");
                              setManualPhase("");
                              setManualDesc("");
                            }}
                          >
                            {t("取消")}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={addingTask}
                            onClick={() => void handleAddTask()}
                          >
                            {addingTask && (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            )}
                            {t("添加任务")}
                          </Button>
                        </div>
                      </div>
                    )}

                    {tasks.length > 0 && (
                      <div className="space-y-3">
                        {tasks.map((task) => {
                          const meta = STATUS_META[task.status];
                          const StatusIcon = meta.icon;
                          const latest = task.latestCheckin;
                          const taskMaterials = resolveTaskMaterials(task);
                          return (
                            <article
                              key={task.id}
                              className={`rounded-2xl border border-l-4 border-white/60 bg-card/80 p-4 shadow-sm dark:border-white/10 ${meta.border}`}
                            >
                              <div className="flex items-start gap-3">
                                <StatusIcon
                                  className={`mt-0.5 h-5 w-5 shrink-0 ${meta.iconColor}`}
                                />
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
                                          {t("得分 {score} / 100", {
                                            score: latest.score,
                                          })}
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
                                          {latest.source === "ai"
                                            ? t("AI 检验")
                                            : t("本地规则校验")}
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

                                  {checkinTaskId === task.id ? (
                                    <div className="mt-3 space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-3">
                                      <Textarea
                                        value={checkinNote}
                                        onChange={(event) =>
                                          setCheckinNote(event.target.value)
                                        }
                                        placeholder={t("描述你完成了什么、产出物与验证结果...")}
                                        aria-label={t("执行成果说明")}
                                        rows={3}
                                        maxLength={4000}
                                        className="text-xs"
                                      />
                                      <Input
                                        value={checkinUrl}
                                        onChange={(event) =>
                                          setCheckinUrl(event.target.value)
                                        }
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
                                          disabled={checkingInId === task.id}
                                          onClick={() => setCheckinTaskId(null)}
                                        >
                                          {t("取消")}
                                        </Button>
                                        <Button
                                          type="button"
                                          size="sm"
                                          disabled={checkingInId === task.id}
                                          onClick={() => void handleCheckin(task)}
                                        >
                                          {checkingInId === task.id ? (
                                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
                                          )}
                                          {checkingInId === task.id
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
                                        variant={
                                          task.status === "completed"
                                            ? "outline"
                                            : "default"
                                        }
                                        disabled={checkingInId !== null}
                                        onClick={() => openCheckin(task)}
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
                                  disabled={deletingTaskId === task.id}
                                  onClick={() => void handleDeleteTask(task)}
                                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                                >
                                  {deletingTaskId === task.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="materials" className="mt-4">
                    <ExecutionMaterialLibrary
                      workspaceId={workspace.id}
                      materials={workspace.materials}
                      onMaterialsChange={(materials) => {
                        setWorkspace((previous) =>
                          previous ? { ...previous, materials } : previous
                        );
                        void refreshWorkspaces();
                      }}
                    />
                  </TabsContent>
                </Tabs>
              </div>
            ) : selectedPlan ? (
              <div className="rounded-2xl border border-white/60 bg-card/80 p-6 shadow-sm backdrop-blur-xl dark:border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      selectedPlan.mode === "business"
                        ? "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                        : "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                    }`}
                  >
                    {selectedPlan.mode === "business" ? (
                      <Briefcase className="h-3 w-3" />
                    ) : (
                      <Wrench className="h-3 w-3" />
                    )}
                    {selectedPlan.mode === "business"
                      ? t("创业创新")
                      : t("工具创新")}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {t("待创建执行工作区")}
                  </span>
                </div>
                <h2 className="mt-3 text-xl font-black leading-snug">
                  {deriveWorkspaceTitle({
                    mode: selectedPlan.mode,
                    painPoint: selectedPlan.painPoint,
                    demand: selectedPlan.demand,
                    idea: selectedPlan.idea,
                    content: selectedPlan.content,
                  })}
                </h2>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {[
                    { label: "核心痛点", value: selectedPlan.painPoint },
                    { label: "目标需求", value: selectedPlan.demand },
                    { label: "创意想法", value: selectedPlan.idea },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-border/70 bg-background/60 p-3"
                    >
                      <p className="text-[11px] font-semibold text-primary">
                        {t(item.label)}
                      </p>
                      <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                        {item.value || t("未填写")}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    onClick={() => void handleCreateWorkspace()}
                    disabled={creating}
                  >
                    {creating ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <ListChecks className="mr-1.5 h-4 w-4" />
                    )}
                    {creating ? t("正在创建...") : t("创建执行工作区")}
                  </Button>
                  <Link
                    href={`/plans/${selectedPlan.id}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    {t("查看完整方案")}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <p className="mt-4 rounded-xl border border-dashed border-border/70 bg-background/50 px-3 py-2.5 text-xs text-muted-foreground">
                  {t("创建后可由 AI 按照这份方案拆解执行任务，逐项打卡并由 AI 检验成果，同时拥有独立的执行资料库。")}
                </p>
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
