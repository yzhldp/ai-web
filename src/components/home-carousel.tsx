"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bot,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Database,
  FileText,
  Heart,
  Image as ImageIcon,
  Layers,
  Library,
  ListChecks,
  MessageSquare,
  Rocket,
  Search,
  Sparkles,
  TrendingUp,
  UserRound,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/language-provider";
import { AssistantAvatar } from "@/components/assistant-avatar";
import { ASSISTANT_OPEN_EVENT } from "@/components/floating-assistant";

const AUTOPLAY_MS = 5500;

type Translate = (text: string, vars?: Record<string, string | number>) => string;

type SlideId = "tool" | "business" | "execution" | "resources" | "profile" | "assistant";

interface Slide {
  id: SlideId;
  href: string;
  eyebrow: string;
  title: string;
  description: string;
  cta: string;
  hint?: string;
  icon: typeof Wrench;
  metrics: string[];
  surface: string;
  orbA: string;
  orbB: string;
  chip: string;
  button: string;
}

const SLIDES: Slide[] = [
  {
    id: "tool",
    href: "/tool",
    eyebrow: "工具创新工作台",
    title: "把零散痛点，合成可执行的技术方案",
    description:
      "五阶段 Agent 自动完成需求解析、RAG 检索、工具推理、方案生成与质检架构图。",
    cta: "进入工具创新",
    icon: Wrench,
    metrics: ["模块划分", "技术选型", "开发排期"],
    surface:
      "from-sky-100 via-white to-cyan-50 dark:from-slate-950 dark:via-blue-950/70 dark:to-cyan-950/50",
    orbA: "bg-cyan-400/35 dark:bg-cyan-500/25",
    orbB: "bg-blue-500/25 dark:bg-blue-600/25",
    chip: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-300",
    button:
      "from-blue-600 via-sky-500 to-cyan-500 shadow-cyan-500/35",
  },
  {
    id: "business",
    href: "/business",
    eyebrow: "创业创新工作台",
    title: "从一句灵感，推演出完整商业蓝图",
    description:
      "梳理项目定位、目标人群、商业模式与落地计划，让创意拥有可验证的路径。",
    cta: "进入创业创新",
    icon: Briefcase,
    metrics: ["项目定位", "目标人群", "商业模式"],
    surface:
      "from-indigo-100 via-white to-violet-50 dark:from-slate-950 dark:via-indigo-950/70 dark:to-violet-950/50",
    orbA: "bg-violet-400/35 dark:bg-violet-500/25",
    orbB: "bg-indigo-500/25 dark:bg-indigo-600/25",
    chip: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-300",
    button:
      "from-indigo-600 via-violet-500 to-fuchsia-500 shadow-violet-500/35",
  },
  {
    id: "execution",
    href: "/execution",
    eyebrow: "全新 · 从方案到落地",
    title: "方案执行工作区：让方案真正被执行、被检验",
    description:
      "按已生成的方案拆解任务、逐项打卡，由 AI 检验每项执行成果；工作区资料库同步沉淀学习资料与常用资源，形成从创意到落地的完整闭环。",
    cta: "进入方案执行工作区",
    icon: ListChecks,
    metrics: ["AI 拆解任务", "AI 成果检验", "工作区资料库"],
    surface:
      "from-violet-100 via-white to-cyan-50 dark:from-slate-950 dark:via-violet-950/70 dark:to-cyan-950/50",
    orbA: "bg-violet-400/35 dark:bg-violet-500/25",
    orbB: "bg-cyan-400/25 dark:bg-cyan-500/25",
    chip: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-300",
    button:
      "from-violet-600 via-indigo-500 to-cyan-500 shadow-violet-500/35",
  },
  {
    id: "resources",
    href: "/resources",
    eyebrow: "可视化资源库",
    title: "你的资料，就是 AI 的专属知识库",
    description:
      "上传 PDF、Word、文本或图片自动抽取切块，生成方案时与内置知识库混合检索并标注来源。",
    cta: "打开资源库",
    icon: Library,
    metrics: ["多格式解析", "混合检索", "来源可追溯"],
    surface:
      "from-emerald-50 via-white to-teal-50 dark:from-slate-950 dark:via-emerald-950/60 dark:to-teal-950/50",
    orbA: "bg-emerald-400/35 dark:bg-emerald-500/25",
    orbB: "bg-teal-500/25 dark:bg-teal-600/25",
    chip: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300",
    button:
      "from-emerald-600 via-teal-500 to-cyan-500 shadow-emerald-500/35",
  },
  {
    id: "profile",
    href: "/profile",
    eyebrow: "个人创意中枢",
    title: "管理方案、公开分享、持续迭代",
    description:
      "历史方案自动归档，一键切换公开或私有，在社区评论中碰撞灵感、收获反馈。",
    cta: "进入个人主页",
    icon: UserRound,
    metrics: ["自动保存", "公开 / 私有", "社区互动"],
    surface:
      "from-amber-50 via-white to-orange-50 dark:from-slate-950 dark:via-amber-950/50 dark:to-rose-950/40",
    orbA: "bg-amber-400/35 dark:bg-amber-500/25",
    orbB: "bg-orange-500/25 dark:bg-rose-500/20",
    chip: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300",
    button:
      "from-amber-500 via-orange-500 to-rose-500 shadow-orange-500/35",
  },
  {
    id: "assistant",
    href: "/home#assistant",
    eyebrow: "悬浮助手 · 点子",
    title: "有点子，随时开口问",
    description:
      "我是悬浮在页面上的创意搭档点子：可拖动到任意位置，随时解答项目使用问题，也能一句话带你跳转页面。",
    cta: "和点子聊聊",
    hint: "点击唤起点子",
    icon: Bot,
    metrics: ["随时可问", "可拖动", "离线可用"],
    surface:
      "from-cyan-50 via-white to-blue-50 dark:from-slate-950 dark:via-cyan-950/60 dark:to-blue-950/50",
    orbA: "bg-cyan-400/35 dark:bg-cyan-500/25",
    orbB: "bg-blue-500/25 dark:bg-blue-600/25",
    chip: "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:border-cyan-400/30 dark:bg-cyan-400/10 dark:text-cyan-300",
    button:
      "from-cyan-600 via-sky-500 to-blue-600 shadow-cyan-500/35",
  },
];

