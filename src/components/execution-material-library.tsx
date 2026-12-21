"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  BookOpen,
  ExternalLink,
  FileImage,
  FilePlus2,
  FileText,
  FileUp,
  Globe,
  Image as ImageIcon,
  Library,
  Link2,
  Loader2,
  Search,
  Trash2,
  UploadCloud,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/language-provider";
import {
  BUILT_IN_MATERIALS,
  type BuiltInMaterial,
} from "@/lib/execution/library";
import type {
  BuiltInMaterialKind,
  ExecutionMaterialCategory,
  ExecutionMaterialView,
} from "@/lib/execution/shared";

const UPLOAD_ACCEPT =
  ".pdf,.docx,.txt,.md,.markdown,.csv,.json,image/png,image/jpeg,image/webp,image/gif";

const BUILTIN_KIND_META: Record<
  BuiltInMaterialKind,
  { label: string; icon: typeof FileText; badge: string }
> = {
  image: {
    label: "图片",
    icon: ImageIcon,
    badge:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  },
  pdf: {
    label: "PDF",
    icon: FileText,
    badge: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
  },
  doc: {
    label: "文档",
    icon: FileText,
    badge: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  },
  link: {
    label: "网页链接",
    icon: Globe,
    badge:
      "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  },
};

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(value: string, locale: string) {
  return new Date(value).toLocaleDateString(locale, {
    month: "2-digit",
    day: "2-digit",
  });
}

function fileKindLabel(kind: string): string {
  if (kind === "pdf") return "PDF";
  if (kind === "docx") return "Word 文档";
  if (kind === "image") return "图片";
  return "文本";
}

/** 工作区资料库：内置图片 / PDF / 文档 / 网页链接 + 用户上传文件与自定义资料 */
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
  const [view, setView] = useState<"builtin" | "mine">("builtin");
  const [builtinQuery, setBuiltinQuery] = useState("");
  const [builtinKind, setBuiltinKind] = useState<"all" | BuiltInMaterialKind>("all");

  // 上传文件
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadCategory, setUploadCategory] =
    useState<ExecutionMaterialCategory>("learning");
  const [uploadDescription, setUploadDescription] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  // 手动添加链接或笔记
  const [linkTitle, setLinkTitle] = useState("");
  const [linkCategory, setLinkCategory] =
    useState<ExecutionMaterialCategory>("learning");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkContent, setLinkContent] = useState("");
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

  const filteredBuiltin = useMemo(() => {
    const keyword = builtinQuery.trim().toLowerCase();
    return BUILT_IN_MATERIALS.filter((item) => {
      if (builtinKind !== "all" && item.kind !== builtinKind) return false;
      if (!keyword) return true;
      return [item.title, item.description, item.content, item.keywords.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(keyword);
    });
  }, [builtinKind, builtinQuery]);

  const filteredMine = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== "all" && item.category !== filter) return false;
      if (!keyword) return true;
      return (
        item.title.toLowerCase().includes(keyword) ||
        item.content.toLowerCase().includes(keyword) ||
        (item.file?.fileName ?? "").toLowerCase().includes(keyword)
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

  function pickFile(next: File | null) {
    if (!next) return;
    if (next.size > 8 * 1024 * 1024) {
      toast.error(t("文件不能超过 8MB"));
      return;
    }
    setUploadFile(next);
    if (!uploadTitle) {
      setUploadTitle(next.name.replace(/\.[^.]+$/, "").slice(0, 120));
    }
  }

  async function handleFileUpload() {
    if (!uploadFile) {
      toast.error(t("请选择要上传的资料文件"));
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", uploadFile);
      form.append("title", uploadTitle.trim());
      form.append("description", uploadDescription.trim());
      form.append("category", uploadCategory);
      const response = await fetch(
        `/api/execution/workspaces/${workspaceId}/materials/upload`,
        { method: "POST", body: form }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || t("上传资料失败"));
      const material = data.material as ExecutionMaterialView;
      commit([material, ...items]);
      setUploadFile(null);
      setUploadTitle("");
      setUploadDescription("");
      toast.success(t("资料已上传到工作区"));
      if (data.warning) toast.warning(String(data.warning));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("上传资料失败"));
    } finally {
      setUploading(false);
    }
  }

  async function handleAddLink() {
    if (!linkTitle.trim()) {
      toast.error(t("请输入资料标题"));
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/execution/workspaces/${workspaceId}/materials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: linkTitle.trim(),
          category: linkCategory,
          url: linkUrl.trim(),
          content: linkContent.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || t("保存资料失败"));
      const material = data.material as ExecutionMaterialView;
      commit([material, ...items]);
      setLinkTitle("");
      setLinkUrl("");
      setLinkContent("");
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

  const builtinKindOptions: { key: "all" | BuiltInMaterialKind; label: string }[] = [
    { key: "all", label: "全部" },
    { key: "image", label: "图片" },
    { key: "pdf", label: "PDF" },
    { key: "doc", label: "文档" },
    { key: "link", label: "网页链接" },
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
                {BUILT_IN_MATERIALS.length + items.length}
              </span>
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {t("包含图片、PDF、文档与网页链接等内置资料，支持直接查阅；也可以上传自己的文件或添加链接笔记。")}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            { label: "全部资料", value: BUILT_IN_MATERIALS.length + items.length },
            { label: "内置资料", value: BUILT_IN_MATERIALS.length },
            { label: "我的资料", value: items.length },
          ].map((metric) => (
            <div key={metric.label} className="rounded-xl border bg-card/80 p-2.5 text-center">
              <p className="text-lg font-black tabular-nums text-primary">{metric.value}</p>
              <p className="text-[10px] text-muted-foreground">{t(metric.label)}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border bg-card/75 p-1">
          <button
            type="button"
            onClick={() => setView("builtin")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              view === "builtin"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            {t("内置资料")}
            <span className="rounded-full bg-background/20 px-1.5 text-[10px] tabular-nums">
              {BUILT_IN_MATERIALS.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setView("mine")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              view === "mine"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            {t("我的资料")}
            <span className="rounded-full bg-background/20 px-1.5 text-[10px] tabular-nums">
              {items.length}
            </span>
          </button>
        </div>
      </div>

      {view === "builtin" ? (
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {builtinKindOptions.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setBuiltinKind(option.key)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    builtinKind === option.key
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground hover:border-primary/30"
                  }`}
                >
                  {t(option.label)}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={builtinQuery}
                onChange={(event) => setBuiltinQuery(event.target.value)}
                placeholder={t("搜索内置资料...")}
                aria-label={t("搜索内置资料")}
                className="h-9 pl-8 text-xs"
                maxLength={80}
              />
            </div>
          </div>

          {filteredBuiltin.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {t("没有找到匹配的内置资料")}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredBuiltin.map((item) => (
                <BuiltInMaterialCard key={item.id} item={item} t={t} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-2">
            {/* 上传文件 */}
            <div className="rounded-2xl border bg-card/85 p-4 shadow-sm">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <FileUp className="h-4 w-4 text-primary" />
                {t("上传文件到资料库")}
              </p>
              <label
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  pickFile(event.dataTransfer.files?.[0] ?? null);
                }}
                className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
                  dragging ? "border-primary bg-primary/5" : "hover:border-primary/60"
                }`}
              >
                <UploadCloud className="h-6 w-6 text-primary/70" />
                <p className="mt-1.5 text-xs font-medium">
                  {uploadFile
                    ? `${uploadFile.name}（${formatSize(uploadFile.size)}）`
                    : t("拖拽文件到这里，或点击选择")}
                </p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {t("支持 PDF / Word / TXT / Markdown / CSV / JSON / 图片，单文件不超过 8MB")}
                </p>
                <input
                  type="file"
                  accept={UPLOAD_ACCEPT}
                  className="hidden"
                  aria-label={t("选择要上传的资料文件")}
                  onChange={(event) => {
                    pickFile(event.target.files?.[0] ?? null);
                    event.target.value = "";
                  }}
                />
              </label>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                <Input
                  value={uploadTitle}
                  onChange={(event) => setUploadTitle(event.target.value)}
                  placeholder={t("文件标题（可选，默认取文件名）")}
                  aria-label={t("文件标题")}
                  maxLength={120}
                  className="text-xs"
                />
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { key: "learning", label: "学习资料" },
                      { key: "resource", label: "常用资源" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setUploadCategory(item.key)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        uploadCategory === item.key
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground"
                      }`}
                    >
                      {t(item.label)}
                    </button>
                  ))}
                </div>
              </div>
              <Textarea
                value={uploadDescription}
                onChange={(event) => setUploadDescription(event.target.value)}
                placeholder={t("补充说明或学习笔记（可选）")}
                aria-label={t("文件说明")}
                rows={2}
                maxLength={2000}
                className="mt-2 text-xs"
              />
              <div className="mt-2.5 flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleFileUpload()}
                  disabled={!uploadFile || uploading}
                >
                  {uploading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  {uploading ? t("上传解析中...") : t("上传文件到资料库")}
                </Button>
              </div>
            </div>

            {/* 添加链接或笔记 */}
            <div className="rounded-2xl border bg-card/85 p-4 shadow-sm">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <FilePlus2 className="h-4 w-4 text-primary" />
                {t("添加链接或笔记")}
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Input
                  value={linkTitle}
                  onChange={(event) => setLinkTitle(event.target.value)}
                  placeholder={t("资料标题")}
                  aria-label={t("资料标题")}
                  maxLength={120}
                  className="text-xs"
                />
                <Input
                  value={linkUrl}
                  onChange={(event) => setLinkUrl(event.target.value)}
                  placeholder={t("资料链接（可选，https://...）")}
                  aria-label={t("资料链接")}
                  maxLength={500}
                  className="text-xs"
                />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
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
                    onClick={() => setLinkCategory(item.key)}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      linkCategory === item.key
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
                value={linkContent}
                onChange={(event) => setLinkContent(event.target.value)}
                placeholder={t("资料说明或学习笔记（可选）")}
                aria-label={t("资料说明或学习笔记")}
                rows={2}
                maxLength={2000}
                className="mt-2 text-xs"
              />
              <div className="mt-2.5 flex justify-end">
                <Button type="button" size="sm" onClick={() => void handleAddLink()} disabled={saving}>
                  {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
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

          {filteredMine.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {items.length === 0
                ? t("资料库还是空的，上传文件或添加链接笔记吧。")
                : t("还没有符合条件的资料")}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredMine.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col rounded-2xl border border-white/60 bg-card/80 p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md dark:border-white/10"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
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
                      {item.file && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {item.file.kind === "image" ? (
                            <FileImage className="h-3 w-3" />
                          ) : (
                            <FileText className="h-3 w-3" />
                          )}
                          {t(fileKindLabel(item.file.kind))} · {formatSize(item.file.size)}
                        </span>
                      )}
                    </div>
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

                  {item.file?.kind === "image" && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.file.url}
                      alt={item.title}
                      className="mt-3 max-h-40 w-full rounded-xl border object-cover"
                    />
                  )}

                  <h4 className="mt-2 text-sm font-bold leading-snug">{item.title}</h4>
                  {item.file && (
                    <p className="mt-1 truncate text-[10px] text-muted-foreground">
                      {item.file.fileName}
                    </p>
                  )}
                  {item.content && (
                    <p className="mt-1.5 flex-1 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                      {item.content}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                    <span>{formatDate(item.createdAt, locale)}</span>
                    <div className="flex items-center gap-3">
                      {item.file ? (
                        <a
                          href={item.file.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          <Link2 className="h-3 w-3" />
                          {t("打开文件")}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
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
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BuiltInMaterialCard({
  item,
  t,
}: {
  item: BuiltInMaterial;
  t: (text: string, vars?: Record<string, string | number>) => string;
}) {
  const meta = BUILTIN_KIND_META[item.kind];
  const Icon = meta.icon;
  return (
    <article className="flex flex-col rounded-2xl border border-white/60 bg-card/80 p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md dark:border-white/10">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}
          >
            <Icon className="h-3 w-3" />
            {t(meta.label)}
          </span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            {t("内置资料")}
          </span>
          <span className="rounded-full bg-background/80 px-2 py-0.5 text-[10px] text-muted-foreground">
            {item.category === "learning" ? t("学习资料") : t("常用资源")}
          </span>
        </div>
      </div>

      {item.kind === "image" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.url}
          alt={item.title}
          className="mt-3 h-32 w-full rounded-xl border object-cover"
        />
      )}

      <h4 className="mt-2.5 text-sm font-bold leading-snug">{item.title}</h4>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        {item.description}
      </p>
      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground/80">
        {item.content}
      </p>

      <div className="mt-2.5 flex flex-wrap gap-1">
        {item.keywords.slice(0, 3).map((keyword) => (
          <span
            key={keyword}
            className="rounded-full border border-border/60 bg-background/70 px-1.5 py-0.5 text-[9px] text-muted-foreground"
          >
            {keyword}
          </span>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5">
        <span className="text-[10px] text-muted-foreground">
          {t("可用于任务执行与学习参考")}
        </span>
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          {t("打开资料")}
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </article>
  );
}
