"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  FileText,
  Heart,
  Leaf,
  Lightbulb,
  MapPin,
  Package,
  Sparkles,
  Wrench,
} from "lucide-react";
import { SpotlightCard } from "@/components/spotlight-card";
import { useLanguage } from "@/components/language-provider";
import { savePlanDraft } from "@/lib/plan-draft";

const TEMPLATES = [
  {
    id: "resume",
    mode: "tool" as const,
    icon: FileText,
    gradient: "from-sky-500 to-cyan-500",
    title: "AI 简历优化助手",
    painPoint:
      "投递简历总是石沉大海，不知道问题出在哪里，也缺少针对岗位的修改建议。",
    demand:
      "希望对上传的简历做结构化诊断，给出岗位匹配度评分和逐条修改建议。",
    idea: "能不能按目标岗位 JD 自动重写项目经历，并生成一页式亮点摘要？",
  },
  {
    id: "study",
    mode: "tool" as const,
    icon: BookOpen,
    gradient: "from-cyan-500 to-emerald-500",
    title: "学习计划打卡器",
    painPoint:
      "学习计划总是坚持几天就放弃，任务拆解不清晰，也看不到长期进步。",
    demand: "想做一个能自动拆解目标、每日提醒并可视化进度的学习工具。",
    idea: "让 AI 根据剩余时间和基础水平，动态调整每日任务与复习节奏。",
  },
  {
    id: "trip",
    mode: "tool" as const,
    icon: MapPin,
    gradient: "from-blue-500 to-indigo-500",
    title: "旅行行程规划助手",
    painPoint: "做旅行攻略要翻很多平台，路线、预算和开放时间很难统一整理。",
    demand:
      "希望输入目的地、天数和预算后，自动生成可调整的每日行程与预算清单。",
    idea: "能不能根据实时天气和排队情况自动重排行程，并支持多人协作投票？",
  },
  {
    id: "inventory",
    mode: "business" as const,
    icon: Package,
    gradient: "from-violet-500 to-indigo-500",
    title: "小店库存预警助手",
    painPoint:
      "社区小店靠手工记账，常出现畅销品缺货、滞销品积压，盘点也很耗时。",
    demand:
      "需要一个低成本库存管理工具，支持扫码入库、缺货提醒和销量分析。",
    idea: "用手机拍照识别货架商品并预测补货时间，自动生成每周采购建议。",
  },
  {
    id: "pet",
    mode: "business" as const,
    icon: Heart,
    gradient: "from-amber-500 to-orange-500",
    title: "宠物寄养与社交平台",
    painPoint:
      "宠物主临时出差找不到靠谱寄养，日常也缺少同城养宠交流与经验参考。",
    demand:
      "想做一个实名认证的宠物寄养撮合与同城社区平台，支持评价与担保交易。",
    idea:
      "结合宠物档案与视频回访，让寄养过程透明可追踪，并推荐附近遛宠搭子。",
  },
  {
    id: "office",
    mode: "business" as const,
    icon: Leaf,
    gradient: "from-emerald-500 to-teal-500",
    title: "绿色办公采购平台",
    painPoint:
      "企业采购办公用品流程分散，价格不透明，也难以追踪环保与成本节省。",
    demand:
      "想搭建企业办公用品集中采购平台，支持比价、审批和碳足迹展示。",
    idea: "用 AI 分析历史采购数据，自动推荐更环保且性价比高的替代品。",
  },
];

/**
 * 首页今日灵感模板
 * 点击卡片把模板内容写入草稿并跳转对应工作台，降低首次使用门槛。
 */
export function InspirationTemplates() {
  const { t } = useLanguage();

  return (
    <section
      id="templates"
      className="relative mx-auto max-w-6xl scroll-mt-32 px-4 pb-20 pt-4 md:pt-8"
    >
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
          <Lightbulb className="h-3 w-3" />
          {t("今日灵感")}
        </span>
        <h2 className="mt-4 text-balance text-2xl font-black tracking-tight sm:text-3xl md:text-4xl">
          {t("没有头绪？从这些灵感模板开始")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {t(
            "点击「一键套用」，自动填入工作台，看看 AI 如何把它扩展成完整方案。"
          )}
        </p>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {TEMPLATES.map((template) => {
          const Icon = template.icon;
          return (
            <SpotlightCard
              key={template.id}
              className="h-full rounded-2xl border border-white/60 bg-card/65 shadow-sm backdrop-blur-xl transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/35 hover:shadow-2xl hover:shadow-primary/10 dark:border-white/10"
            >
              <Link
                href={template.mode === "tool" ? "/tool" : "/business"}
                onClick={() =>
                  savePlanDraft({
                    mode: template.mode,
                    title: t(template.title),
                    painPoint: t(template.painPoint),
                    demand: t(template.demand),
                    idea: t(template.idea),
                  })
                }
                className="flex h-full flex-col p-5"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${template.gradient} text-white shadow-lg`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      template.mode === "tool"
                        ? "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                        : "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                    }`}
                  >
                    {template.mode === "tool" ? (
                      <Wrench className="h-3 w-3" />
                    ) : (
                      <Briefcase className="h-3 w-3" />
                    )}
                    {template.mode === "tool" ? t("工具创新") : t("创业创新")}
                  </span>
                </div>

                <h3 className="mb-2 text-base font-bold">
                  {t(template.title)}
                </h3>
                <p className="line-clamp-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                  {t(template.painPoint)}
                </p>

                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary transition-all duration-300 group-hover/spotlight:gap-2.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  {t("一键套用")}
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            </SpotlightCard>
          );
        })}
      </div>
    </section>
  );
}
