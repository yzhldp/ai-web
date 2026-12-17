"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Sparkles, Home, Wrench, Briefcase, User, LogOut, Library } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { UserAvatar, type AvatarUser } from "@/components/user-avatar";
import { SettingsControls } from "@/components/settings-controls";
import { useLanguage } from "@/components/language-provider";

const NAV_ITEMS = [
  { href: "/home", label: "首页", shortEn: "Home", icon: Home },
  { href: "/tool", label: "工具创新", shortEn: "Tools", icon: Wrench },
  { href: "/business", label: "创业创新", shortEn: "Startup", icon: Briefcase },
  { href: "/resources", label: "资源库", shortEn: "Library", icon: Library },
  { href: "/profile", label: "个人主页", shortEn: "Profile", icon: User },
];

/**
 * 顶部固定导航栏
 * 包含项目 Logo、四个导航项与退出按钮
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
    <header className="fixed inset-x-0 top-0 z-40 border-b bg-background/80 backdrop-blur-md print:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        {/* Logo */}
        <Link href="/home" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          <span className="hidden text-lg font-bold sm:inline">
            {t("创意雏形合成助手")}
          </span>
        </Link>

        {/* 导航项 */}
        <nav aria-label={t("主导航")} className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <item.icon className="h-4 w-4" />
                {t(item.label)}
                {active && (
                  <motion.div
                    layoutId="nav-active"
                    className="absolute inset-0 -z-10 rounded-md bg-primary/10"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* 主题 / 语言 / 当前用户 / 退出按钮 */}
        <div className="flex items-center gap-1 sm:gap-2">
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
      <nav aria-label={t("移动端导航")} className="flex items-center justify-around border-t py-2 md:hidden">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 text-xs",
                active ? "text-primary" : "text-muted-foreground"
              )}
            >
              <item.icon className="h-5 w-5" />
              {lang === "en" ? item.shortEn : item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
