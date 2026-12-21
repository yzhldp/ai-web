"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Wrench,
  Briefcase,
  Wand2,
  Send,
  ListChecks,
  Sparkles,
  ImagePlus,
  X,
  Square,
  ShieldCheck,
  BookOpen,
  Database,
  Cpu,
  KeyRound,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { CommentSection } from "@/components/comment-section";
import { readSSE } from "@/lib/sse";
import { compressImageFile } from "@/lib/image";
import {
  AgentTimeline,
  createInitialStages,
  type StageView,
} from "@/components/agent-timeline";
import { AgentRevisionPanel } from "@/components/agent-revision-panel";
import { AnalysisPanel, SourceList, ToolTraceList } from "@/components/source-list";
import { QualityReportView } from "@/components/quality-report";
import { PlanDiagram } from "@/components/plan-diagram";
import { ApiKeyPanel } from "@/components/api-key-panel";
import { MultimodalInsightCard } from "@/components/multimodal-insight";
import { VoiceInputButton } from "@/components/voice-input-button";
import {
  formatMultimodalInsight,
  parseStoredMultimodalInsight,
  type MultimodalInsight,
} from "@/lib/multimodal/insight";

const Markdown = dynamic(
  () => import("@/components/markdown").then((mod) => mod.Markdown),
  {
    ssr: false,
    loading: () => (
      <div className="h-28 animate-pulse rounded-lg bg-muted/40" />
    ),
  }
);

const KnowledgePanel = dynamic(
  () =>
    import("@/components/knowledge-panel").then((mod) => mod.KnowledgePanel),
  {
    loading: () => (
      <div className="h-40 animate-pulse rounded-xl bg-muted/50" />
    ),
  }
);
import { TrustPanel } from "@/components/trust-panel";
import { useLanguage } from "@/components/language-provider";
import { takePlanDraft } from "@/lib/plan-draft";
import type {
  AgentDecision,
  AgentEvent,
  AgentPublicResult,
  AgentRevision,
  AgentUsage,
  InitialPlanData,
  PlanAnalysis,
  QualityReport,
  SourceRef,
  ToolTrace,
} from "@/lib/agent/types";

export type PlanMode = "tool" | "business";

/** 模型供应商状态（来自 /api/agent/models） */
interface ProviderOption {
  id: string;
  label: string;
  model: string;
  configured: boolean;
  enabled: boolean;
  active: boolean;
  primary: boolean;
  /** 是否使用用户自己保存的 Key */
  userConfigured?: boolean;
  hint?: string;
}

interface ProviderAttemptView {
  id: string;
  label: string;
  model: string;
  ok: boolean;
  latencyMs: number;
  error?: string;
}

/** 模式配置 */
const MODE_CONFIG = {
  tool: {
    name: "工具创新",
    subtitle: "软件开发规划",
    icon: Wrench,
    gradient: "from-blue-600 to-cyan-500",
    desc: "将零散想法整合为可落地的软件开发方案",
    sample: {
      painPoint: "社团活动报名靠群里接龙，统计混乱、容易漏人，也看不到名额剩余。",
      demand: "希望有一个在线报名与名额管理工具，支持导出名单和自动提醒。",
      idea: "能不能让 AI 根据活动主题自动生成报名文案和海报？",
    },
  },
  business: {
    name: "创业创新",
    subtitle: "创业项目规划",
    icon: Briefcase,
    gradient: "from-sky-500 to-blue-600",
    desc: "将创意点梳理为可落地的创业项目方案",
    sample: {
      painPoint: "校园二手教材买卖信息分散在多个群，价格不透明、交易信任度低。",
      demand: "想做一个校内实名认证的二手教材交易平台，支持按课程检索。",
      idea: "用 AI 自动估价并生成商品描述，降低发布门槛。",
    },
  },
} as const;

type TabKey = "plan" | "diagram" | "quality" | "sources" | "knowledge";

function parseStoredJSON<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** 历史方案载入时将时间线标记为已完成，避免误导为待生成 */
function createLoadedStages(): StageView[] {
  return createInitialStages().map((item) => ({
    ...item,
    status: "done" as const,
  }));
}

/**
 * 方案工作台
 * 左侧输入 + 右侧 Agent 可观测输出（方案 / 架构图 / 质检 / 依据 / 知识库）
 * 传入 initialPlan 时可载入个人主页的历史方案继续迭代。
 */
