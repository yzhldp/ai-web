"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ApiKeyPanel } from "@/components/api-key-panel";
import { useLanguage } from "@/components/language-provider";

/** 所有页面左下角的 BYOK 配置入口 */
export function GlobalApiKeyButton() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={t("配置自己的大模型 API Key")}
          className="fixed bottom-20 left-4 z-50 inline-flex items-center gap-1.5 rounded-full border bg-background/90 px-3 py-2 text-xs font-medium text-muted-foreground shadow-lg backdrop-blur transition-colors hover:border-primary hover:text-primary md:bottom-6 print:hidden"
        >
          <KeyRound className="h-3.5 w-3.5" />
          API Key
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-1.25rem)] max-w-md overflow-y-auto p-0">
        <DialogTitle className="sr-only">{t("配置自己的大模型 API Key")}</DialogTitle>
        <ApiKeyPanel variant="dialog" />
      </DialogContent>
    </Dialog>
  );
}
