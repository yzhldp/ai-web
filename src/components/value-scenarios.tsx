"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  GraduationCap,
  Rocket,
  Sparkles,
  Users,
} from "lucide-react";
import { useLanguage } from "@/components/language-provider";

const SCENARIOS = [
  {
    icon: GraduationCap,
    title: "高校创新教育",
    desc: "课程设计、创新创业比赛与毕业设计：把零散想法整理成可汇报的项目方案，再用执行工作区拆解任务、打卡验收，过程与成果都可追溯。",
    tags: ["创新课程", "参赛作品", "过程评估"],
    color: "from-blue-500 to-cyan-500",
  },
  {
    icon: Rocket,
    title: "创业孵化与加速器",
    desc: "入驻团队快速完成方案设计与商业画布，用任务打卡与 AI 成果检验推进 MVP 验证；导师通过公开项目和执行记录跟踪进展，降低孵化服务成本。",
    tags: ["MVP 验证", "导师跟踪", "路演准备"],
    color: "from-violet-500 to-fuchsia-500",
  },
  {
    icon: Building2,
    title: "企业创新与内部立项",
    desc: "业务团队结合行业知识库与多模型路由快速形成立项方案、排期与风险清单；执行工作区沉淀学习资料与项目资源，让创新项目持续落地。",
    tags: ["内部立项", "知识沉淀", "团队协作"],
    color: "from-emerald-500 to-teal-500",
  },
];

const BUSINESS_MODELS = [
  {
    name: "个人免费版",
    price: "免费",
    desc: "基础方案生成、可信度校验与单方案管理；支持自带模型 Key，平台不承担推理成本。",
  },
  {
    name: "个人进阶版",
    price: "会员订阅",
    desc: "解锁执行工作区、更多历史方案、内置资料库与 Markdown / PDF 导出，适合长期做项目规划的用户。",
  },
  {
    name: "机构 / 高校版",
    price: "私有部署 + 服务",
    desc: "面向高校课程与孵化器提供私有化部署、知识库定制、团队空间与过程性评估报表。",
  },
];

/** 首页适用场景与商业价值说明区 */
export function ValueScenarios() {
  const { t } = useLanguage();

  return (
    <section id="value" className="relative mx-auto max-w-6xl scroll-mt-32 px-4 pb-20">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.5 }}
        className="mx-auto max-w-3xl text-center"
      >
        <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
          <Users className="h-3 w-3" />
          {t("适用场景与价值")}
        </span>
        <h2 className="mt-4 text-balance text-2xl font-black tracking-tight sm:text-3xl md:text-4xl">
          {t("从校园创新到企业孵化，让好点子更快变成可执行项目")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {t("同一个平台覆盖创意生成、方案执行与资料沉淀，支持个人自带模型密钥与机构私有化部署。")}
        </p>
      </motion.div>

      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {SCENARIOS.map((item, index) => (
          <motion.div
            key={item.title}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.45, delay: index * 0.08 }}
            className="rounded-2xl border border-white/60 bg-card/70 p-6 shadow-sm backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-primary/35 hover:shadow-xl hover:shadow-primary/10 dark:border-white/10"
          >
            <div
              className={`mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${item.color} text-white shadow-lg`}
            >
              <item.icon className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold">{t(item.title)}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t(item.desc)}
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-border/70 bg-background/70 px-2.5 py-1 text-[10px] font-medium text-muted-foreground"
                >
                  {t(tag)}
                </span>
              ))}
            </div>
          </motion.div>
        ))}
      </div>

      <Link
        href="/courses"
        className="group mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/25 bg-gradient-to-r from-indigo-50 via-card to-cyan-50 p-4 shadow-sm backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-indigo-500/50 hover:shadow-lg hover:shadow-indigo-500/10 dark:border-indigo-500/20 dark:from-indigo-950/40 dark:via-card dark:to-cyan-950/30"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-blue-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/30">
            <GraduationCap className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold sm:text-base">
              {t("课程与导师空间已上线")}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {t("教师邀请码建班，自动汇总成员方案与执行过程数据，一键导出过程评估报告。")}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 group-hover:underline dark:text-indigo-300 sm:text-sm">
          {t("进入课程与导师空间")}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>

      <div className="mt-8 rounded-2xl border border-white/60 bg-gradient-to-br from-slate-50 via-card to-sky-50 p-5 shadow-sm backdrop-blur-xl dark:border-white/10 dark:from-slate-950 dark:via-card dark:to-sky-950/30 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold sm:text-base">
              {t("可持续的商业模式：个人免费用得起，机构用得好")}
            </h3>
          </div>
          <Link
            href="/execution"
            className="group inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline sm:text-sm"
          >
            {t("立即体验完整闭环")}
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {BUSINESS_MODELS.map((plan) => (
            <div
              key={plan.name}
              className="rounded-xl border border-white/70 bg-card/75 p-3.5 dark:border-white/10"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold">{t(plan.name)}</p>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                  {t(plan.price)}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {t(plan.desc)}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          {t("社会价值：降低学生与早期创业者的项目规划门槛，推动创新教育普惠；通过 BYOK 与本地部署降低 AI 使用成本，让更多团队用得起、用得上。")}
        </p>
      </div>
    </section>
  );
}
