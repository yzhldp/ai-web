"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  Circle,
  ListChecks,
  Sparkles,
} from "lucide-react";
import { useLanguage } from "@/components/language-provider";

const FEATURES = [
  {
    icon: ListChecks,
    title: "AI 拆解执行任务",
    desc: "读取已生成的方案，自动拆解成可逐项打卡的任务清单，也可以随时手动补充。",
    color: "from-violet-500 to-indigo-500",
  },
  {
    icon: BadgeCheck,
    title: "打卡 + AI 成果检验",
    desc: "提交执行说明与成果链接，AI 评分并给出通过结论、亮点与改进建议。",
    color: "from-sky-500 to-cyan-500",
  },
  {
    icon: BookOpen,
    title: "工作区资料库",
    desc: "沉淀任务所需的学习资料与常用资源，支持链接、笔记与搜索筛选。",
    color: "from-emerald-500 to-teal-500",
  },
];

const PREVIEW_TASKS = [
  { title: "完成关键模块原型与技术验证", status: "done" as const },
  { title: "开发最小可用版本并完成自测", status: "doing" as const },
  { title: "整理交付说明与上线检查清单", status: "todo" as const },
];

/** 首页「方案执行工作区」入口介绍区 */
export function ExecutionShowcase() {
  const { t } = useLanguage();

  return (
    <section id="execution" className="relative mx-auto max-w-6xl px-4 pb-20">
      <div className="relative overflow-hidden rounded-[1.9rem] border border-white/70 bg-gradient-to-br from-violet-50 via-white to-cyan-50 p-6 shadow-[0_36px_100px_-48px_hsl(var(--primary)/0.5)] dark:border-white/10 dark:from-violet-950/40 dark:via-slate-950 dark:to-cyan-950/35 sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="tech-grid tech-grid-fade pointer-events-none absolute inset-0 opacity-70"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full bg-violet-400/25 blur-3xl dark:bg-violet-500/20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-cyan-400/25 blur-3xl dark:bg-cyan-500/20"
        />

        <div className="relative grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[11px] font-semibold text-violet-700 dark:border-violet-400/30 dark:text-violet-300 sm:text-xs">
              <Sparkles className="h-3.5 w-3.5" />
              {t("全新 · 从方案到落地")}
            </span>
            <h2 className="mt-4 text-balance text-2xl font-black leading-tight tracking-tight text-slate-900 dark:text-white sm:text-3xl lg:text-[2.1rem]">
              {t("方案执行工作区：让方案真正被执行、被检验")}
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
              {t("按已生成的方案拆解任务、逐项打卡，由 AI 检验每项执行成果；工作区资料库同步沉淀学习资料与常用资源，形成从创意到落地的完整闭环。")}
            </p>

            <div className="mt-6 space-y-3">
              {FEATURES.map((feature) => (
                <div
                  key={feature.title}
                  className="flex items-start gap-3 rounded-2xl border border-white/70 bg-white/55 p-3 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${feature.color} text-white shadow-md`}
                  >
                    <feature.icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{t(feature.title)}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                      {t(feature.desc)}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/execution"
                className="btn-shine group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-500 to-cyan-500 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_18px_45px_-15px_rgba(99,102,241,0.75)] transition-all duration-300 hover:-translate-y-0.5 sm:text-base"
              >
                <ListChecks className="h-4 w-4" />
                {t("进入方案执行工作区")}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/70 bg-card/70 px-4 py-2.5 text-xs font-semibold shadow-sm backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-primary/40 sm:text-sm dark:border-white/10"
              >
                {t("查看我的方案")}
              </Link>
            </div>
          </div>

          <motion.div
            className="glass-panel relative rounded-2xl border border-white/70 p-4 shadow-2xl shadow-violet-500/15 dark:border-white/10 sm:p-5"
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-cyan-500 text-white">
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

            <div className="mt-4 space-y-2">
              {PREVIEW_TASKS.map((task, index) => (
                <div
                  key={task.title}
                  className="flex items-center gap-2.5 rounded-xl border border-white/60 bg-white/55 px-3 py-2.5 dark:border-white/10 dark:bg-white/5"
                >
                  {task.status === "done" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  ) : (
                    <Circle
                      className={`h-4 w-4 shrink-0 ${
                        task.status === "doing" ? "text-primary" : "text-slate-300 dark:text-slate-600"
                      }`}
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate text-[11px] font-medium">
                    {t(task.title)}
                  </span>
                  {task.status === "done" ? (
                    <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {t("AI 已检验")}
                    </span>
                  ) : task.status === "doing" ? (
                    <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold text-primary">
                      {t("待打卡")}
                    </span>
                  ) : null}
                  {index === 0 && (
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      92
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 via-indigo-500 to-cyan-400"
                initial={{ width: "0%" }}
                whileInView={{ width: "42%" }}
                viewport={{ once: true }}
                transition={{ duration: 1.2, ease: "easeOut" }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
              <span>{t("已完成 1 / 3 项任务")}</span>
              <span className="inline-flex items-center gap-1 font-semibold text-primary">
                <BadgeCheck className="h-3 w-3" />
                {t("AI 成果检验")}
              </span>
            </div>

            <motion.div
              className="glass-panel absolute -left-3 -top-3 hidden items-center gap-1.5 rounded-full border border-white/70 px-2.5 py-1 text-[10px] font-semibold shadow-lg shadow-cyan-500/15 dark:border-white/10 sm:flex"
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 4.6, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
            >
              <BookOpen className="h-3 w-3 text-emerald-500" />
              {t("资料库已沉淀 6 份资料")}
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
