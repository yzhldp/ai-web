"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  Wrench,
  Briefcase,
  RefreshCw,
  MessageSquare,
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  PenLine,
  Rocket,
} from "lucide-react";
import { HomeCarousel } from "@/components/home-carousel";
import { SpotlightCard } from "@/components/spotlight-card";
import { TechBackdrop } from "@/components/tech-backdrop";
import { useLanguage } from "@/components/language-provider";

/** 功能亮点卡片数据 */
const FEATURES = [
  {
    icon: Wrench,
    title: "工具创新",
    desc: "输入零散痛点，AI 生成软件开发规划：模块划分、技术选型、开发排期一应俱全。",
    color: "from-blue-500 to-cyan-500",
    shadow: "shadow-blue-500/35",
    href: "/tool",
  },
  {
    icon: Briefcase,
    title: "创业创新",
    desc: "从创意到商业模式，AI 帮你梳理项目定位、目标人群与落地计划。",
    color: "from-indigo-500 to-violet-500",
    shadow: "shadow-violet-500/35",
    href: "/business",
  },
  {
    icon: RefreshCw,
    title: "方案迭代",
    desc: "对已有方案追加需求，AI 持续优化补全，让创意不断进化。",
    color: "from-cyan-500 to-sky-500",
    shadow: "shadow-cyan-500/35",
    href: "/tool",
  },
  {
    icon: MessageSquare,
    title: "评论交流",
    desc: "与伙伴分享方案、交流想法，在碰撞中激发更多灵感。",
    color: "from-amber-500 to-orange-500",
    shadow: "shadow-orange-500/35",
    href: "/tool",
  },
];

const STATS = [
  { value: "5", label: "阶段 Agent 流水线" },
  { value: "30", label: "内置领域文档" },
  { value: "48", label: "标注检索查询" },
  { value: "10+", label: "支持模型供应商" },
];

const CAPABILITIES = [
  "五阶段 Agent",
  "RAG 混合检索",
  "引用回查",
  "Function Calling",
  "多模态输入",
  "多模型容灾",
  "内容安全",
  "自动质检",
  "架构图生成",
  "流式生成",
];

const STEPS = [
  {
    step: "01",
    icon: PenLine,
    title: "输入碎片",
    desc: "填写痛点、需求、奇思妙想",
  },
  {
    step: "02",
    icon: Sparkles,
    title: "AI 合成",
    desc: "智能整合补全，生成结构化规划",
  },
  {
    step: "03",
    icon: Rocket,
    title: "迭代落地",
    desc: "追加需求优化，保存管理方案",
  },
];

/**
 * 首页介绍区
 * 科技感极光网格背景 + 大标题 + 功能轮播图 + 能力卡片 + 三步流程
 */
