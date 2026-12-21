"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Wrench,
  Briefcase,
  Trash2,
  Eye,
  LogOut,
  Pencil,
  Check,
  X,
  Activity,
  Globe,
  Lock,
  ExternalLink,
  Heart,
  Bookmark,
  Camera,
  Loader2,
  Sparkles,
  GraduationCap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import { AvatarCropDialog } from "@/components/avatar-crop-dialog";
import { useLanguage } from "@/components/language-provider";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { AuditPanel } from "@/components/audit-panel";
import { ExportButtons } from "@/components/export-buttons";
import { TrustBadge, TrustPanel } from "@/components/trust-panel";
import { computeTrustReport } from "@/lib/trust";
import type { QualityReport, SourceRef } from "@/lib/agent/types";

const Markdown = dynamic(
  () => import("@/components/markdown").then((mod) => mod.Markdown),
  {
    ssr: false,
    loading: () => <div className="h-24 animate-pulse rounded-lg bg-muted/40" />,
  }
);

interface UserInfo {
  id: string;
  username: string;
  nickname: string | null;
  avatar?: string | null;
}

interface PlanItem {
  id: string;
  mode: string;
  painPoint: string;
  demand: string;
  idea: string;
  content: string;
  sources?: string | null;
  quality?: string | null;
  visibility: "public" | "private";
  createdAt: string;
  updatedAt: string;
}

function parsePlanJSON<T>(value: string | null | undefined): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function getPlanTrust(plan: PlanItem) {
  const sources = parsePlanJSON<SourceRef[]>(plan.sources) ?? [];
  const quality = parsePlanJSON<QualityReport>(plan.quality);
  return {
    sources,
    quality,
    report: computeTrustReport({ content: plan.content, sources, quality }),
  };
}

/** 点赞 / 收藏的评论 */
interface ReactionItem {
  id: string;
  content: string;
  createdAt: string;
  reactedAt: string;
  user: {
    id: string;
    username: string;
    nickname: string | null;
    avatar?: string | null;
  };
  plan: { id: string; mode: string; visibility: string };
  replyTo: string | null;
  likeCount: number;
  favoriteCount: number;
  liked: boolean;
  favorited: boolean;
}