/** 工具创新：代码窗口 + 流水线进度 */
function ToolVisual({ t }: { t: Translate }) {
  const rows = [
    { label: "需求解析", value: "100%" },
    { label: "技术选型", value: "92%" },
    { label: "开发排期", value: "78%" },
  ];

  return (
    <div className="relative h-full w-full">
      <div
        aria-hidden="true"
        className="absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full border border-sky-400/25 bg-sky-400/10 blur-[1px]"
      />
      <div
        aria-hidden="true"
        className="absolute right-0 top-0 h-24 w-24 animate-spin rounded-full border border-dashed border-cyan-400/40"
        style={{ animationDuration: "26s" }}
      />

      <motion.div
        className="glass-panel absolute left-0 top-2 w-[94%] max-w-[380px] rounded-2xl border border-white/70 p-4 shadow-2xl shadow-sky-500/20 dark:border-white/10 sm:w-[86%]"
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="ml-2 font-mono text-[10px] text-muted-foreground">
              prototype.plan
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
            <Sparkles className="h-2.5 w-2.5" />
            {t("5 阶段 Agent · 完成")}
          </span>
        </div>

        <div className="space-y-1.5 font-mono text-[10px] leading-relaxed text-slate-600 dark:text-slate-300">
          <p>
            <span className="text-violet-500 dark:text-violet-300">const</span>{" "}
            plan ={" "}
            <span className="text-sky-600 dark:text-sky-300">await</span>{" "}
            synthesize(ideas);
          </p>
          <p className="pl-4">
            <span className="text-emerald-600 dark:text-emerald-300">
              - insight:
            </span>{" "}
            pain point → product logic
          </p>
          <p className="pl-4">- modules: auth, workspace, analytics</p>
          <p className="pl-4">- timeline: 4 sprints, 89% ready</p>
        </div>

        <div className="mt-3 space-y-2">
          {rows.map((row, index) => (
            <div key={row.label}>
              <div className="mb-1 flex justify-between text-[10px] text-muted-foreground">
                <span>{t(row.label)}</span>
                <span>{row.value}</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400"
                  initial={{ width: 0 }}
                  animate={{ width: row.value }}
                  transition={{
                    duration: 1.1,
                    delay: 0.2 + index * 0.15,
                    ease: "easeOut",
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </motion.div>

      <motion.div
        className="glass-panel absolute bottom-0 right-0 flex items-center gap-2 rounded-xl border border-white/70 px-3 py-2 text-[10px] font-medium shadow-lg shadow-cyan-500/15 dark:border-white/10"
        animate={{ y: [0, 5, 0] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
        {t("架构图已生成")}
      </motion.div>

      <motion.div
        className="glass-panel absolute right-0 top-9 hidden items-center gap-1.5 rounded-full border border-white/70 px-2.5 py-1 text-[10px] font-medium shadow-md dark:border-white/10 sm:flex"
        animate={{ y: [0, -5, 0] }}
        transition={{
          duration: 6,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.6,
        }}
      >
        <Bot className="h-3 w-3 text-sky-500" />
        {t("模块划分")}
      </motion.div>
    </div>
  );
}

/** 创业创新：增长曲线 + 商业画布 */
function BusinessVisual({ t }: { t: Translate }) {
  return (
    <div className="relative h-full w-full">
      <div
        aria-hidden="true"
        className="absolute right-4 top-1/2 h-52 w-52 -translate-y-1/2 rounded-full bg-violet-500/15 blur-2xl"
      />

      <motion.div
        className="glass-panel absolute left-0 top-2 w-[94%] max-w-[380px] rounded-2xl border border-white/70 p-4 shadow-2xl shadow-violet-500/20 dark:border-white/10 sm:w-[86%]"
        animate={{ y: [0, -6, 0] }}
        transition={{
          duration: 5.8,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.3,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-md shadow-violet-500/30">
              <Rocket className="h-3.5 w-3.5" />
            </span>
            <span className="text-xs font-semibold">{t("商业画布")}</span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
            <TrendingUp className="h-2.5 w-2.5" />
            {t("增长趋势")}
          </span>
        </div>

        <svg
          viewBox="0 0 240 86"
          className="mt-2 h-[96px] w-full overflow-visible"
        >
          <defs>
            <linearGradient id="biz-line" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
            <linearGradient id="biz-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0,72 C28,64 38,58 62,60 C92,62 104,38 132,42 C160,46 176,20 206,24 C222,26 232,14 240,10 L240,86 L0,86 Z"
            fill="url(#biz-area)"
          />
          <motion.path
            d="M0,72 C28,64 38,58 62,60 C92,62 104,38 132,42 C160,46 176,20 206,24 C222,26 232,14 240,10"
            fill="none"
            stroke="url(#biz-line)"
            strokeWidth="3"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.6, ease: "easeInOut" }}
          />
          <circle cx="62" cy="60" r="3.5" fill="#fff" stroke="#818cf8" strokeWidth="2" />
          <circle cx="132" cy="42" r="3.5" fill="#fff" stroke="#a78bfa" strokeWidth="2" />
          <circle cx="206" cy="24" r="3.5" fill="#fff" stroke="#c084fc" strokeWidth="2" />
        </svg>

        <div className="mt-1 grid grid-cols-3 gap-1.5">
          {["项目定位", "目标人群", "商业模式"].map((item) => (
            <div
              key={item}
              className="flex items-center gap-1 rounded-lg border border-white/60 bg-white/50 px-2 py-1.5 text-[10px] font-medium text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
            >
              <CheckCircle2 className="h-3 w-3 shrink-0 text-violet-500" />
              <span className="truncate">{t(item)}</span>
            </div>
          ))}
        </div>
      </motion.div>

      <motion.div
        className="glass-panel absolute bottom-0 right-0 flex items-center gap-2 rounded-xl border border-white/70 px-3 py-2 text-[10px] font-medium shadow-lg shadow-violet-500/15 dark:border-white/10"
        animate={{ y: [0, 5, 0] }}
        transition={{
          duration: 5,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.4,
        }}
      >
        <Clock className="h-3.5 w-3.5 text-violet-500" />
        {t("落地计划")}
      </motion.div>

      <motion.div
        className="glass-panel absolute right-0 top-10 hidden items-center gap-1.5 rounded-full border border-white/70 px-2.5 py-1 text-[10px] font-medium shadow-md dark:border-white/10 sm:flex"
        animate={{ y: [0, -5, 0] }}
        transition={{
          duration: 6.2,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.2,
        }}
      >
        <TrendingUp className="h-3 w-3 text-violet-500" />
        {t("市场机会")}
      </motion.div>
    </div>
  );
}

/** 方案执行工作区：任务清单 + 打卡检验 + 资料沉淀 */
function ExecutionVisual({ t }: { t: Translate }) {
  const tasks = [
    {
      title: "完成关键模块原型与技术验证",
      status: "done" as const,
    },
    {
      title: "开发最小可用版本并完成自测",
      status: "doing" as const,
    },
    {
      title: "整理交付说明与上线检查清单",
      status: "todo" as const,
    },
  ];

  return (
    <div className="relative h-full w-full">
      <div
        aria-hidden="true"
        className="absolute right-0 top-2 h-44 w-44 rounded-full bg-violet-400/20 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="absolute -left-2 bottom-6 h-32 w-32 rounded-full border border-dashed border-cyan-400/35"
        style={{ animationDuration: "28s" }}
      />

      <motion.div
        className="glass-panel absolute left-0 top-0 w-[94%] max-w-[360px] rounded-2xl border border-white/70 p-4 shadow-2xl shadow-violet-500/15 dark:border-white/10 sm:w-[88%] sm:p-5"
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-cyan-500 text-white shadow-md shadow-violet-500/25">
              <ListChecks className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold">{t("我的执行任务")}</p>
              <p className="text-[10px] text-muted-foreground">
                {t("方案：校内二手教材交易平台")}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
            {t("进行中")}
          </span>
        </div>

        <div className="mt-3 space-y-1.5">
          {tasks.map((task) => (
            <div
              key={task.title}
              className="flex items-center gap-2 rounded-xl border border-white/60 bg-white/55 px-2.5 py-2 dark:border-white/10 dark:bg-white/5"
            >
              {task.status === "done" ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : (
                <Circle
                  className={`h-3.5 w-3.5 shrink-0 ${
                    task.status === "doing"
                      ? "text-primary"
                      : "text-slate-300 dark:text-slate-600"
                  }`}
                />
              )}
              <span className="min-w-0 flex-1 truncate text-[10px] font-medium sm:text-[11px]">
                {t(task.title)}
              </span>
              {task.status === "done" ? (
                <span className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {t("AI 已检验")}
                </span>
              ) : task.status === "doing" ? (
                <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold text-primary">
                  {t("待打卡")}
                </span>
              ) : null}
            </div>
          ))}
        </div>

        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-violet-500 via-indigo-500 to-cyan-400"
            initial={{ width: 0 }}
            animate={{ width: "42%" }}
            transition={{ duration: 1.2, ease: "easeOut" }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>{t("已完成 1 / 3 项任务")}</span>
          <span className="inline-flex items-center gap-1 font-semibold text-primary">
            <CheckCircle2 className="h-3 w-3" />
            {t("AI 成果检验")}
          </span>
        </div>
      </motion.div>

      <motion.div
        className="glass-panel absolute bottom-0 right-0 flex items-center gap-1.5 rounded-full border border-white/70 px-2.5 py-1 text-[10px] font-medium shadow-lg shadow-emerald-500/15 dark:border-white/10"
        animate={{ y: [0, 4, 0] }}
        transition={{
          duration: 4.8,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.5,
        }}
      >
        <BookOpen className="h-3 w-3 text-emerald-500" />
        {t("资料库已沉淀 6 份资料")}
      </motion.div>
    </div>
  );
}

/** 资源库：检索条 + 知识节点 + 文档卡片 */
function ResourcesVisual({ t }: { t: Translate }) {
  return (
    <div className="relative h-full w-full">
      <div
        aria-hidden="true"
        className="absolute left-1/2 top-1/2 h-52 w-52 -translate-x-1/2 -translate-y-1/2 rounded-full border border-emerald-400/25 bg-emerald-400/10"
      />

      <motion.div
        className="glass-panel absolute left-0 top-0 flex w-[94%] max-w-[380px] items-center gap-2 rounded-full border border-white/70 px-3 py-2 shadow-lg shadow-emerald-500/15 dark:border-white/10"
        animate={{ y: [0, -5, 0] }}
        transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
      >
        <Search className="h-3.5 w-3.5 text-emerald-500" />
        <span className="flex-1 truncate text-[11px] text-muted-foreground">
          {t("输入关键词体验混合检索...")}
        </span>
        <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">
          {t("混合检索")}
        </span>
      </motion.div>

      <div className="absolute inset-x-1 bottom-8 top-14">
        <svg
          aria-hidden="true"
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 300 160"
          preserveAspectRatio="none"
        >
          <line x1="150" y1="80" x2="62" y2="38" stroke="currentColor" className="text-emerald-500/30" strokeDasharray="4 6" />
          <line x1="150" y1="80" x2="238" y2="40" stroke="currentColor" className="text-emerald-500/30" strokeDasharray="4 6" />
          <line x1="150" y1="80" x2="74" y2="130" stroke="currentColor" className="text-emerald-500/30" strokeDasharray="4 6" />
          <line x1="150" y1="80" x2="232" y2="126" stroke="currentColor" className="text-emerald-500/30" strokeDasharray="4 6" />
        </svg>

        <motion.div
          className="glass-panel absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-2xl border border-emerald-500/30 text-emerald-600 shadow-xl shadow-emerald-500/20 dark:text-emerald-300"
          animate={{ scale: [1, 1.06, 1] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
        >
          <Database className="h-5 w-5" />
          <span className="mt-0.5 text-[9px] font-semibold">{t("智能切块")}</span>
        </motion.div>

        {[
          {
            label: "PDF 解析",
            className: "left-0 top-0",
            icon: FileText,
            color: "text-rose-500",
            delay: 0,
          },
          {
            label: "Word 解析",
            className: "right-0 top-0",
            icon: FileText,
            color: "text-sky-500",
            delay: 0.6,
          },
          {
            label: "图片理解",
            className: "bottom-0 left-2",
            icon: ImageIcon,
            color: "text-emerald-500",
            delay: 1.1,
          },
          {
            label: "文本切块",
            className: "bottom-0 right-0",
            icon: Layers,
            color: "text-amber-500",
            delay: 1.6,
          },
        ].map((node) => (
          <motion.div
            key={node.label}
            className={cn(
              "glass-panel absolute flex items-center gap-1.5 rounded-xl border border-white/70 px-2.5 py-2 text-[10px] font-medium shadow-md dark:border-white/10",
              node.className
            )}
            animate={{ y: [0, -4, 0] }}
            transition={{
              duration: 4.8,
              repeat: Infinity,
              ease: "easeInOut",
              delay: node.delay,
            }}
          >
            <node.icon className={cn("h-3.5 w-3.5", node.color)} />
            {t(node.label)}
          </motion.div>
        ))}
      </div>

      <motion.div
        className="glass-panel absolute bottom-0 right-0 flex items-center gap-1.5 rounded-full border border-white/70 px-3 py-1.5 text-[10px] font-medium shadow-lg shadow-emerald-500/15 dark:border-white/10"
        animate={{ y: [0, 4, 0] }}
        transition={{
          duration: 5.4,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.5,
        }}
      >
        <Sparkles className="h-3 w-3 text-emerald-500" />
        {t("已索引 {count} 个切块", { count: 128 })}
      </motion.div>
    </div>
  );
}

/** 个人主页：创意档案 + 方案列表 + 互动气泡 */
function ProfileVisual({ t }: { t: Translate }) {
  return (
    <div className="relative h-full w-full">
      <div
        aria-hidden="true"
        className="absolute right-4 top-4 h-48 w-48 rounded-full bg-amber-400/15 blur-2xl"
      />

      <motion.div
        className="glass-panel absolute left-0 top-1 w-[90%] max-w-[360px] rounded-2xl border border-white/70 p-4 shadow-2xl shadow-amber-500/15 dark:border-white/10 sm:w-[84%]"
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 5.6, repeat: Infinity, ease: "easeInOut" }}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white shadow-md shadow-orange-500/30 ring-2 ring-white/70 dark:ring-white/10">
            <UserRound className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold">{t("创意档案")}</p>
            <p className="text-[10px] text-muted-foreground">
              {t("方案已同步")}
            </p>
          </div>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">
            {t("已公开")}
          </span>
        </div>

        <div className="mt-3 space-y-2">
          {[
            {
              icon: Wrench,
              title: "工具创新方案",
              tag: "工具创新",
              color: "from-blue-600 to-cyan-500",
            },
            {
              icon: Briefcase,
              title: "创业创新方案",
              tag: "创业创新",
              color: "from-indigo-600 to-violet-500",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="flex items-center gap-2 rounded-xl border border-white/60 bg-white/50 px-2.5 py-2 dark:border-white/10 dark:bg-white/5"
            >
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-white",
                  item.color
                )}
              >
                <item.icon className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-semibold">
                  {t(item.title)}
                </p>
                <p className="text-[9px] text-muted-foreground">
                  {t(item.tag)}
                </p>
              </div>
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            </div>
          ))}
        </div>

        <div className="mt-3 h-1 overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500"
            initial={{ width: "0%" }}
            animate={{ width: "86%" }}
            transition={{ duration: 1.4, ease: "easeOut", delay: 0.3 }}
          />
        </div>
      </motion.div>

      <motion.div
        className="glass-panel absolute bottom-0 right-0 flex items-center gap-2 rounded-xl border border-white/70 px-3 py-2 text-[10px] font-medium shadow-lg shadow-orange-500/15 dark:border-white/10"
        animate={{ y: [0, 5, 0] }}
        transition={{
          duration: 4.8,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.5,
        }}
      >
        <MessageSquare className="h-3.5 w-3.5 text-orange-500" />
        {t("评论交流")}
      </motion.div>

      <motion.div
        className="glass-panel absolute right-0 top-8 hidden items-center gap-1.5 rounded-full border border-white/70 px-2.5 py-1 text-[10px] font-medium shadow-md dark:border-white/10 sm:flex"
        animate={{ y: [0, -5, 0] }}
        transition={{
          duration: 6.4,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.1,
        }}
      >
        <Heart className="h-3 w-3 text-rose-500" />
        {t("社区互动")}
      </motion.div>
    </div>
  );
}

/** 悬浮助手点子：卡通形象 + 对话引导 */
function AssistantVisual({ t }: { t: Translate }) {
  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <div
        aria-hidden="true"
        className="absolute h-52 w-52 rounded-full bg-cyan-400/20 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="absolute h-40 w-40 animate-pulse rounded-full border border-cyan-400/30"
      />
      <div
        aria-hidden="true"
        className="absolute h-56 w-56 animate-spin rounded-full border border-dashed border-sky-400/35"
        style={{ animationDuration: "30s" }}
      />

      <motion.div
        className="relative z-10 flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 via-blue-600 to-cyan-500 shadow-2xl shadow-cyan-500/35 ring-4 ring-white/70 dark:ring-white/10"
        animate={{ y: [0, -6, 0] }}
        transition={{
          duration: 4.5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      >
        <AssistantAvatar className="h-20 w-20 drop-shadow-sm" />
      </motion.div>

      <motion.div
        className="glass-panel absolute left-0 top-0 max-w-[190px] rounded-2xl rounded-bl-sm border border-white/70 px-3 py-2 text-[10px] leading-relaxed shadow-lg shadow-cyan-500/15 dark:border-white/10"
        animate={{ y: [0, -4, 0] }}
        transition={{
          duration: 5,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.4,
        }}
      >
        <p className="font-semibold">{t("你好，我是点子！")}</p>
        <p className="text-muted-foreground">
          {t("项目问答 / 页面跳转 / 离线可用")}
        </p>
      </motion.div>

      <motion.div
        className="glass-panel absolute bottom-1 right-0 flex items-center gap-2 rounded-xl border border-white/70 px-3 py-2 text-[10px] font-medium shadow-lg shadow-blue-500/15 dark:border-white/10"
        animate={{ y: [0, 5, 0] }}
        transition={{
          duration: 4.8,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.8,
        }}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-cyan-500">
          <MessageSquare className="h-3 w-3 text-white" />
        </span>
        {t("点我聊聊")}
      </motion.div>

      <motion.div
        className="glass-panel absolute right-0 top-2 hidden items-center gap-1.5 rounded-full border border-white/70 px-2.5 py-1 text-[10px] font-medium shadow-md dark:border-white/10 sm:flex"
        animate={{ y: [0, -5, 0] }}
        transition={{
          duration: 5.6,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.2,
        }}
      >
        <Sparkles className="h-3 w-3 text-cyan-500" />
        {t("拖动即可换位置")}
      </motion.div>
    </div>
  );
}

function SlideVisual({ id, t }: { id: SlideId; t: Translate }) {
  switch (id) {
    case "tool":
      return <ToolVisual t={t} />;
    case "business":
      return <BusinessVisual t={t} />;
    case "execution":
      return <ExecutionVisual t={t} />;
    case "resources":
      return <ResourcesVisual t={t} />;
    case "profile":
      return <ProfileVisual t={t} />;
    case "assistant":
      return <AssistantVisual t={t} />;
  }
}

/**
 * 首页功能导航轮播图
 * - 六张卡片：工具创新 / 创业创新 / 方案执行 / 资源库 / 个人主页分别跳转对应页面，悬浮助手卡片点击直接唤起点子；
 * - 自动轮播、悬停 / 聚焦暂停、左右切换、圆点指示、触摸滑动与键盘方向键；
 * - 遵循 prefers-reduced-motion，减少动态效果。
 */
export function HomeCarousel({ className }: { className?: string }) {
  const { t } = useLanguage();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const goTo = useCallback((next: number) => {
    setIndex((next + SLIDES.length) % SLIDES.length);
  }, []);

  const next = useCallback(() => {
    setIndex((previous) => (previous + 1) % SLIDES.length);
  }, []);

  const prev = useCallback(() => {
    setIndex((previous) => (previous - 1 + SLIDES.length) % SLIDES.length);
  }, []);

  useEffect(() => {
    if (paused) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setTimeout(next, AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, next]);

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={t("功能亮点轮播")}
      className={cn(
        "relative overflow-hidden rounded-[1.9rem] border border-white/70 bg-card/60 p-1.5 shadow-[0_36px_100px_-48px_hsl(var(--primary)/0.55)] backdrop-blur-xl dark:border-white/10",
        className
      )}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          prev();
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          next();
        }
      }}
      onTouchStart={(event) => {
        touchStartX.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        if (touchStartX.current === null) return;
        const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
        const delta = endX - touchStartX.current;
        if (Math.abs(delta) > 48) {
          if (delta > 0) prev();
          else next();
        }
        touchStartX.current = null;
      }}
    >
      <div className="relative grid overflow-hidden rounded-[1.55rem]">
        {SLIDES.map((slide, slideIndex) => {
          const active = slideIndex === index;
          return (
            <motion.div
              key={slide.id}
              initial={false}
              animate={{
                opacity: active ? 1 : 0,
                scale: active ? 1 : 0.98,
                x: active ? 0 : slideIndex < index ? -24 : 24,
              }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              aria-hidden={!active}
              className={cn(
                "col-start-1 row-start-1",
                active ? "z-10" : "pointer-events-none z-0"
              )}
            >
              <Link
                href={slide.href}
                tabIndex={active ? 0 : -1}
                onClick={
                  slide.id === "assistant"
                    ? (event) => {
                        event.preventDefault();
                        window.dispatchEvent(new Event(ASSISTANT_OPEN_EVENT));
                      }
                    : undefined
                }
                className={cn(
                  "group/slide relative flex h-full flex-col overflow-hidden bg-gradient-to-br p-6 pb-20 sm:p-8 sm:pb-20 lg:flex-row lg:items-center lg:gap-10 lg:p-10 lg:pb-20",
                  slide.surface
                )}
              >
                <div
                  aria-hidden="true"
                  className="tech-grid tech-grid-fade pointer-events-none absolute inset-0 opacity-70"
                />
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full blur-3xl",
                    slide.orbA
                  )}
                />
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full blur-3xl",
                    slide.orbB
                  )}
                />

                <div className="relative z-10 flex flex-1 flex-col justify-center lg:max-w-[52%]">
                  <span
                    className={cn(
                      "inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold backdrop-blur sm:text-xs",
                      slide.chip
                    )}
                  >
                    <slide.icon className="h-3.5 w-3.5" />
                    {t(slide.eyebrow)}
                  </span>

                  <h2 className="mt-4 text-balance text-[1.6rem] font-black leading-[1.2] tracking-tight text-slate-900 dark:text-white sm:mt-5 sm:text-3xl lg:text-[2.25rem]">
                    {t(slide.title)}
                  </h2>

                  <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-slate-600 dark:text-slate-300 sm:mt-4 sm:text-sm lg:text-base">
                    {t(slide.description)}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5 sm:gap-2">
                    {slide.metrics.map((metric) => (
                      <span
                        key={metric}
                        className="glass-panel rounded-full border border-white/70 px-2.5 py-1 text-[10px] font-medium text-slate-600 dark:border-white/10 dark:text-slate-300 sm:px-3 sm:text-[11px]"
                      >
                        {t(metric)}
                      </span>
                    ))}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-3 sm:mt-6">
                    <span
                      className={cn(
                        "btn-shine inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r px-4 py-2 text-xs font-semibold text-white shadow-lg transition-all duration-300 group-hover/slide:translate-x-1 sm:px-5 sm:py-2.5 sm:text-sm",
                        slide.button
                      )}
                    >
                      {t(slide.cta)}
                      <ArrowUpRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">
                      {t(slide.hint ?? "点击进入")}
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </div>

                <div
                  aria-hidden="true"
                  className="relative z-10 mt-5 h-[235px] w-full shrink-0 sm:mt-6 sm:h-[240px] lg:mt-0 lg:h-[310px] lg:flex-1"
                >
                  <SlideVisual id={slide.id} t={t} />
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>

      {/* 底部控制栏 */}
      <div className="pointer-events-none absolute inset-x-5 bottom-4 z-20 flex items-center justify-between sm:inset-x-7 lg:inset-x-9">
        <div className="pointer-events-auto flex items-center gap-2">
          {SLIDES.map((item, dotIndex) => (
            <button
              key={item.id}
              type="button"
              aria-label={t("切换到第 {index} 张", { index: dotIndex + 1 })}
              aria-current={dotIndex === index ? "true" : undefined}
              onClick={() => goTo(dotIndex)}
              className={cn(
                "h-2 rounded-full transition-all duration-300",
                dotIndex === index
                  ? "w-7 bg-gradient-to-r from-blue-500 via-cyan-400 to-violet-500 shadow-[0_0_12px_hsl(var(--primary)/0.6)]"
                  : "w-2 bg-slate-400/40 hover:bg-slate-500/60 dark:bg-white/20 dark:hover:bg-white/40"
              )}
            />
          ))}
          <span className="ml-1.5 text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
            {String(index + 1).padStart(2, "0")} /{" "}
            {String(SLIDES.length).padStart(2, "0")}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <span className="hidden text-[11px] text-slate-500 dark:text-slate-400 sm:inline">
            {t("精选功能")}
          </span>
          <button
            type="button"
            aria-label={t("上一张")}
            onClick={prev}
            className="glass-panel flex h-8 w-8 items-center justify-center rounded-full border border-white/70 text-slate-600 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:text-primary dark:border-white/10 dark:text-slate-300 sm:h-9 sm:w-9"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={t("下一张")}
            onClick={next}
            className="glass-panel flex h-8 w-8 items-center justify-center rounded-full border border-white/70 text-slate-600 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:text-primary dark:border-white/10 dark:text-slate-300 sm:h-9 sm:w-9"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 自动轮播进度条 */}
      <div className="absolute inset-x-0 bottom-0 z-20 h-0.5 bg-slate-900/5 dark:bg-white/10">
        <span
          key={index}
          className="animate-carousel-progress block h-full origin-left bg-gradient-to-r from-blue-500 via-cyan-400 to-violet-500"
          style={{ animationPlayState: paused ? "paused" : "running" }}
        />
      </div>
    </div>
  );
}
