import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Wrench, Briefcase, Globe, Lock, Sparkles, ListChecks } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { UserAvatar } from "@/components/user-avatar";
import { Markdown } from "@/components/markdown";
import { PlanDiagram } from "@/components/plan-diagram";
import { QualityReportView } from "@/components/quality-report";
import { SourceList } from "@/components/source-list";
import { ExportButtons } from "@/components/export-buttons";
import { TrustPanel } from "@/components/trust-panel";
import { CommentSection } from "@/components/comment-section";
import { MultimodalInsightCard } from "@/components/multimodal-insight";
import { PageBackdrop } from "@/components/tech-backdrop";
import type { QualityReport, SourceRef } from "@/lib/agent/types";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canAccessPlan, isPlanOwner } from "@/lib/plan-access";
import { canMentorViewPlan } from "@/lib/course/access";
import { parseStoredMultimodalInsight } from "@/lib/multimodal/insight";
import { getServerI18n } from "@/lib/i18n-server";

/** 安全解析数据库中的 JSON 字符串 */
function parseJSON<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

/**
 * 方案详情页 /plans/[id]（需登录鉴权）
 * 作者可查看自己全部方案；公开方案其他登录用户也可浏览与评论
 */
export default async function PlanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { lang, t } = await getServerI18n();
  const viewer = await getCurrentUser();
  if (!viewer) {
    notFound();
  }

  const plan = await prisma.projectPlan.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, username: true, nickname: true, avatar: true } },
    },
  });

  if (!plan) {
    notFound();
  }
  // 私有方案仅作者可查看；公开方案允许其他登录用户浏览；课程导师可查看成员方案
  const isOwner = isPlanOwner(plan, viewer.id);
  let isMentor = false;
  if (!canAccessPlan(plan, viewer.id)) {
    isMentor = await canMentorViewPlan(viewer.id, plan.userId);
    if (!isMentor) notFound();
  } else if (!isOwner) {
    isMentor = await canMentorViewPlan(viewer.id, plan.userId);
  }

  const multimodalInsight = parseStoredMultimodalInsight(plan.imageInsight);
  const authorName = plan.user.nickname || plan.user.username;
  const isPublic = plan.visibility === "public";
  const isTool = plan.mode === "tool";
  const quality = parseJSON<QualityReport>(plan.quality);
  const sources = parseJSON<SourceRef[]>(plan.sources) ?? [];

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <PageBackdrop />
      <Navbar />
      <main className="relative mx-auto max-w-4xl px-4 pb-16 pt-32 lg:pt-24">
        <Link
          href={
            isOwner
              ? "/profile"
              : isMentor
                ? "/courses"
                : `/users/${plan.user.id}`
          }
          className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {isOwner
            ? t("返回个人主页")
            : isMentor
              ? t("返回课程空间")
              : t("返回 {name} 的主页", { name: authorName })}
        </Link>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                isTool
                  ? "bg-gradient-to-br from-blue-600 to-cyan-500"
                  : "bg-gradient-to-br from-sky-500 to-blue-600"
              } text-white`}
            >
              {isTool ? (
                <Wrench className="h-6 w-6" />
              ) : (
                <Briefcase className="h-6 w-6" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold sm:text-2xl">
                  {isTool ? t("工具创新方案") : t("创业创新方案")}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    isPublic
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {isPublic ? (
                    <Globe className="h-3 w-3" />
                  ) : (
                    <Lock className="h-3 w-3" />
                  )}
                  {isPublic ? t("公开") : t("私有")}
                </span>
              </div>
              <p className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
                {t("作者：")}
                <Link
                  href={`/users/${plan.user.id}`}
                  className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline"
                >
                  <UserAvatar
                    user={plan.user}
                    className="h-5 w-5"
                    fallbackClassName="text-[10px]"
                  />
                  {authorName}
                </Link>
                {" · "}
                {t("更新于")}{" "}
                {new Date(plan.updatedAt).toLocaleString(
                  lang === "en" ? "en-US" : "zh-CN"
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isOwner && (
              <>
                <Link
                  href={`/execution?plan=${plan.id}`}
                  className="btn-shine inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-to-r from-violet-600 via-indigo-500 to-cyan-500 px-3 text-xs font-semibold text-white shadow-lg shadow-violet-500/25 hover:from-violet-700 hover:via-indigo-600 hover:to-cyan-600"
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  {t("去执行此方案")}
                </Link>
                <Link
                  href={`${isTool ? "/tool" : "/business"}?plan=${plan.id}`}
                  className="btn-shine inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 px-3 text-xs font-semibold text-white shadow-lg shadow-cyan-500/25 hover:from-blue-700 hover:via-sky-600 hover:to-cyan-600"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {t("继续迭代此方案")}
                </Link>
              </>
            )}
            <ExportButtons
              content={plan.content}
              title={isTool ? t("工具创新方案") : t("创业创新方案")}
            />
          </div>
        </div>

        <TrustPanel
          content={plan.content}
          sources={sources}
          quality={quality}
          sourcesHref="#sources"
          className="mb-6"
        />

        {multimodalInsight && (
          <MultimodalInsightCard insight={multimodalInsight} className="mb-6" />
        )}

        <div className="rounded-2xl border bg-card p-6">
          <Markdown content={plan.content} sources={sources} />
        </div>

        {/* AI 技术补齐产物：架构图 / 质检报告 / 检索依据 */}
        {plan.diagram && (
          <div className="mt-6 rounded-2xl border bg-card p-6">
            <h2 className="mb-4 text-lg font-bold">{t("方案架构图")}</h2>
            <PlanDiagram chart={plan.diagram} />
          </div>
        )}

        {quality && (
          <div className="mt-6 rounded-2xl border bg-card p-6">
            <h2 className="mb-4 text-lg font-bold">{t("AI 质检报告")}</h2>
            <QualityReportView quality={quality} />
          </div>
        )}

        {sources.length > 0 && (
          <div id="sources" className="mt-6 scroll-mt-24 rounded-2xl border bg-card p-6">
            <h2 className="mb-4 text-lg font-bold">{t("知识库检索依据")}</h2>
            <SourceList sources={sources} content={plan.content} />
          </div>
        )}

        {/* 评论：与工作台复用同一组件，支持回复 / 点赞 / 收藏 */}
        <CommentSection
          planId={plan.id}
          mode={isTool ? "tool" : "business"}
        />
      </main>
    </div>
  );
}
