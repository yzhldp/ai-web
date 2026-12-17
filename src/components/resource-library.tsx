"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  BookOpen,
  Database,
  FileImage,
  FileText,
  FileUp,
  Library,
  Loader2,
  Search,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/components/language-provider";

interface ResourceItem {
  id: string;
  title: string;
  description: string;
  kind: string;
  mimeType: string;
  fileName: string;
  size: number;
  preview: string;
  textChars: number;
  chunks: number;
  createdAt: string;
}

interface KnowledgeStats {
  documents: number;
  chunks: number;
  categories: string[];
  docs: { id: string; title: string; category: string; tags: string[]; chunks: number }[];
}

const KIND_LABELS: Record<string, string> = {
  pdf: "PDF",
  docx: "Word 文档",
  text: "文本",
  image: "图片",
};

const KIND_ICONS: Record<string, typeof FileText> = {
  pdf: FileText,
  docx: FileText,
  text: FileText,
  image: FileImage,
};

const ACCEPT =
  ".pdf,.docx,.txt,.md,.markdown,.csv,.json,image/png,image/jpeg,image/webp,image/gif";

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * 可视化资源库
 * 管理用户上传的 PDF / 文档 / 图片，并展示内置知识库；
 * 上传后自动抽取文本切块，AI 生成时与内置知识库一起召回。
 */