export function PlanWorkspace({
  mode,
  initialPlan = null,
}: {
  mode: PlanMode;
  initialPlan?: InitialPlanData | null;
}) {
  const { t } = useLanguage();
  const config = MODE_CONFIG[mode];
  const Icon = config.icon;

  // 输入
  const [painPoint, setPainPoint] = useState(
    () => initialPlan?.painPoint ?? ""
  );
  const [demand, setDemand] = useState(() => initialPlan?.demand ?? "");
  const [idea, setIdea] = useState(() => initialPlan?.idea ?? "");
  const [image, setImage] = useState<string | null>(null);
  const [deep, setDeep] = useState(true);

  // 模型选择：auto 表示按服务器优先级自动路由
  const [providerChoice, setProviderChoice] = useState("auto");
  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [fallbackEnabled, setFallbackEnabled] = useState(true);

  // 输出（存在历史方案时直接回填方案与 AI 元数据）
  const [content, setContent] = useState(() => initialPlan?.content ?? "");
  const [stages, setStages] = useState<StageView[]>(() =>
    initialPlan ? createLoadedStages() : createInitialStages()
  );
  const [analysis, setAnalysis] = useState<PlanAnalysis | null>(() =>
    parseStoredJSON<PlanAnalysis | null>(initialPlan?.analysis ?? null, null)
  );
  const [sources, setSources] = useState<SourceRef[]>(() =>
    parseStoredJSON<SourceRef[]>(initialPlan?.sources ?? null, [])
  );
  const [tools, setTools] = useState<ToolTrace[]>([]);
  const [quality, setQuality] = useState<QualityReport | null>(() =>
    parseStoredJSON<QualityReport | null>(initialPlan?.quality ?? null, null)
  );
  const [diagram, setDiagram] = useState(() => initialPlan?.diagram ?? "");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [usage, setUsage] = useState<AgentUsage | null>(null);
  const [latencyMs, setLatencyMs] = useState(0);
  const [providerInfo, setProviderInfo] = useState<{
    id: string;
    label: string;
    model: string;
    fallbacks: number;
  } | null>(null);
  const [attempts, setAttempts] = useState<ProviderAttemptView[]>([]);
  const [decision, setDecision] = useState<AgentDecision | null>(null);
  const [revision, setRevision] = useState<AgentRevision | null>(null);
  const [imageInsight, setImageInsight] = useState<string | null>(
    () => initialPlan?.imageInsight ?? null
  );
  const [imageAnalysis, setImageAnalysis] = useState<MultimodalInsight | null>(
    () => parseStoredMultimodalInsight(initialPlan?.imageInsight ?? null)
  );

  const [tab, setTab] = useState<TabKey>("plan");
  const [generating, setGenerating] = useState(false);
  const [planId, setPlanId] = useState<string | null>(
    () => initialPlan?.id ?? null
  );
  const [extraInput, setExtraInput] = useState("");

  // 流式渲染节流与中断控制
  const fullContentRef = useRef(initialPlan?.content ?? "");
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const toolStartedAtRef = useRef<Record<string, number>>({});
  const planIdRef = useRef<string | null>(initialPlan?.id ?? null);
  const runKindRef = useRef<"generate" | "iterate">("generate");
  // 记录最近一次落库的输入素材，用于判断迭代时是否修改了痛点/需求/想法
  const savedInputRef = useRef({
    painPoint: initialPlan?.painPoint ?? "",
    demand: initialPlan?.demand ?? "",
    idea: initialPlan?.idea ?? "",
  });
  const hasInitialPlan = Boolean(initialPlan);

  useEffect(() => {
    planIdRef.current = planId;
  }, [planId]);

  // 读取首页灵感模板草稿并自动填入输入区（载入历史方案时不覆盖）
  useEffect(() => {
    if (hasInitialPlan) return;
    const draft = takePlanDraft(mode);
    if (!draft) return;
    setPainPoint(draft.painPoint);
    setDemand(draft.demand);
    setIdea(draft.idea);
    toast.success(t("已载入灵感模板：{title}", { title: draft.title }));
  }, [mode, t, hasInitialPlan]);

  // 加载可用模型列表，并恢复上次选择
  useEffect(() => {
    let cancelled = false;
    const saved =
      typeof window !== "undefined"
        ? window.localStorage.getItem("agent-provider")
        : null;
    if (saved) setProviderChoice(saved);

    fetch("/api/agent/models")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const list: ProviderOption[] = Array.isArray(data.providers)
          ? data.providers
          : [];
        setProviders(list);
        setFallbackEnabled(Boolean(data.fallbackEnabled));
        // 上次选择的模型已被移除或停用时回到自动模式
        if (
          saved &&
          saved !== "auto" &&
          !list.some((item) => item.id === saved && item.enabled)
        ) {
          setProviderChoice("auto");
        }
      })
      .catch(() => {
        // 模型状态加载失败不影响生成，按服务端自动路由
      });

    return () => {
      cancelled = true;
    };
  }, []);

  /** 用户保存/删除自己的 Key 后刷新模型列表，立即显示「我的 Key」 */
  const refreshProviders = useCallback(async () => {
    try {
      const response = await fetch("/api/agent/models");
      const data = await response.json();
      setProviders(Array.isArray(data.providers) ? data.providers : []);
      setFallbackEnabled(Boolean(data.fallbackEnabled));
    } catch {
      // 刷新失败不影响当前选择
    }
  }, []);

  // 悬浮面板或内嵌面板保存 Key 后，同步刷新模型选择器
  useEffect(() => {
    const handler = () => {
      void refreshProviders();
    };
    window.addEventListener("api-key-updated", handler);
    return () => window.removeEventListener("api-key-updated", handler);
  }, [refreshProviders]);

  /** 保存用户选择的模型，便于下次进入页面继续使用 */
  function handleProviderChange(value: string) {
    setProviderChoice(value);
    try {
      window.localStorage.setItem("agent-provider", value);
    } catch {
      // 隐私模式下 localStorage 可能不可用
    }
  }

  const flushContent = useCallback(() => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    setContent(fullContentRef.current);
  }, []);

  /** Token 节流：合并 60ms 内的增量，避免逐字符重渲染整页 */
  const appendToken = useCallback((delta: string) => {
    fullContentRef.current += delta;
    if (!flushTimerRef.current) {
      flushTimerRef.current = setTimeout(() => {
        setContent(fullContentRef.current);
        flushTimerRef.current = null;
      }, 60);
    }
  }, []);

  const updateStage = useCallback(
    (stage: StageView["stage"], patch: Partial<StageView>) => {
      setStages((prev) =>
        prev.map((item) => (item.stage === stage ? { ...item, ...patch } : item))
      );
    },
    []
  );

  /** 保存方案及 AI 元数据 */
  const savePlan = useCallback(
    async (data: AgentPublicResult) => {
      try {
        const res = await fetch("/api/plans", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            painPoint,
            demand,
            idea,
            content: data.content,
            analysis: data.analysis ? JSON.stringify(data.analysis) : undefined,
            sources: JSON.stringify(data.sources),
            quality: data.quality ? JSON.stringify(data.quality) : undefined,
            diagram: data.diagram,
            imageInsight: data.imageAnalysis
              ? JSON.stringify(data.imageAnalysis)
              : data.imageInsight ?? undefined,
            hasImage: Boolean(image),
          }),
        });
        const payload = (await res.json().catch(() => null)) as {
          plan?: { id?: string };
          error?: string;
        } | null;
        if (!res.ok || !payload?.plan?.id) {
          throw new Error(payload?.error || t("方案保存失败"));
        }
        planIdRef.current = payload.plan.id;
        setPlanId(payload.plan.id);
        savedInputRef.current = { painPoint, demand, idea };
        toast.success(t("方案已生成并保存"));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("方案保存失败"));
      }
    },
    [mode, painPoint, demand, idea, image, t]
  );

  /** 迭代完成后更新方案内容与全部 AI 元数据 */
  const updatePlan = useCallback(async (data: AgentPublicResult) => {
    const id = planIdRef.current;
    if (!id) {
      toast.error(t("方案未保存，无法更新迭代结果"));
      return;
    }
    try {
      const res = await fetch(`/api/plans/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          painPoint,
          demand,
          idea,
          content: data.content,
          analysis: data.analysis ? JSON.stringify(data.analysis) : null,
          sources: JSON.stringify(data.sources),
          quality: data.quality ? JSON.stringify(data.quality) : null,
          diagram: data.diagram,
          imageInsight: data.imageAnalysis
            ? JSON.stringify(data.imageAnalysis)
            : data.imageInsight ?? undefined,
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) throw new Error(payload?.error || t("方案更新失败"));
      savedInputRef.current = { painPoint, demand, idea };
      toast.success(t("方案迭代完成，质检与架构图已同步更新"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("方案更新失败"));
    }
  }, [t, painPoint, demand, idea]);

  /** 处理一条 SSE 事件 */
  const handleEvent = useCallback(
    (event: AgentEvent) => {
      switch (event.type) {
        case "decision":
          setDecision(event.decision);
          break;
        case "revision":
          setRevision(event.revision);
          if (event.revision.applied) {
            fullContentRef.current = event.revision.revisedContent;
            setContent(event.revision.revisedContent);
          } else {
            fullContentRef.current = event.revision.originalContent;
            setContent(event.revision.originalContent);
          }
          break;
        case "stage": {
          const status =
            event.status === "start"
              ? "running"
              : event.status === "end"
                ? "done"
                : event.status === "skip"
                  ? "skip"
                  : "error";
          updateStage(event.stage, {
            status,
            detail: event.detail,
            durationMs: event.durationMs,
          });
          break;
        }
        case "analysis":
          setAnalysis(event.analysis);
          break;
        case "image":
          setImageAnalysis(event.insight);
          setImageInsight(formatMultimodalInsight(event.insight));
          break;
        case "sources":
          setSources(event.sources);
          break;
        case "tool":
          if (event.status === "call") {
            toolStartedAtRef.current[event.name] = Date.now();
          } else {
            const started = toolStartedAtRef.current[event.name];
            setTools((prev) => [
              ...prev,
              {
                name: event.name,
                args: (event.args as Record<string, unknown>) ?? {},
                summary: event.summary ?? "",
                durationMs: started ? Date.now() - started : 0,
              },
            ]);
          }
          break;
        case "token":
          appendToken(event.delta);
          break;
        case "provider":
          setProviderInfo({
            id: event.provider,
            label: event.label,
            model: event.model,
            fallbacks: event.fallbacks,
          });
          break;
        case "quality":
          setQuality(event.quality);
          break;
        case "diagram":
          setDiagram(event.mermaid);
          break;
        case "warning":
          setWarnings((prev) => (prev.includes(event.message) ? prev : [...prev, event.message]));
          toast.warning(event.message);
          break;
        case "done": {
          if (flushTimerRef.current) {
            clearTimeout(flushTimerRef.current);
            flushTimerRef.current = null;
          }
          fullContentRef.current = event.data.content;
          setContent(event.data.content);
          setAnalysis(event.data.analysis);
          setSources(event.data.sources);
          setTools(event.data.tools);
          setQuality(event.data.quality);
          setDiagram(event.data.diagram);
          setUsage(event.data.usage);
          setLatencyMs(event.data.latencyMs);
          setWarnings(event.data.warnings);
          setAttempts(event.data.attempts ?? []);
          if (event.data.decision) setDecision(event.data.decision);
          if (event.data.revision) setRevision(event.data.revision);
          if (event.data.imageAnalysis || event.data.imageInsight) {
            setImageAnalysis(event.data.imageAnalysis ?? null);
            setImageInsight(event.data.imageInsight ?? null);
          }
          setProviderInfo((prev) => ({
            id: event.data.provider || prev?.id || "",
            label:
              prev?.id === event.data.provider ? prev.label : event.data.provider,
            model: event.data.model || prev?.model || "",
            fallbacks: event.data.fallbacks,
          }));
          setStages((prev) =>
            prev.map((item) =>
              item.status === "running" || item.status === "pending"
                ? { ...item, status: "done" }
                : item
            )
          );
          if (runKindRef.current === "iterate") {
            void updatePlan(event.data);
          } else {
            void savePlan(event.data);
          }
          break;
        }
        case "error":
          throw new Error(event.message);
      }
    },
    [appendToken, savePlan, updatePlan, updateStage]
  );

  /** 统一的 Agent 流式执行（生成 / 迭代共用） */
  async function runAgentStream(params: {
    action: "generate" | "iterate";
    instruction?: string;
    context?: string;
  }): Promise<boolean> {
    const isIterate = params.action === "iterate";
    const controller = new AbortController();
    abortRef.current = controller;
    runKindRef.current = params.action;

    setGenerating(true);
    setContent("");
    setStages(createInitialStages());
    setAnalysis(null);
    setSources([]);
    setTools([]);
    setQuality(null);
    setDiagram("");
    setWarnings([]);
    setUsage(null);
    setLatencyMs(0);
    setProviderInfo(null);
    setAttempts([]);
    setDecision(null);
    setRevision(null);
    setTab("plan");
    fullContentRef.current = "";
    toolStartedAtRef.current = {};
    if (!isIterate) {
      planIdRef.current = null;
      setPlanId(null);
      setImageInsight(null);
      setImageAnalysis(null);
    }

    let completed = false;

    try {
      const res = await fetch("/api/agent/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          mode,
          action: params.action,
          painPoint,
          demand,
          idea,
          instruction: params.instruction ?? "",
          context: params.context ?? "",
          deep,
          image: isIterate ? null : image,
          preferredProvider: providerChoice,
        }),
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || t("AI 生成失败，请稍后重试"));
      }

      await readSSE(res, (payload) => {
        const event = payload as AgentEvent;
        if (event.type === "done") completed = true;
        handleEvent(event);
      });
      flushContent();
    } catch (err) {
      setStages((prev) =>
        prev.map((item) =>
          item.status === "running"
            ? {
                ...item,
                status: controller.signal.aborted ? "skip" : "error",
                detail: controller.signal.aborted
                  ? t("已停止生成")
                  : t("执行失败"),
              }
            : item
        )
      );
      if (controller.signal.aborted) {
        toast.info(t("已停止生成"));
        flushContent();
      } else {
        toast.error(err instanceof Error ? err.message : t("生成失败"));
      }
    } finally {
      setGenerating(false);
      abortRef.current = null;
    }

    return completed;
  }

  /** 生成新方案 */
  async function handleGenerate() {
    if (!painPoint.trim() && !demand.trim() && !idea.trim()) {
      toast.error(t("请至少填写一项内容"));
      return;
    }
    await runAgentStream({ action: "generate" });
  }

  /** 基于当前方案迭代，重新执行完整 Agent 工作流 */
  async function handleIterate() {
    const instruction = extraInput.trim();
    const hasChangedInputs =
      painPoint !== savedInputRef.current.painPoint ||
      demand !== savedInputRef.current.demand ||
      idea !== savedInputRef.current.idea;

    if (!instruction && !hasChangedInputs) {
      toast.error(t("请补充需求或修改痛点/需求/想法"));
      return;
    }
    if (!planIdRef.current) {
      toast.error(t("请先生成方案"));
      return;
    }
    const previous = content || fullContentRef.current;
    if (!previous.trim()) {
      toast.error(t("当前方案内容为空，无法迭代"));
      return;
    }

    const completed = await runAgentStream({
      action: "iterate",
      instruction,
      context: previous,
    });
    if (completed) {
      setExtraInput("");
    }
  }

  /** 参考图上传：压缩后转为 Data URL */
  async function handleImageFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(t("请上传图片文件"));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error(t("图片不能超过 8MB"));
      return;
    }

    try {
      const dataUrl = await compressImageFile(file, { maxSide: 1280, quality: 0.82 });
      setImage(dataUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("图片处理失败"));
    }
  }

  function fillSample() {
    setPainPoint(t(config.sample.painPoint));
    setDemand(t(config.sample.demand));
    setIdea(t(config.sample.idea));
  }

  const hasResult = Boolean(content || analysis || sources.length || quality);
  const parsedImageInsight =
    imageAnalysis ?? parseStoredMultimodalInsight(imageInsight);

  return (
    <div>
      {initialPlan ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs backdrop-blur sm:text-sm">
          <span className="flex items-center gap-2 font-medium text-primary">
            <Sparkles className="h-4 w-4 shrink-0" />
            {t(
              "已载入历史方案，可修改左侧痛点、需求、想法，或填写补充需求后点击发送进行迭代"
            )}
          </span>
          <Link
            href="/profile"
            className="text-xs font-semibold text-primary hover:underline"
          >
            {t("返回个人主页")}
          </Link>
        </div>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* 左侧：输入区 */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
          className="rounded-2xl border bg-card/70 p-4 backdrop-blur sm:p-6"
        >
          <div className="mb-5 flex items-center gap-3">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${config.gradient} text-white`}
            >
              <Icon className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold">{t(config.name)}</h2>
              <p className="text-sm text-muted-foreground">{t(config.subtitle)}</p>
            </div>
            <button
              type="button"
              onClick={fillSample}
              className="shrink-0 text-xs text-primary hover:underline"
            >
              {t("填入示例")}
            </button>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`${mode}-pain`}>{t("痛点描述")}</Label>
                <VoiceInputButton
                  label={t("痛点描述")}
                  onTranscript={(text) =>
                    setPainPoint((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
                  }
                />
              </div>
              <Textarea
                id={`${mode}-pain`}
                rows={3}
                placeholder={t("你遇到了什么困扰或问题？")}
                value={painPoint}
                onChange={(e) => setPainPoint(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`${mode}-demand`}>{t("需求描述")}</Label>
                <VoiceInputButton
                  label={t("需求描述")}
                  onTranscript={(text) =>
                    setDemand((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
                  }
                />
              </div>
              <Textarea
                id={`${mode}-demand`}
                rows={3}
                placeholder={t("你希望实现什么功能或目标？")}
                value={demand}
                onChange={(e) => setDemand(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`${mode}-idea`}>{t("奇思妙想")}</Label>
                <VoiceInputButton
                  label={t("奇思妙想")}
                  onTranscript={(text) =>
                    setIdea((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
                  }
                />
              </div>
              <Textarea
                id={`${mode}-idea`}
                rows={3}
                placeholder={t("你有哪些天马行空的想法？")}
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
              />
            </div>

            {/* 多模态参考图 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>{t("参考图（可选）")}</Label>
                <span className="text-[11px] text-muted-foreground">
                  {t("界面截图 / 手绘草图 / 白板照片")}
                </span>
              </div>
              {image ? (
                <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image}
                    alt={t("参考图预览")}
                    className="h-20 w-20 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">
                      {t("已添加参考图，生成时由视觉模型识别其中的界面或草图信息。")}
                    </p>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="mt-1 h-7 gap-1 px-2 text-xs text-destructive"
                      onClick={() => setImage(null)}
                    >
                      <X className="h-3 w-3" />
                      {t("移除")}
                    </Button>
                  </div>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary">
                  <ImagePlus className="h-4 w-4" />
                  {t("上传参考图，让 AI 理解草图")}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleImageFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>

            {/* 深度模式开关 */}
            <button
              type="button"
              onClick={() => setDeep((value) => !value)}
              className="flex w-full items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3 text-left"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <Sparkles className="h-4 w-4 text-primary" />
                  {t("深度 Agent 模式")}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                  {t("需求解析 → RAG 检索 → 工具调用 → 方案生成 → 质检；关闭后为单次快速生成")}
                </p>
              </div>
              <span
                className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                  deep ? "bg-primary" : "bg-muted-foreground/30"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                    deep ? "left-[18px]" : "left-0.5"
                  }`}
                />
              </span>
            </button>

            <Button
              onClick={generating ? () => abortRef.current?.abort() : handleGenerate}
              className={`w-full gap-2 ${
                generating
                  ? "bg-muted-foreground text-white"
                  : `bg-gradient-to-r ${config.gradient} text-white`
              }`}
            >
              {generating ? (
                <>
                  <Square className="h-4 w-4" />
                  {t("停止生成")}
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  {t("创新合成")}
                </>
              )}
            </Button>

            {/* 工作台内嵌 BYOK：与左下角悬浮面板同一套能力 */}
            <details className="group rounded-lg border bg-muted/20">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-3">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <KeyRound className="h-4 w-4 text-primary" />
                  {t("使用自己的 AI Key")}
                </span>
                <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  {t("可选 · 展开配置")}
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                </span>
              </summary>
              <div className="border-t">
                <ApiKeyPanel
                  variant="inline"
                  onSaved={() => {
                    void refreshProviders();
                  }}
                />
              </div>
            </details>

            {/* AI 大模型选择：生成前可随时切换 */}
            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`model-select-${mode}`}
                  className="flex items-center gap-1.5 text-sm font-medium"
                >
                  <Cpu className="h-4 w-4 text-primary" />
                  {t("AI 大模型")}
                </label>
                <span className="text-[10px] text-muted-foreground">
                  {generating ? t("生成中不可切换") : t("可随时切换")}
                </span>
              </div>
              <select
                id={`model-select-${mode}`}
                value={providerChoice}
                onChange={(e) => handleProviderChange(e.target.value)}
                disabled={generating}
                aria-label={t("选择 AI 大模型")}
                className="mt-2 w-full rounded-md border bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="auto">
                  {t("自动选择（推荐")}
                  {fallbackEnabled ? t("，失败自动切换") : ""}
                  {t("）")}
                </option>
                {providers.map((provider) => (
                  <option
                    key={provider.id}
                    value={provider.id}
                    disabled={!provider.enabled}
                  >
                    {provider.label} · {provider.model}
                    {!provider.enabled
                      ? t("（未配置）")
                      : provider.userConfigured
                        ? t("（我的 Key）")
                        : provider.primary
                          ? t("（默认）")
                          : ""}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                {providers.filter((provider) => provider.enabled).length === 0
                  ? t("尚未配置可用模型，请设置 DEEPSEEK_API_KEY 等环境变量后再生成。")
                  : providerChoice === "auto"
                    ? t("按服务器优先级自动选择，调用失败时自动切换下一家。")
                    : `${t("优先使用")} ${
                        providers.find((item) => item.id === providerChoice)
                          ?.label ?? providerChoice
                      }${t("，")}${
                        fallbackEnabled
                          ? t("失败时自动切换其他模型")
                          : t("已关闭自动切换")
                      }${t("。")}`}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[10px] text-muted-foreground">
              {["Agent 工作流", "RAG 引用", "Function Calling", "多模态", "内容安全"].map(
                (item) => (
                  <span key={item} className="rounded-full bg-muted px-2 py-0.5">
                    {t(item)}
                  </span>
                )
              )}
            </div>
          </div>
        </motion.div>

        {/* 右侧：输出区 */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="flex flex-col rounded-2xl border bg-card/70 p-4 backdrop-blur sm:p-6"
        >
          <div className="mb-4 flex items-center gap-3">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${config.gradient} text-white`}
            >
              <ListChecks className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold">{t("Agent 工作台")}</h2>
              <p className="text-sm text-muted-foreground">{t(config.desc)}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              {hasResult && (
                <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                  {t("已完成")}
                </span>
              )}
              {providerInfo && (
                <span
                  className={`max-w-[180px] truncate rounded-full px-2 py-1 text-[10px] ${
                    providerInfo.fallbacks > 0
                      ? "bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                      : "bg-sky-50 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300"
                  }`}
                  title={`${providerInfo.label} · ${providerInfo.model}`}
                >
                  {providerInfo.label} · {providerInfo.model}
                  {providerInfo.fallbacks > 0
                    ? `${t(" · 切换")}${providerInfo.fallbacks}${t("次")}`
                    : ""}
                </span>
              )}
            </div>
          </div>

          <AgentTimeline stages={stages} decision={decision} />

          {revision && (
            <div className="mt-2">
              <AgentRevisionPanel revision={revision} />
            </div>
          )}

          {attempts.length > 0 && (
            <details
              open={attempts.some((item) => !item.ok)}
              className="mt-3 rounded-lg border bg-background p-2.5 text-[11px]"
            >
              <summary className="cursor-pointer select-none font-medium text-muted-foreground">
                {t("模型调用链路 · 成功")}{" "}
                {attempts.filter((item) => item.ok).length} {t("次")} / {t("失败")}{" "}
                {attempts.filter((item) => !item.ok).length} {t("次")}
              </summary>
              <ol className="mt-2 space-y-1.5">
                {attempts.map((attempt, index) => (
                  <li key={`${attempt.id}-${index}`} className="flex items-start gap-2">
                    <span
                      className={`mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                        attempt.ok ? "bg-emerald-500" : "bg-rose-500"
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">
                        {index + 1}. {attempt.label} · {attempt.model}
                      </span>
                      <span className="ml-1 text-muted-foreground">{attempt.latencyMs}ms</span>
                      {attempt.error ? (
                        <span className="mt-0.5 block break-all text-rose-600">
                          {attempt.error}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
            </details>
          )}

          {content ? (
            <div className="mt-3">
              <TrustPanel
                content={content}
                sources={sources}
                quality={quality}
                variant="compact"
                onViewSources={() => setTab("sources")}
              />
            </div>
          ) : null}

          {parsedImageInsight ? (
            <MultimodalInsightCard
              insight={parsedImageInsight}
              className="mt-3"
            />
          ) : null}

          <Tabs
            value={tab}
            onValueChange={(value) => setTab(value as TabKey)}
            className="mt-4 flex flex-1 flex-col"
          >
            <TabsList className="grid h-auto w-full grid-cols-3 gap-1 sm:grid-cols-5">
              <TabsTrigger value="plan" className="gap-1 text-xs">
                <ListChecks className="h-3.5 w-3.5" />
                {t("方案")}
              </TabsTrigger>
              <TabsTrigger value="diagram" className="gap-1 text-xs">
                <Sparkles className="h-3.5 w-3.5" />
                {t("架构图")}
              </TabsTrigger>
              <TabsTrigger value="quality" className="gap-1 text-xs">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t("质检")}
              </TabsTrigger>
              <TabsTrigger value="sources" className="gap-1 text-xs">
                <BookOpen className="h-3.5 w-3.5" />
                {t("依据")}
              </TabsTrigger>
              <TabsTrigger value="knowledge" className="gap-1 text-xs">
                <Database className="h-3.5 w-3.5" />
                {t("知识库")}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="plan" className="mt-3 flex-1">
              <div className="h-[420px] overflow-y-auto rounded-lg border bg-background p-4 sm:h-[520px]">
                {content ? (
                  <Markdown
                    content={content}
                    sources={sources}
                    onCitationClick={(index) => {
                      setTab("sources");
                      window.setTimeout(() => {
                        document
                          .getElementById(`source-${index}`)
                          ?.scrollIntoView({ behavior: "smooth", block: "center" });
                      }, 120);
                    }}
                  />
                ) : (
                  <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center text-muted-foreground">
                    <Icon className="mb-3 h-10 w-10 opacity-30" />
                    <p className="text-sm">
                      {generating
                        ? t("Agent 正在工作，请稍候...")
                        : t("方案将在这里流式展示")}
                    </p>
                  </div>
                )}
                {generating && content && (
                  <span className="ml-1 inline-block h-4 w-2 animate-pulse bg-primary" />
                )}
              </div>

              {/* 迭代输入 */}
              <div className="mt-3 flex gap-2">
                <Textarea
                  rows={2}
                  className="flex-1"
                  placeholder={t("补充需求，迭代优化当前方案...")}
                  value={extraInput}
                  onChange={(e) => setExtraInput(e.target.value)}
                />
                <Button
                  onClick={handleIterate}
                  disabled={generating || !planId}
                  className="h-auto"
                >
                  <Send className="h-4 w-4" />
                  {t("发送")}
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="diagram" className="mt-3">
              <PlanDiagram chart={diagram} />
            </TabsContent>

            <TabsContent value="quality" className="mt-3">
              <QualityReportView
                quality={quality}
                usage={usage}
                latencyMs={latencyMs}
                warnings={warnings}
              />
            </TabsContent>

            <TabsContent value="sources" className="mt-3">
              <div className="h-[420px] space-y-5 overflow-y-auto pr-1 sm:h-[520px]">
                <section>
                  <h3 className="mb-2 text-sm font-semibold">{t("需求解析")}</h3>
                  <AnalysisPanel analysis={analysis} />
                </section>
                <section>
                  <h3 className="mb-2 text-sm font-semibold">{t("工具调用轨迹")}</h3>
                  <ToolTraceList tools={tools} />
                </section>
                <section>
                  <h3 className="mb-2 text-sm font-semibold">{t("知识库检索依据")}</h3>
                  <SourceList sources={sources} content={content} />
                </section>
              </div>
            </TabsContent>

            <TabsContent value="knowledge" className="mt-3">
              <div className="h-[420px] overflow-y-auto pr-1 sm:h-[520px]">
                <KnowledgePanel />
              </div>
            </TabsContent>
          </Tabs>
        </motion.div>
      </div>

      {/* 评论区 */}
      <CommentSection planId={planId} mode={mode} />
    </div>
  );
}
