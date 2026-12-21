"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Sparkles, Home, Wrench, Briefcase, User, LogOut, Library, ListChecks, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { UserAvatar, type AvatarUser } from "@/components/user-avatar";
import { SettingsControls } from "@/components/settings-controls";
import { useLanguage } from "@/components/language-provider";

const NAV_ITEMS = [
  { href: "/home", label: "首页", shortEn: "Home", icon: Home },
  { href: "/tool", label: "工具创新", shortEn: "Tools", icon: Wrench },
  { href: "/business", label: "创业创新", shortEn: "Startup", icon: Briefcase },
  { href: "/execution", label: "方案执行", shortEn: "Execute", icon: ListChecks },
  { href: "/resources", label: "资源库", shortEn: "Library", icon: Library },
  { href: "/evaluation", label: "评测", shortEn: "Eval", icon: BarChart3 },
  { href: "/profile", label: "个人主页", shortEn: "Profile", icon: User },
];

/**
 * 顶部固定导航栏
 * 包含项目 Logo、导航项与退出按钮
 */
export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, t } = useLanguage();
  const [loggingOut, setLoggingOut] = useState(false);
  const [user, setUser] = useState<AvatarUser | null>(null);

  // 加载当前用户信息（头像 / 昵称），个人资料更新后实时刷新
  useEffect(() => {
    let cancelled = false;

    async function loadUser() {
      try {
        const res = await fetch("/api/auth/me");
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data.user) setUser(data.user);
      } catch {
        // 导航栏用户信息加载失败不影响页面使用
      }
    }

    void loadUser();
    const handler = () => void loadUser();
    window.addEventListener("profile-updated", handler);
    return () => {
      cancelled = true;
      window.removeEventListener("profile-updated", handler);
    };
  }, [pathname]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success(t("已退出登录"));
      router.push("/login");
      router.refresh();
    } catch {
      toast.error(t("退出失败，请重试"));
      setLoggingOut(false);
    }
  }

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60 print:hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent"
      />
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        {/* Logo */}
        <Link href="/home" className="group flex shrink-0 items-center gap-2">
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-sky-500 to-cyan-500 text-white shadow-lg shadow-blue-500/30 ring-1 ring-white/30 transition-transform duration-300 group-hover:scale-105">
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 opacity-60 blur-md transition-opacity group-hover:opacity-90"
            />
            <Sparkles className="h-5 w-5 transition-transform duration-300 group-hover:rotate-12" />
          </div>
          <span
            className={cn(
              "whitespace-nowrap bg-gradient-to-r from-slate-900 via-blue-700 to-cyan-600 bg-clip-text font-black tracking-tight text-transparent dark:from-white dark:via-sky-200 dark:to-cyan-300",
              lang === "en"
                ? "hidden text-base xl:inline"
                : "hidden text-lg sm:inline"
            )}
          >
            {t("创意雏形合成助手")}
          </span>
        </Link>

        {/* 导航项 */}
        <nav aria-label={t("主导航")} className="hidden items-center gap-0.5 lg:flex">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <item.icon className="h-4 w-4" />
                {t(item.label)}
                {active && (
                  <motion.div
                    layoutId="nav-active"
                    className="absolute inset-0 -z-10 rounded-lg bg-primary/10 shadow-[inset_0_0_14px_hsl(var(--primary)/0.18)]"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* 主题 / 语言 / 当前用户 / 退出按钮 */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <SettingsControls />
          {user && (
            <Link
              href="/profile"
              aria-label={t("查看个人主页")}
              title={t("查看个人主页")}
              className="flex items-center gap-2 rounded-full p-0.5 pr-1 transition-colors hover:bg-muted sm:pr-2"
            >
              <UserAvatar
                user={user}
                className="h-8 w-8"
                fallbackClassName="text-xs"
              />
              <span className="hidden max-w-[8rem] truncate text-sm font-medium sm:inline">
                {user.nickname || user.username}
              </span>
            </Link>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            disabled={loggingOut}
            className="text-muted-foreground"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">{t("退出")}</span>
          </Button>
        </div>
      </div>

      {/* 移动端底部导航 */}
      <nav aria-label={t("移动端导航")} className="flex items-center justify-around border-t border-border/60 bg-background/80 py-2 backdrop-blur-xl lg:hidden">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center gap-0.5 px-0.5 text-[10px] leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                active ? "text-primary" : "text-muted-foreground"
              )}
            >
              <item.icon className="h-5 w-5" />
              <span className="max-w-full truncate">
                {lang === "en" ? item.shortEn : item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
