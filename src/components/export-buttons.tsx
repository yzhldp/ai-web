"use client";

import { Copy, Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/language-provider";

function safeFileName(title: string) {
  const date = new Date().toISOString().slice(0, 10);
  return `${title.replace(/[\\/:*?"<>|\s]+/g, "-")}-${date}.md`;
}

/** 方案导出：Markdown 下载 + 浏览器打印为 PDF */
export function ExportButtons({ content, title }: { content: string; title: string }) {
  const { t } = useLanguage();
  function handleDownload() {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = safeFileName(title);
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success(t("分享链接已复制"));
    } catch {
      toast.error(t("复制失败，请手动复制地址栏链接"));
    }
  }

  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button size="sm" variant="outline" className="gap-1" onClick={handleCopyLink}>
        <Copy className="h-3.5 w-3.5" />
        {t("复制分享链接")}
      </Button>
      <Button size="sm" variant="outline" className="gap-1" onClick={handleDownload}>
        <Download className="h-3.5 w-3.5" />
        {t("导出 Markdown")}
      </Button>
      <Button size="sm" variant="outline" className="gap-1" onClick={() => window.print()}>
        <Printer className="h-3.5 w-3.5" />
        {t("打印 / PDF")}
      </Button>
    </div>
  );
}
