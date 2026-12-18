import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  Wrench,
  Briefcase,
  Globe,
  MessageSquare,
  Settings,
} from "lucide-react";
import { Navbar } from "@/components/navbar";
import { UserAvatar } from "@/components/user-avatar";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getServerI18n } from "@/lib/i18n-server";
import { PageBackdrop } from "@/components/tech-backdrop";

/** 截取方案内容预览 */
function preview(content: string, len = 90) {
  const clean = content
    .replace(/[#>*`\-\n]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > len ? clean.slice(0, len) + "..." : clean;
}

function formatTime(date: Date, locale: string) {
  return new Date(date).toLocaleString(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * 公开用户主页 /users/[id]
 * 展示用户基本信息与其公开项目，供评论区头像跳转访问
 */
export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { lang, t } = await getServerI18n();
  const viewer = await getCurrentUser();
  if (!viewer) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      username: true,
      nickname: true,
      avatar: true,
      createdAt: true,
    },
  });

  if (!user) {
    notFound();
  }

  const plans = await prisma.projectPlan.findMany({
    where: { userId: user.id, visibility: "public" },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      mode: true,
      content: true,
      updatedAt: true,
      _count: { select: { comments: true } },
    },
  });

  const isOwner = viewer.id === user.id;
  const displayName = user.nickname || user.username;

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <PageBackdrop />
      <Navbar />
      <main className="relative mx-auto max-w-6xl px-4 pb-16 pt-32 lg:pt-24">
        <Link
          href={isOwner ? "/profile" : "/home"}
          className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {isOwner ? t("返回个人主页") : t("返回首页")}
        </Link>

        {/* 用户信息 */}
        <div className="mb-8 flex flex-col items-center rounded-2xl border bg-card/70 p-8 text-center backdrop-blur">
          <UserAvatar
            user={user}
            className="h-24 w-24 text-3xl"
            fallbackClassName="bg-gradient-to-br from-blue-600 to-cyan-500 text-3xl font-bold"
          />
          <h1 className="mt-3 text-xl font-bold">{displayName}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("账号：{username} · 加入于 {date}", {
              username: user.username,
              date: new Date(user.createdAt).toLocaleDateString(
                lang === "en" ? "en-US" : "zh-CN"
              ),
            })}
          </p>
          <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <Globe className="h-4 w-4 text-emerald-600" />
            {t("公开项目 {count} 个", { count: plans.length })}
          </div>
          {isOwner && (
            <Link
              href="/profile"
              className="mt-4 inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              <Settings className="h-4 w-4" />
              {t("管理我的项目与公开状态")}
            </Link>
          )}
        </div>

        {/* 公开项目库 */}
        <div className="mb-4 flex items-center gap-2">
          <h2 className="text-lg font-bold">{t("公开项目")}</h2>
          <span className="text-sm text-muted-foreground">
            {t("（仅展示该用户设为公开的项目）")}
          </span>
        </div>

        {plans.length === 0 ? (
          <div className="rounded-2xl border bg-card/70 p-10 text-center text-sm text-muted-foreground backdrop-blur">
            {t("该用户暂未公开任何项目")}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <Link
                key={plan.id}
                href={`/plans/${plan.id}`}
                className="flex flex-col rounded-xl border bg-card p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                      plan.mode === "tool"
                        ? "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                        : "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                    }`}
                  >
                    {plan.mode === "tool" ? (
                      <Wrench className="h-3 w-3" />
                    ) : (
                      <Briefcase className="h-3 w-3" />
                    )}
                    {plan.mode === "tool" ? t("工具创新") : t("创业创新")}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <MessageSquare className="h-3 w-3" />
                    {plan._count.comments}
                  </span>
                </div>
                <p className="mb-4 flex-1 text-sm text-muted-foreground">
                  {preview(plan.content)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("更新于")}{" "}
                  {formatTime(
                    plan.updatedAt,
                    lang === "en" ? "en-US" : "zh-CN"
                  )}
                </p>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
