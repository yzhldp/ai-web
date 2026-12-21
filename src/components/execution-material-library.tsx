"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  BookOpen,
  ExternalLink,
  FilePlus2,
  Library,
  Link2,
  Loader2,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/language-provider";
import type {
  ExecutionMaterialCategory,
  ExecutionMaterialView,
} from "@/lib/execution/shared";

function formatDate(value: string, locale: string) {
  return new Date(value).toLocaleDateString(locale, {
    month: "2-digit",
    day: "2-digit",
  });
}

/** 工作区资料库：沉淀学习资料与执行过程中常用的资源链接、笔记 */
export function ExecutionMaterialLibrary({
  workspaceId,
  materials,
  onMaterialsChange,
}: {
  workspaceId: string;
  materials: ExecutionMaterialView[];
  onMaterialsChange?: (materials: ExecutionMaterialView[]) => void;
}) {
  const { lang, t } = useLanguage();
  const locale = lang === "en" ? "en-US" : "zh-CN";

  const [items, setItems] = useState<ExecutionMaterialView[]>(materials);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ExecutionMaterialCategory>("learning");
  const [url, setUrl] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | ExecutionMaterialCategory>("all");

  useEffect(() => {
    setItems(materials);
  }, [materials]);

  function commit(next: ExecutionMaterialView[]) {
    setItems(next);
    onMaterialsChange?.(next);
  }

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== "all" && item.category !== filter) return false;
      if (!keyword) return true;
      return (
        item.title.toLowerCase().includes(keyword) ||
        item.content.toLowerCase().includes(keyword)
      );
    });
  }, [filter, items, query]);

  const counts = useMemo(
    () => ({
      all: items.length,
      learning: items.filter((item) => item.category === "learning").length,
      resource: items.filter((item) => item.category === "resource").length,
    }),
    [items]
  );

  async function handleAdd() {
    if (!title.trim()) {
      toast.error(t("请输入资料标题"));
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/execution/workspaces/${workspaceId}/materials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          url: url.trim(),
          content: content.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || t("保存资料失败"));
      const material = data.material as ExecutionMaterialView;
      commit([material, ...items]);
      setTitle("");
      setUrl("");
      setContent("");
      toast.success(t("已添加到资料库"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("保存资料失败"));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: ExecutionMaterialView) {
    if (
      !window.confirm(
        t("确定删除资料「{title}」吗？删除后不可恢复", { title: item.title })
      )
    ) {
      return;
    }
    setDeletingId(item.id);
    try {
      const response = await fetch(`/api/execution/materials/${item.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || t("删除资料失败"));
      commit(items.filter((row) => row.id !== item.id));
      toast.success(t("资料已删除"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("删除资料失败"));
    } finally {
      setDeletingId(null);
    }
  }

  const filterOptions: { key: "all" | ExecutionMaterialCategory; label: string; count: number }[] = [
    { key: "all", label: "全部", count: counts.all },
    { key: "learning", label: "学习资料", count: counts.learning },
    { key: "resource", label: "常用资源", count: counts.resource },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-gradient-to-br from-emerald-50/80 via-card to-sky-50/70 p-4 dark:from-emerald-950/30 dark:to-sky-950/30 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/25">
            <Library className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-base font-bold">
              {t("工作区资料库")}
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                {items.length}
              </span>
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {t("存放执行任务过程中所需的学习资料与常用资源，支持添加链接、笔记并随时查阅。")}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border bg-card/85 p-4 shadow-sm">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <FilePlus2 className="h-4 w-4 text-primary" />
            {t("添加资料")}
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={t("资料标题")}
              aria-label={t("资料标题")}
              maxLength={120}
            />
            <Input
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder={t("资料链接（可选，https://...）")}
              aria-label={t("资料链接")}
              maxLength={500}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">{t("资料分类")}</span>
            {(
              [
                { key: "learning", label: "学习资料" },
                { key: "resource", label: "常用资源" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setCategory(item.key)}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  category === item.key
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-background text-muted-foreground hover:border-primary/30"
                }`}
              >
                {item.key === "learning" ? (
                  <BookOpen className="h-3 w-3" />
                ) : (
                  <Wrench className="h-3 w-3" />
                )}
                {t(item.label)}
              </button>
            ))}
          </div>
          <Textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={t("资料说明或学习笔记（可选）")}
            aria-label={t("资料说明或学习笔记")}
            rows={2}
            maxLength={2000}
            className="mt-3 text-sm"
          />
          <div className="mt-3 flex justify-end">
            <Button type="button" onClick={() => void handleAdd()} disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {t("保存到资料库")}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterOptions.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setFilter(option.key)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                filter === option.key
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:border-primary/30"
              }`}
            >
              {t(option.label)}
              <span className="tabular-nums opacity-70">{option.count}</span>
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("搜索资料标题或说明...")}
            aria-label={t("搜索资料")}
            className="h-9 pl-8 text-xs"
            maxLength={80}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {items.length === 0
            ? t("资料库还是空的，添加执行任务所需的学习资料或常用资源吧。")
            : t("还没有符合条件的资料")}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="flex flex-col rounded-2xl border border-white/60 bg-card/80 p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md dark:border-white/10"
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    item.category === "learning"
                      ? "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300"
                      : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                  }`}
                >
                  {item.category === "learning" ? (
                    <BookOpen className="h-3 w-3" />
                  ) : (
                    <Wrench className="h-3 w-3" />
                  )}
                  {item.category === "learning" ? t("学习资料") : t("常用资源")}
                </span>
                <button
                  type="button"
                  aria-label={t("删除资料")}
                  disabled={deletingId === item.id}
                  onClick={() => void handleDelete(item)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                >
                  {deletingId === item.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <h4 className="mt-2 text-sm font-bold leading-snug">{item.title}</h4>
              {item.content && (
                <p className="mt-1.5 flex-1 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                  {item.content}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                <span>{formatDate(item.createdAt, locale)}</span>
                {item.url ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-[190px] items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <Link2 className="h-3 w-3 shrink-0" />
                    <span className="truncate">{t("打开链接")}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
