import Link from "next/link";
import {
  Wrench,
  Briefcase,
  MessageSquare,
  Sparkles,
  ArrowUpRight,
} from "lucide-react";
import { Navbar } from "@/components/navbar";
import { FloatingAssistant } from "@/components/floating-assistant";
import { HomeHero } from "@/components/home-hero";
import { InspirationTemplates } from "@/components/inspiration-templates";
import { ExecutionShowcase } from "@/components/execution-showcase";
import { ValueScenarios } from "@/components/value-scenarios";
import { SpotlightCard } from "@/components/spotlight-card";
import { TrustBadge } from "@/components/trust-panel";
import { UserAvatar } from "@/components/user-avatar";
import { prisma } from "@/lib/db";
import { getServerI18n } from "@/lib/i18n-server";
import { computeTrustReport } from "@/lib/trust";
import type { QualityReport, SourceRef } from "@/lib/agent/types";

// 社区精选依赖数据库实时数据，禁用静态预渲染
export const dynamic = "force-dynamic";

/** 截取方案内容预览 */
function preview(content: string, len = 110) {
  const clean = content
    .replace(/[#>*`\-\n]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > len ? clean.slice(0, len) + "..." : clean;
}

function parseJSON<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

/**
 * 首页 /home（需登录鉴权，由中间件保护）
 * 包含产品介绍与社区公开项目精选
 */
export default async function HomePage() {
  const { lang, t } = await getServerI18n();
  const numberLocale = lang === "en" ? "en-US" : "zh-CN";
  // 社区精选：最新公开方案，便于发现他人项目并进入评论区交流
  const [publicPlans, planCount, publicCount, commentCount, userCount] =
    await Promise.all([
      prisma.projectPlan.findMany({
        where: { visibility: "public" },
        orderBy: { updatedAt: "desc" },
        take: 6,
        select: {
          id: true,
          mode: true,
          content: true,
          sources: true,
          quality: true,
          updatedAt: true,
          user: {
            select: { id: true, username: true, nickname: true, avatar: true },
          },
          _count: { select: { comments: true } },
        },
      }),
      prisma.projectPlan.count(),
      prisma.projectPlan.count({ where: { visibility: "public" } }),
      prisma.comment.count(),
      prisma.user.count(),
    ]);

  const liveStats = [
    { label: t("累计方案 {count}", { count: planCount.toLocaleString(numberLocale) }) },
    { label: t("公开项目 {count}", { count: publicCount.toLocaleString(numberLocale) }) },
    { label: t("评论互动 {count}", { count: commentCount.toLocaleString(numberLocale) }) },
    { label: t("创作者 {count}", { count: userCount.toLocaleString(numberLocale) }) },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 lg:pt-16">
        <HomeHero />
        <InspirationTemplates />
        <ExecutionShowcase />
        <ValueScenarios />

        {/* 社区精选：公开项目 */}
        <section
          id="community"
          className="relative mx-auto max-w-6xl px-4 pb-20"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent"
          />

          <div className="mb-8 flex flex-wrap items-end justify-between gap-4 pt-10">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
                <Sparkles className="h-3 w-3" />
                {t("灵感广场")}
              </span>
              <h2 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">
                {t("社区精选项目")}
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {t("看看大家在做什么，进入评论区交流")}
              </p>
            </div>
            <Link
              href="/profile"
              className="btn-shine group inline-flex items-center gap-1.5 rounded-xl border border-white/60 bg-card/70 px-4 py-2 text-xs font-semibold text-foreground shadow-sm backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:text-primary dark:border-white/10 sm:text-sm"
            >
              {t("发布我的方案")}
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>

          <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-white/60 bg-card/50 px-4 py-3 text-xs shadow-sm backdrop-blur-xl dark:border-white/10">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              {t("社区实时动态")}
            </span>
            {liveStats.map((stat) => (
              <span
                key={stat.label}
                className="rounded-full border border-border/70 bg-background/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
              >
                {stat.label}
              </span>
            ))}
          </div>

          {publicPlans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border/70 bg-card/60 p-10 text-center text-sm text-muted-foreground backdrop-blur-xl">
              {t("暂无公开项目，去个人主页把项目设为公开，让更多人看到你的创意吧")}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {publicPlans.map((plan) => {
                const author = plan.user.nickname || plan.user.username;
                const sources = parseJSON<SourceRef[]>(plan.sources) ?? [];
                const quality = parseJSON<QualityReport>(plan.quality);
                const trust = computeTrustReport({
                  content: plan.content,
                  sources,
                  quality,
                });
                return (
                  <SpotlightCard
                    key={plan.id}
                    className="h-full rounded-2xl border border-white/60 bg-card/65 shadow-sm backdrop-blur-xl transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/35 hover:shadow-2xl hover:shadow-primary/10 dark:border-white/10"
                  >
                    <div className="flex h-full flex-col p-5">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                            plan.mode === "tool"
                              ? "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                              : "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300"
                          }`}
                        >
                          {plan.mode === "tool" ? (
                            <Wrench className="h-3 w-3" />
                          ) : (
                            <Briefcase className="h-3 w-3" />
                          )}
                          {plan.mode === "tool" ? t("工具创新") : t("创业创新")}
                        </span>
                        <div className="flex items-center gap-2">
                          {sources.length > 0 || quality !== null ? (
                            <TrustBadge score={trust.score} level={trust.level} />
                          ) : null}
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <MessageSquare className="h-3 w-3" />
                            {plan._count.comments}
                          </span>
                        </div>
                      </div>

                      <Link
                        href={`/plans/${plan.id}`}
                        className="mb-4 flex-1 text-sm leading-relaxed text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {preview(plan.content)}
                      </Link>

                      <div className="flex items-center justify-between border-t border-border/60 pt-3">
                        <Link
                          href={`/users/${plan.user.id}`}
                          className="flex items-center gap-2 text-sm font-medium text-primary hover:underline"
                        >
                          <UserAvatar
                            user={plan.user}
                            className="h-6 w-6 ring-2 ring-primary/10"
                            fallbackClassName="text-[10px]"
                          />
                          {author}
                        </Link>
                        <Link
                          href={`/plans/${plan.id}`}
                          className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-primary"
                        >
                          {t("查看项目 →")}
                        </Link>
                      </div>
                    </div>
                  </SpotlightCard>
                );
              })}
            </div>
          )}
        </section>
      </main>
      <FloatingAssistant />
    </div>
  );
}
