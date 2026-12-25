"use client";

import { useEffect, useState, type MouseEvent as ReactMouseEvent } from "react";
import {
  ArrowUp,
  Layers,
  Lightbulb,
  List,
  ListChecks,
  MessageSquare,
  Sparkles,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/language-provider";

const SECTIONS = [
  { id: "highlights", label: "功能亮点", icon: Sparkles },
  { id: "capabilities", label: "核心能力", icon: Layers },
  { id: "workflow", label: "三步流程", icon: ListChecks },
  { id: "templates", label: "今日灵感", icon: Lightbulb },
  { id: "value", label: "适用场景与价值", icon: Users },
  { id: "community", label: "社区精选", icon: MessageSquare },
];

function scrollBehavior(): ScrollBehavior {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return "auto";
  }
  return "smooth";
}

/**
 * 首页目录：吸顶快速导航
 * - 一键定位首页各内容区块，当前所在区块高亮；
 * - 支持横向滚动与回到顶部，锚点仍可通过链接直接访问。
 */
export function HomeDirectory() {
  const { t } = useLanguage();
  const [active, setActive] = useState(SECTIONS[0].id);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const elements = SECTIONS.map((section) =>
      document.getElementById(section.id)
    ).filter((element): element is HTMLElement => Boolean(element));
    if (!elements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top
          );
        if (visible[0]?.target.id) setActive(visible[0].target.id);
      },
      { rootMargin: "-140px 0px -55% 0px", threshold: 0 }
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  function handleJump(event: ReactMouseEvent<HTMLAnchorElement>, id: string) {
    event.preventDefault();
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    window.history.replaceState(null, "", `#${id}`);
    setActive(id);
  }

  function handleTop() {
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
    window.history.replaceState(null, "", window.location.pathname);
    setActive(SECTIONS[0].id);
  }

  return (
    <div className="sticky top-16 z-30 border-y border-white/50 bg-background/80 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)] backdrop-blur-xl supports-[backdrop-filter]:bg-background/65 dark:border-white/10">
      <nav
        aria-label={t("首页目录")}
        className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2"
      >
        <span className="hidden shrink-0 items-center gap-1.5 pr-1 text-xs font-bold text-foreground md:flex">
          <List className="h-3.5 w-3.5 text-primary" />
          {t("首页目录")}
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {SECTIONS.map((section) => {
            const isActive = active === section.id;
            return (
              <a
                key={section.id}
                href={`#${section.id}`}
                onClick={(event) => handleJump(event, section.id)}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  isActive
                    ? "border-primary/35 bg-primary/10 text-primary shadow-sm"
                    : "border-border/70 bg-background/60 text-muted-foreground hover:border-primary/30 hover:text-foreground"
                )}
              >
                <section.icon className="h-3.5 w-3.5" />
                {t(section.label)}
              </a>
            );
          })}
        </div>
        <button
          type="button"
          onClick={handleTop}
          aria-label={t("回到顶部")}
          title={t("回到顶部")}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/70 bg-background/60 px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/30 hover:text-primary"
        >
          <ArrowUp className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t("回到顶部")}</span>
        </button>
      </nav>
    </div>
  );
}