/** 截取方案内容预览 */
function preview(content: string, len = 80) {
  const clean = content.replace(/[#>*`\-\n]/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > len ? clean.slice(0, len) + "..." : clean;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * 个人主页视图
 * 用户信息区 + Tab 方案管理 + 退出登录
 */
export function ProfileView({ initialUser }: { initialUser: UserInfo }) {
  const router = useRouter();
  const { t } = useLanguage();
  const [user, setUser] = useState<UserInfo>(initialUser);

  // 昵称编辑
  const [editing, setEditing] = useState(false);
  const [nicknameInput, setNicknameInput] = useState(initialUser.nickname ?? "");
  // 头像上传（选择图片后先裁剪编辑，再确认上传）
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropOpen, setCropOpen] = useState(false);

  // 方案列表
  const [toolPlans, setToolPlans] = useState<PlanItem[]>([]);
  const [businessPlans, setBusinessPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);

  // 点赞 / 收藏的评论
  const [likedComments, setLikedComments] = useState<ReactionItem[]>([]);
  const [favoriteComments, setFavoriteComments] = useState<ReactionItem[]>([]);
  const [reactionsLoading, setReactionsLoading] = useState(true);

  // 详情弹窗
  const [detailPlan, setDetailPlan] = useState<PlanItem | null>(null);
  // 正在切换公开状态的方案 ID
  const [visibilityUpdating, setVisibilityUpdating] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const [toolRes, bizRes] = await Promise.all([
        fetch("/api/plans?mode=tool"),
        fetch("/api/plans?mode=business"),
      ]);
      const toolData = await toolRes.json();
      const bizData = await bizRes.json();
      if (toolRes.ok) setToolPlans(toolData.plans);
      if (bizRes.ok) setBusinessPlans(bizData.plans);
    } catch {
      toast.error(t("方案加载失败"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const loadReactions = useCallback(async () => {
    setReactionsLoading(true);
    try {
      const [likeRes, favoriteRes] = await Promise.all([
        fetch("/api/profile/reactions?type=like"),
        fetch("/api/profile/reactions?type=favorite"),
      ]);
      const likeData = await likeRes.json();
      const favoriteData = await favoriteRes.json();
      if (likeRes.ok) setLikedComments(likeData.items);
      if (favoriteRes.ok) setFavoriteComments(favoriteData.items);
    } catch {
      toast.error(t("互动内容加载失败"));
    } finally {
      setReactionsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadReactions();
  }, [loadReactions]);

  /** 保存昵称 */
  async function handleSaveNickname() {
    const trimmed = nicknameInput.trim();
    if (trimmed.length > 20) {
      toast.error(t("昵称长度不能超过 20 位"));
      return;
    }
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || t("修改失败"));
        return;
      }
      setUser(data.user);
      setEditing(false);
      window.dispatchEvent(new Event("profile-updated"));
      toast.success(t("昵称已更新"));
    } catch {
      toast.error(t("网络异常，请重试"));
    }
  }

  /** 选择本地图片，打开裁剪编辑弹窗 */
  function handleAvatarSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error(t("请选择 JPG、PNG、WEBP 或 GIF 图片"));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error(t("图片不能超过 10MB"));
      return;
    }

    setCropFile(file);
    setCropOpen(true);
  }

  /** 上传裁剪后的头像，返回是否成功 */
  async function handleCropConfirm(blob: Blob): Promise<boolean> {
    setAvatarUploading(true);
    try {
      const form = new FormData();
      form.append("file", blob, "avatar.jpg");
      const res = await fetch("/api/auth/me/avatar", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || t("头像上传失败"));
        return false;
      }
      setUser((prev) => ({ ...prev, ...data.user }));
      window.dispatchEvent(new Event("profile-updated"));
      toast.success(t("头像已更新"));
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("头像处理失败"));
      return false;
    } finally {
      setAvatarUploading(false);
    }
  }

  /** 移除头像，恢复文字头像 */
  async function handleRemoveAvatar() {
    if (!user.avatar || avatarUploading) return;
    setAvatarUploading(true);
    try {
      const res = await fetch("/api/auth/me/avatar", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || t("移除头像失败"));
        return;
      }
      setUser((prev) => ({ ...prev, ...data.user }));
      window.dispatchEvent(new Event("profile-updated"));
      toast.success(t("已恢复默认文字头像"));
    } catch {
      toast.error(t("网络异常，请重试"));
    } finally {
      setAvatarUploading(false);
    }
  }

  /** 删除方案 */
  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/plans/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error(t("删除失败"));
        return;
      }
      setToolPlans((prev) => prev.filter((p) => p.id !== id));
      setBusinessPlans((prev) => prev.filter((p) => p.id !== id));
      toast.success(t("方案已删除"));
    } catch {
      toast.error(t("网络异常，请重试"));
    }
  }

  /** 切换方案公开 / 私有 */
  async function handleToggleVisibility(plan: PlanItem) {
    const next: PlanItem["visibility"] =
      plan.visibility === "public" ? "private" : "public";
    setVisibilityUpdating(plan.id);
    try {
      const res = await fetch(`/api/plans/${plan.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: next }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || t("设置失败"));
        return;
      }
      const patch = (prev: PlanItem[]) =>
        prev.map((p) => (p.id === plan.id ? { ...p, visibility: next } : p));
      setToolPlans(patch);
      setBusinessPlans(patch);
      if (detailPlan?.id === plan.id) {
        setDetailPlan((prev) => (prev ? { ...prev, visibility: next } : prev));
      }
      toast.success(
        next === "public"
          ? t("已设为公开，其他用户可在你的主页查看并评论")
          : t("已设为私有，仅你自己可见")
      );
    } catch {
      toast.error(t("网络异常，请重试"));
    } finally {
      setVisibilityUpdating(null);
    }
  }

  /** 退出登录 */
  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success(t("已退出登录"));
      router.push("/login");
      router.refresh();
    } catch {
      toast.error(t("退出失败，请重试"));
    }
  }

  /** 方案卡片 */
  function PlanCard({ plan }: { plan: PlanItem }) {
    const { sources, quality, report } = getPlanTrust(plan);
    const hasTrust = sources.length > 0 || quality !== null;
    return (
      <div className="flex flex-col rounded-xl border bg-card p-4 transition-shadow hover:shadow-md">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
              plan.mode === "tool"
                ? "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                : "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300"
            }`}
          >
            {plan.mode === "tool" ? (
              <Wrench className="h-3 w-3" />
            ) : (
              <Briefcase className="h-3 w-3" />
            )}
            {plan.mode === "tool" ? t("工具创新") : t("创业创新")}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
              plan.visibility === "public"
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {plan.visibility === "public" ? (
              <Globe className="h-3 w-3" />
            ) : (
              <Lock className="h-3 w-3" />
            )}
            {plan.visibility === "public" ? t("公开") : t("私有")}
          </span>
        </div>
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          {hasTrust ? (
            <TrustBadge score={report.score} level={report.level} />
          ) : null}
          <p className="text-xs text-muted-foreground">
            {t("更新于")} {formatTime(plan.updatedAt)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDetailPlan(plan)}
          className="mb-4 flex-1 text-left text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          {preview(plan.content)}
        </button>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            className="flex-1 gap-1"
            onClick={() => setDetailPlan(plan)}
          >
            <Eye className="h-3.5 w-3.5" />
            {t("查看详情")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="gap-1"
            disabled={visibilityUpdating === plan.id}
            onClick={() => handleToggleVisibility(plan)}
            title={
              plan.visibility === "public"
                ? t("设为私有（仅自己可见）")
                : t("设为公开（他人可在你的主页查看并评论）")
            }
            aria-label={
              plan.visibility === "public" ? t("设为私有") : t("设为公开")
            }
          >
            {plan.visibility === "public" ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <Globe className="h-3.5 w-3.5" />
            )}
            {visibilityUpdating === plan.id
              ? t("处理中")
              : plan.visibility === "public"
                ? t("设为私有")
                : t("设为公开")}
          </Button>
          <Button
            size="sm"
            variant="destructive"
            className="gap-1"
            onClick={() => {
              if (confirm(t("确定删除该方案吗？删除后不可恢复"))) {
                handleDelete(plan.id);
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t("删除")}
          </Button>
        </div>
      </div>
    );
  }

  function PlanList({ plans }: { plans: PlanItem[] }) {
    if (loading) {
      return (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {t("加载中...")}
        </p>
      );
    }
    if (plans.length === 0) {
      return (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {t("暂无方案，快去生成你的第一个创意雏形吧")}
        </p>
      );
    }
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {plans.map((plan) => (
          <PlanCard key={plan.id} plan={plan} />
        ))}
      </div>
    );
  }

  function ReactionList({
    items,
    type,
  }: {
    items: ReactionItem[];
    type: "like" | "favorite";
  }) {
    if (reactionsLoading) {
      return (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {t("加载中...")}
        </p>
      );
    }
    if (items.length === 0) {
      return (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {type === "like"
            ? t("还没有点赞过评论，去社区看看大家的分享吧")
            : t("还没有收藏过评论，看到有用的内容可以点收藏")}
        </p>
      );
    }
    return (
      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.id} className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Link
                href={`/users/${item.user.id}`}
                className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary"
              >
                <UserAvatar
                  user={item.user}
                  className="h-5 w-5"
                  fallbackClassName="text-[10px]"
                />
                {item.user.nickname || item.user.username}
              </Link>
              <span>{type === "like" ? t("点赞了评论") : t("收藏了评论")}</span>
              <span>·</span>
              <span>{formatTime(item.reactedAt)}</span>
            </div>
            {item.replyTo && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("回复 @")}{item.replyTo}
              </p>
            )}
            <p className="mt-2 whitespace-pre-wrap text-sm">{item.content}</p>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <Link
                href={`/plans/${item.plan.id}#comments`}
                className="text-primary hover:underline"
              >
                {t("来自：")}
                {item.plan.mode === "tool" ? t("工具创新") : t("创业创新")}
                {t("方案")}
              </Link>
              <span className="inline-flex items-center gap-1">
                <Heart className="h-3 w-3" />
                {item.likeCount}
              </span>
              <span className="inline-flex items-center gap-1">
                <Bookmark className="h-3 w-3" />
                {item.favoriteCount}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-32 lg:pt-24">
      {/* 用户信息区 */}
      <div className="mb-8 flex flex-col items-center rounded-2xl border bg-card/70 p-8 backdrop-blur">
        <div className="relative">
          <UserAvatar
            user={user}
            className="h-24 w-24 text-3xl"
            fallbackClassName="bg-gradient-to-br from-blue-600 to-cyan-500 text-3xl font-bold"
          />
          {avatarUploading && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-white">
              <Loader2 className="h-6 w-6 animate-spin" />
            </span>
          )}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 text-xs"
            onClick={() => avatarInputRef.current?.click()}
            disabled={avatarUploading}
          >
            {avatarUploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Camera className="h-3.5 w-3.5" />
            )}
            {avatarUploading ? t("上传中...") : t("更换头像")}
          </Button>
          {user.avatar && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-muted-foreground"
              onClick={handleRemoveAvatar}
              disabled={avatarUploading}
            >
              {t("移除头像")}
            </Button>
          )}
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            aria-label={t("选择头像图片")}
            onChange={handleAvatarSelect}
          />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("支持 JPG / PNG / WEBP / GIF 本地上传，选择后可拖动裁剪、缩放与旋转")}
        </p>

        {/* 昵称 / 账号 */}
        <div className="mt-3 flex items-center gap-2">
          {editing ? (
            <div className="flex items-center gap-2">
              <Input
                value={nicknameInput}
                onChange={(e) => setNicknameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleSaveNickname();
                  } else if (e.key === "Escape") {
                    setEditing(false);
                    setNicknameInput(user.nickname ?? "");
                  }
                }}
                placeholder={t("输入昵称")}
                aria-label={t("昵称输入框")}
                maxLength={20}
                className="h-9 w-40"
                autoFocus
              />
              <Button size="icon" variant="ghost" aria-label={t("保存昵称")} onClick={handleSaveNickname}>
                <Check className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t("取消修改昵称")}
                onClick={() => {
                  setEditing(false);
                  setNicknameInput(user.nickname ?? "");
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <button
              onClick={() => {
                setNicknameInput(user.nickname ?? "");
                setEditing(true);
              }}
              aria-label={t("编辑昵称")}
              title={t("点击修改昵称")}
              className="group flex items-center gap-1.5 rounded-md px-2 py-1 text-xl font-bold transition-colors hover:bg-muted/60"
            >
              {user.nickname || t("点击设置昵称")}
              <Pencil className="h-4 w-4 text-muted-foreground opacity-70 transition-opacity group-hover:opacity-100" />
            </button>
          )}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("账号：")}
          {user.username}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link
            href={`/users/${user.id}`}
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            <ExternalLink className="h-4 w-4" />
            {t("查看我的公开主页")}
          </Link>
          <Link
            href="/courses"
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            <GraduationCap className="h-4 w-4" />
            {t("课程与导师空间")}
          </Link>
        </div>
      </div>

      {/* 方案 Tab 分区 */}
      <Tabs defaultValue="tool">
        <TabsList className="mb-6 grid w-full max-w-3xl grid-cols-5">
          <TabsTrigger value="tool" className="gap-1 text-xs sm:text-sm">
            <Wrench className="h-4 w-4" />
            {t("工具创新")}
          </TabsTrigger>
          <TabsTrigger value="business" className="gap-1 text-xs sm:text-sm">
            <Briefcase className="h-4 w-4" />
            {t("创业创新")}
          </TabsTrigger>
          <TabsTrigger value="likes" className="gap-1 text-xs sm:text-sm">
            <Heart className="h-4 w-4" />
            {t("点赞")}
          </TabsTrigger>
          <TabsTrigger value="favorites" className="gap-1 text-xs sm:text-sm">
            <Bookmark className="h-4 w-4" />
            {t("收藏")}
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-1 text-xs sm:text-sm">
            <Activity className="h-4 w-4" />
            {t("AI 审计")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="tool">
          <PlanList plans={toolPlans} />
        </TabsContent>
        <TabsContent value="business">
          <PlanList plans={businessPlans} />
        </TabsContent>
        <TabsContent value="likes">
          <ReactionList items={likedComments} type="like" />
        </TabsContent>
        <TabsContent value="favorites">
          <ReactionList items={favoriteComments} type="favorite" />
        </TabsContent>
        <TabsContent value="audit">
          <div className="rounded-2xl border bg-card/70 p-5 backdrop-blur">
            <AuditPanel />
          </div>
        </TabsContent>
      </Tabs>

      {/* 详情弹窗 */}
      <Dialog
        open={!!detailPlan}
        onOpenChange={(open) => !open && setDetailPlan(null)}
      >
        <DialogContent className="max-h-[80vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {detailPlan?.mode === "tool"
                ? t("工具创新方案")
                : t("创业创新方案")}
            </DialogTitle>
            <DialogDescription>
              {t("生成于")} {detailPlan && formatTime(detailPlan.createdAt)}
            </DialogDescription>
          </DialogHeader>
          {detailPlan && (() => {
            const { sources, quality, report } = getPlanTrust(detailPlan);
            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5">
                  <Link
                    href={`${
                      detailPlan.mode === "tool" ? "/tool" : "/business"
                    }?plan=${detailPlan.id}`}
                    className="btn-shine inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 px-4 text-sm font-semibold text-white shadow-lg shadow-cyan-500/25 hover:from-blue-700 hover:via-sky-600 hover:to-cyan-600"
                  >
                    <Sparkles className="h-4 w-4" />
                    {t("继续迭代此方案")}
                  </Link>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/plans/${detailPlan.id}`}
                      className="text-sm text-primary hover:underline"
                    >
                      {t("打开独立详情页")}
                    </Link>
                    <ExportButtons
                      content={detailPlan.content}
                      title={
                        detailPlan.mode === "tool"
                          ? t("工具创新方案")
                          : t("创业创新方案")
                      }
                    />
                  </div>
                </div>
                <div className="grid gap-2 rounded-lg bg-muted/50 p-3 text-sm">
                  <p>
                    <span className="font-semibold">{t("痛点")}：</span>
                    {detailPlan.painPoint || t("未填写")}
                  </p>
                  <p>
                    <span className="font-semibold">{t("需求")}：</span>
                    {detailPlan.demand || t("未填写")}
                  </p>
                  <p>
                    <span className="font-semibold">{t("奇思妙想")}：</span>
                    {detailPlan.idea || t("未填写")}
                  </p>
                </div>
                <TrustPanel
                  content={detailPlan.content}
                  sources={sources}
                  quality={quality}
                  sourcesHref={`/plans/${detailPlan.id}#sources`}
                />
                <Markdown content={detailPlan.content} />
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* 头像裁剪编辑弹窗 */}
      <AvatarCropDialog
        open={cropOpen}
        file={cropFile}
        uploading={avatarUploading}
        onOpenChange={(open) => {
          setCropOpen(open);
          if (!open) setCropFile(null);
        }}
        onConfirm={async (blob) => {
          const ok = await handleCropConfirm(blob);
          if (ok) {
            setCropOpen(false);
            setCropFile(null);
          }
          return ok;
        }}
      />

      {/* 退出登录 */}
      <div className="mt-12 flex justify-center">
        <Button
          variant="outline"
          onClick={handleLogout}
          className="gap-2 text-destructive"
        >
          <LogOut className="h-4 w-4" />
          {t("退出登录")}
        </Button>
      </div>
    </div>
  );
}