export function ResourceLibrary() {
  const { t } = useLanguage();
  const [items, setItems] = useState<ResourceItem[]>([]);
  const [stats, setStats] = useState<KnowledgeStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [resourceResponse, knowledgeResponse] = await Promise.all([
        fetch("/api/resources"),
        fetch("/api/knowledge"),
      ]);
      const resourceData = await resourceResponse.json();
      if (!resourceResponse.ok) {
        throw new Error(resourceData.error || t("资源库加载失败"));
      }
      setItems(Array.isArray(resourceData.items) ? resourceData.items : []);
      if (knowledgeResponse.ok) {
        setStats(await knowledgeResponse.json());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("资源库加载失败"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return items.filter((item) => {
      if (kind !== "all" && item.kind !== kind) return false;
      if (!keyword) return true;
      return (
        item.title.toLowerCase().includes(keyword) ||
        item.description.toLowerCase().includes(keyword) ||
        item.preview.toLowerCase().includes(keyword)
      );
    });
  }, [items, kind, query]);

  async function handleUpload() {
    if (!file) {
      toast.error(t("请选择要上传的文件"));
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("title", title);
      form.append("description", description);
      const response = await fetch("/api/resources", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("上传失败"));
      toast.success(
        `${t("已保存")}「${data.resource?.title ?? file.name}」，${t("生成")} ${data.chunks} ${t("个检索切块")}`
      );
      if (data.warning) toast.warning(data.warning);
      setFile(null);
      setTitle("");
      setDescription("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("上传失败"));
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(item: ResourceItem) {
    if (!window.confirm(`${t("确定删除")}「${item.title}」${t("吗？删除后 AI 将不再检索该资源。")}`)) {
      return;
    }
    try {
      const response = await fetch(`/api/resources/${item.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("删除失败"));
      toast.success(t("资源已删除"));
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("删除失败"));
    }
  }

  function pickFile(next: File | null) {
    if (!next) return;
    if (next.size > 8 * 1024 * 1024) {
      toast.error(t("文件不能超过 8MB"));
      return;
    }
    setFile(next);
    if (!title) setTitle(next.name.replace(/\.[^.]+$/, "").slice(0, 120));
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border bg-gradient-to-br from-sky-50 to-card p-5 dark:from-sky-950/50 dark:to-card sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white">
            <Library className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold sm:text-2xl">{t("可视化资源库")}</h1>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {t("上传 PDF、Word、文本或图片，系统会自动抽取文字并切块。AI 生成方案时会同时检索你的资源与内置知识库，并在「依据」中标注来源。")}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            { label: "我的资源", value: items.length },
            { label: "内置文档", value: stats?.documents ?? 0 },
            { label: "可检索切块", value: stats?.chunks ?? 0 },
          ].map((metric) => (
            <div key={metric.label} className="rounded-lg border bg-card/80 p-3 text-center">
              <p className="text-lg font-bold text-primary">{metric.value}</p>
              <p className="text-[11px] text-muted-foreground">{t(metric.label)}</p>
            </div>
          ))}
        </div>
      </div>

      <Tabs defaultValue="mine">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="mine">{t("我的资源")}</TabsTrigger>
          <TabsTrigger value="builtin">
            <Database className="mr-1 h-3.5 w-3.5" />
            {t("内置知识库")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="mine" className="mt-4 space-y-4">
          <div className="rounded-2xl border bg-card p-4 sm:p-5">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <FileUp className="h-4 w-4 text-primary" />
              {t("上传资源")}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Input
                placeholder={t("资源标题（可选，默认取文件名）")}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                aria-label={t("资源标题")}
              />
              <Input
                placeholder={t("补充描述（图片建议填写内容说明）")}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                aria-label={t("资源描述")}
              />
            </div>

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
              className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                dragging ? "border-primary bg-primary/5" : "hover:border-primary/60"
              }`}
            >
              <UploadCloud className="h-7 w-7 text-primary/70" />
              <p className="mt-2 text-sm font-medium">
                {file ? file.name : t("拖拽文件到这里，或点击选择")}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {t("支持 PDF / DOCX / TXT / Markdown / CSV / JSON / PNG / JPG / WEBP / GIF，单文件不超过 8MB")}
              </p>
              <input
                type="file"
                accept={ACCEPT}
                className="hidden"
                onChange={(event) => {
                  pickFile(event.target.files?.[0] ?? null);
                  event.target.value = "";
                }}
              />
            </label>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button onClick={handleUpload} disabled={!file || uploading} className="gap-1">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
                {uploading ? t("解析并保存中...") : t("上传并加入资源库")}
              </Button>
              {file ? (
                <span className="text-[11px] text-muted-foreground">
                  {t("已选择：")}{file.name}（{formatSize(file.size)}）
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("搜索标题、描述或内容...")}
                aria-label={t("搜索我的资源")}
                className="pl-9"
              />
            </div>
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value)}
              aria-label={t("按资源类型筛选")}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20 sm:w-40"
            >
              <option value="all">{t("全部类型")}</option>
              <option value="pdf">PDF</option>
              <option value="docx">{t("Word 文档")}</option>
              <option value="text">{t("文本")}</option>
              <option value="image">{t("图片")}</option>
            </select>
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t("正在加载资源库...")}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              {items.length === 0
                ? t("资源库还是空的，上传第一份 PDF、文档或图片吧")
                : t("没有匹配的资源，换个关键词或类型试试")}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filtered.map((item) => {
                const Icon = KIND_ICONS[item.kind] ?? FileText;
                return (
                  <article key={item.id} className="flex flex-col rounded-xl border bg-card p-4">
                    <div className="flex items-start gap-2">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-semibold" title={item.title}>
                          {item.title}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {t(KIND_LABELS[item.kind] ?? item.kind)} · {formatSize(item.size)} ·{" "}
                          {item.textChars} {t("字")} · {item.chunks} {t("个切块")}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`${t("删除")} ${item.title}`}
                        onClick={() => handleDelete(item)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>

                    {item.kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/resources/${item.id}/file`}
                        alt={item.title}
                        className="mt-3 max-h-40 w-full rounded-lg border object-cover"
                      />
                    ) : null}

                    <p className="mt-2 line-clamp-3 flex-1 text-xs leading-relaxed text-muted-foreground">
                      {item.description || item.preview || t("暂无文本预览")}
                    </p>

                    <div className="mt-3 flex items-center justify-between border-t pt-2 text-[11px]">
                      <span className="text-muted-foreground">
                        {new Date(item.createdAt).toLocaleDateString("zh-CN")}
                      </span>
                      <a
                        href={`/api/resources/${item.id}/file`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline"
                      >
                        {t("预览 / 下载")}
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="builtin" className="mt-4">
          <div className="rounded-2xl border bg-card p-4 sm:p-5">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <BookOpen className="h-4 w-4 text-primary" />
              {t("内置领域知识库")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("随服务端打包，无需外部向量库；AI 生成时默认检索，共")}{" "}
              {stats?.documents ?? 0} {t("篇文档、")}
              {stats?.chunks ?? 0} {t("个切块。")}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {stats?.docs.map((doc) => (
                <div key={doc.id} className="rounded-lg border bg-muted/20 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-medium">{doc.title}</h3>
                    <span className="shrink-0 rounded-full bg-background px-2 py-0.5 text-[10px] text-muted-foreground">
                      {doc.chunks} {t("切块")}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {doc.category} · {doc.tags.join(" / ")}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