export function HomeHero() {
  const { t } = useLanguage();

  return (
    <div className="relative overflow-hidden">
      <TechBackdrop />

      <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-10 md:pt-14">
        {/* 主标题区 */}
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-4xl text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-card/60 px-4 py-1.5 text-xs font-semibold text-primary shadow-sm backdrop-blur-xl sm:text-sm">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/60 opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
            </span>
            <Sparkles className="h-3.5 w-3.5" />
            {t("AI 驱动的创意引擎")}
          </div>

          <h1 className="mt-6 text-4xl font-black leading-[1.14] tracking-tight sm:text-5xl md:text-6xl lg:text-7xl">
            <span className="text-gradient-tech">
              {t("零散灵感，一键成雏形")}
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {t(
              "你只需要输入痛点、需求与奇思妙想，AI 整合收拢、补全逻辑，生成完整的项目雏形规划，让创意快速落地。"
            )}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <Link
              href="/tool"
              className="btn-shine group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_45px_-15px_rgba(6,182,212,0.75)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_22px_55px_-12px_rgba(6,182,212,0.9)] sm:text-base"
            >
              <Wrench className="h-5 w-5" />
              {t("开始工具创新")}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              href="/business"
              className="group inline-flex items-center gap-2 rounded-xl border border-white/60 bg-card/70 px-6 py-3 text-sm font-semibold text-foreground shadow-sm backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/10 sm:text-base dark:border-white/10"
            >
              <Briefcase className="h-5 w-5 text-violet-500" />
              {t("开始创业创新")}
              <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>

          <div className="mx-auto mt-10 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {STATS.map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.25 + index * 0.08 }}
                className="glass-panel rounded-2xl border border-white/60 px-3 py-3 shadow-sm dark:border-white/10"
              >
                <div className="text-gradient-tech text-xl font-black sm:text-2xl">
                  {stat.value}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-muted-foreground sm:text-xs">
                  {t(stat.label)}
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* 功能轮播图 */}
        <motion.div
          id="highlights"
          initial={{ opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="mt-12 scroll-mt-32 md:mt-16"
        >
          <HomeCarousel />
        </motion.div>

        {/* 能力关键词跑马灯 */}
        <div className="relative mt-10 overflow-hidden rounded-2xl border border-white/50 bg-card/50 py-3 shadow-sm backdrop-blur-xl dark:border-white/10">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-background to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-background to-transparent" />
          <div className="flex w-max animate-marquee gap-2.5 hover:[animation-play-state:paused]">
            {[...CAPABILITIES, ...CAPABILITIES].map((item, index) => (
              <span
                key={`${item}-${index}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background/60 px-3.5 py-1.5 text-xs font-medium text-muted-foreground"
                aria-hidden={index >= CAPABILITIES.length}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-blue-500 to-cyan-400" />
                {t(item)}
              </span>
            ))}
          </div>
        </div>

        {/* 核心能力卡片 */}
        <section id="capabilities" className="mt-20 scroll-mt-32 md:mt-24">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.35 }}
            className="mx-auto max-w-2xl text-center"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
              {t("核心能力")}
            </span>
            <h2 className="mt-4 text-balance text-2xl font-black tracking-tight sm:text-3xl md:text-4xl">
              {t("不止于生成，而是一套完整的创意工作流")}
            </h2>
          </motion.div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature, index) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 28 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.4 + index * 0.08 }}
              >
                <SpotlightCard className="h-full rounded-2xl border border-white/60 bg-card/65 backdrop-blur-xl transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/35 hover:shadow-2xl hover:shadow-primary/10 dark:border-white/10">
                  <Link href={feature.href} className="flex h-full flex-col p-6">
                    <div
                      className={`relative mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${feature.color} text-white shadow-lg ${feature.shadow}`}
                    >
                      <div
                        aria-hidden="true"
                        className={`absolute inset-0 -z-10 rounded-2xl bg-gradient-to-br ${feature.color} opacity-50 blur-lg transition-opacity duration-300 group-hover/spotlight:opacity-90`}
                      />
                      <feature.icon className="h-6 w-6" />
                    </div>
                    <h3 className="mb-2 text-lg font-bold">
                      {t(feature.title)}
                    </h3>
                    <p className="flex-1 text-sm leading-relaxed text-muted-foreground">
                      {t(feature.desc)}
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary opacity-80 transition-all duration-300 group-hover/spotlight:gap-2 group-hover/spotlight:opacity-100">
                      {t("探索功能")}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                </SpotlightCard>
              </motion.div>
            ))}
          </div>
        </section>

        {/* 三步流程说明 */}
        <section id="workflow" className="mt-20 scroll-mt-32 md:mt-24">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.55 }}
            className="mx-auto max-w-2xl text-center"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
              {t("工作流程")}
            </span>
            <h2 className="mt-4 text-balance text-2xl font-black tracking-tight sm:text-3xl md:text-4xl">
              {t("三步生成你的项目雏形")}
            </h2>
          </motion.div>

          <div className="relative mt-10 grid gap-5 md:grid-cols-3">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[16%] right-[16%] top-[52px] hidden h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent md:block"
            />
            {STEPS.map((item, index) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.65 + index * 0.1 }}
                className="group relative rounded-2xl border border-white/60 bg-card/65 p-6 text-center backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-primary/35 hover:shadow-xl hover:shadow-primary/10 dark:border-white/10"
              >
                <div className="relative mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/20 bg-background/80 text-primary shadow-[0_0_30px_-8px_hsl(var(--primary)/0.75)] transition-transform duration-300 group-hover:scale-105">
                  <item.icon className="h-6 w-6" />
                </div>
                <div className="text-xs font-bold tracking-[0.32em] text-primary/70">
                  {item.step}
                </div>
                <h3 className="mt-2 font-bold">{t(item.title)}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(item.desc)}
                </p>
              </motion.div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
