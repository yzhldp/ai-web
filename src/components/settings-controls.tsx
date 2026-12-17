"use client";

import { Languages, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme-provider";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";

/**
 * 明暗主题 + 中英文切换按钮组
 * 导航栏与登录页共用。
 */
export function SettingsControls({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLanguage, t } = useLanguage();

  const themeLabel = t(
    theme === "dark" ? "切换到浅色主题" : "切换到深色主题"
  );
  const languageLabel = t(lang === "zh" ? "切换到英文" : "切换到中文");

  return (
    <div className={cn("flex items-center gap-0.5", className)}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={toggleLanguage}
        aria-label={languageLabel}
        title={languageLabel}
        className="h-8 gap-1 px-2 text-muted-foreground"
      >
        <Languages className="h-4 w-4" />
        <span className="hidden text-xs font-semibold sm:inline">
          {lang === "zh" ? "EN" : "中"}
        </span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={toggleTheme}
        aria-label={themeLabel}
        title={themeLabel}
        className="h-8 w-8 text-muted-foreground"
      >
        {theme === "dark" ? (
          <Sun className="h-4 w-4" />
        ) : (
          <Moon className="h-4 w-4" />
        )}
      </Button>
    </div>
  );
}
