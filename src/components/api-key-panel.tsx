"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/language-provider";

interface SavedKey {
  provider: string;
  hint: string;
  baseURL: string | null;
  model: string | null;
  enabled: boolean;
  updatedAt: string;
}

interface ProviderPreset {
  id: string;
  label: string;
  defaultBaseURL: string;
  defaultModel: string;
  helpUrl: string;
}

const PRESETS: ProviderPreset[] = [
  {
    id: "deepseek",
    label: "DeepSeek",
    defaultBaseURL: "https://api.deepseek.com",
    defaultModel: "deepseek-chat",
    helpUrl: "https://platform.deepseek.com/api_keys",
  },
  {
    id: "zhipu",
    label: "智谱 GLM",
    defaultBaseURL: "https://open.bigmodel.cn/api/paas/v4",
    defaultModel: "glm-4-flash",
    helpUrl: "https://open.bigmodel.cn/usercenter/apikeys",
  },
  {
    id: "qwen",
    label: "通义千问",
    defaultBaseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-plus",
    helpUrl: "https://bailian.console.aliyun.com/",
  },
  {
    id: "moonshot",
    label: "Kimi（Moonshot）",
    defaultBaseURL: "https://api.moonshot.cn/v1",
    defaultModel: "moonshot-v1-8k",
    helpUrl: "https://platform.moonshot.cn/console/api-keys",
  },
  {
    id: "doubao",
    label: "豆包（火山方舟）",
    defaultBaseURL: "https://ark.cn-beijing.volces.com/api/v3",
    defaultModel: "doubao-1-5-pro-32k-250115",
    helpUrl: "https://console.volcengine.com/ark",
  },
  {
    id: "custom",
    label: "自定义（OpenAI 兼容）",
    defaultBaseURL: "",
    defaultModel: "",
    helpUrl: "",
  },
];

const QUICK_REFERENCE = [
  { label: "智谱 GLM", host: "open.bigmodel.cn", model: "glm-4-flash", url: "https://open.bigmodel.cn/usercenter/apikeys" },
  { label: "DeepSeek", host: "platform.deepseek.com", model: "deepseek-chat", url: "https://platform.deepseek.com/api_keys" },
  { label: "通义千问", host: "dashscope.aliyuncs.com", model: "qwen-plus", url: "https://bailian.console.aliyun.com/" },
  { label: "Kimi", host: "api.moonshot.cn", model: "moonshot-v1-8k", url: "https://platform.moonshot.cn/console/api-keys" },
  { label: "豆包", host: "ark.cn-beijing.volces.com", model: "doubao-1-5-pro-32k", url: "https://console.volcengine.com/ark" },
];

const FAQ = [
  "返回 401：Key 无效、过期或复制不完整，请重新创建并完整粘贴。",
  "返回 429 或余额不足：到平台控制台检查额度与限流。",
  "提示模型不存在：确认模型名称与该账号已开通的模型一致。",
  "请求超时：检查 Base URL 是否为 OpenAI 兼容地址，或更换更小的模型。",
  "自定义服务：Base URL 通常以 /v1 结尾，模型名按平台文档填写。",
];

function presetById(id: string) {
  return PRESETS.find((item) => item.id === id) ?? PRESETS[0];
}

/**
 * BYOK（Bring Your Own Key）配置面板
 * 同时用于全局弹窗与工作台内嵌：服务商预设 + Base URL/模型 + Key 显隐 + 教程 + 速查 + FAQ。
 */
export function ApiKeyPanel({
  variant = "dialog",
  onSaved,
}: {
  variant?: "dialog" | "inline";
  onSaved?: () => void;
}) {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [error, setError] = useState("");
  const [keys, setKeys] = useState<SavedKey[]>([]);

  const [providerId, setProviderId] = useState("deepseek");
  const [apiKey, setApiKey] = useState("");
  const [baseURL, setBaseURL] = useState(PRESETS[0].defaultBaseURL);
  const [model, setModel] = useState(PRESETS[0].defaultModel);
  const [showKey, setShowKey] = useState(false);
  const [enabled, setEnabled] = useState(true);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  const applyProvider = useCallback(
    (nextId: string, savedKeys: SavedKey[]) => {
      const preset = presetById(nextId);
      const saved = savedKeys.find((item) => item.provider === nextId);
      setProviderId(nextId);
      setApiKey("");
      setShowKey(false);
      setTestResult(null);
      setBaseURL(saved?.baseURL || preset.defaultBaseURL);
      setModel(saved?.model || preset.defaultModel);
      setEnabled(saved?.enabled ?? true);
    },
    []
  );

  const loadKeys = useCallback(
    async (preferredProvider?: string) => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/keys");
        if (response.status === 401) {
          setUnauthenticated(true);
          setKeys([]);
          return;
        }
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || t("加载失败"));
        const nextKeys: SavedKey[] = Array.isArray(data.keys) ? data.keys : [];
        setUnauthenticated(false);
        setKeys(nextKeys);
        const target =
          preferredProvider && PRESETS.some((item) => item.id === preferredProvider)
            ? preferredProvider
            : nextKeys[0]?.provider ?? "deepseek";
        applyProvider(target, nextKeys);
      } catch (err) {
        setError(err instanceof Error ? err.message : t("加载失败"));
      } finally {
        setLoading(false);
      }
    },
    [applyProvider, t]
  );

  useEffect(() => {
    void loadKeys();
  }, [loadKeys]);

  const saved = keys.find((item) => item.provider === providerId) ?? null;
  const isCustom = providerId === "custom";

  /** 通知父级与同页其他面板刷新模型列表 */
  function notifySaved() {
    onSaved?.();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("api-key-updated"));
    }
  }

  function handleProviderChange(nextId: string) {
    applyProvider(nextId, keys);
  }

  async function handleToggle() {
    const next = !enabled;
    setEnabled(next);
    if (!saved) return;
    setToggling(true);
    try {
      const response = await fetch("/api/keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: providerId, enabled: next }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("切换失败"));
      setKeys((prev) =>
        prev.map((item) =>
          item.provider === providerId ? { ...item, enabled: next } : item
        )
      );
      toast.success(
        next ? t("已启用你的 Key") : t("已停用你的 Key，将回退服务器配置")
      );
      notifySaved();
    } catch (err) {
      setEnabled(!next);
      toast.error(err instanceof Error ? err.message : t("切换失败"));
    } finally {
      setToggling(false);
    }
  }

  async function handleSave() {
    if (!apiKey.trim() && !saved) {
      toast.error(t("请填写 API Key"));
      return;
    }
    if (isCustom && (!baseURL.trim() || !model.trim())) {
      toast.error(t("自定义服务必须填写 Base URL 与模型名称"));
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: providerId,
          apiKey: apiKey.trim(),
          baseURL: baseURL.trim(),
          model: model.trim(),
          enabled,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("保存失败"));
      toast.success(`${presetById(providerId).label} ${t("的 Key 已加密保存")}`);
      setApiKey("");
      await loadKeys(providerId);
      notifySaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("保存失败"));
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    if (!saved) {
      toast.error(t("请先保存 Key，再测试连接"));
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const response = await fetch("/api/keys/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: providerId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("测试失败"));
      if (data.ok) {
        setTestResult({
          ok: true,
          message: `${t("连接成功")} · ${data.model ?? model} · ${data.latencyMs}ms`,
        });
      } else {
        setTestResult({
          ok: false,
          message: data.error || t("调用失败，请检查 Key 或额度"),
        });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : t("测试失败"),
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleDelete() {
    if (!saved) return;
    setSaving(true);
    try {
      const response = await fetch(
        `/api/keys?provider=${encodeURIComponent(providerId)}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("删除失败"));
      toast.success(t("已删除该 Key，将回退服务器配置"));
      setTestResult(null);
      await loadKeys(providerId);
      notifySaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("删除失败"));
    } finally {
      setSaving(false);
    }
  }

  const enabledSwitch = (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={t("启用自带 API Key")}
      onClick={handleToggle}
      disabled={toggling}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        enabled ? "bg-primary" : "bg-muted-foreground/30"
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
          enabled ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );

  const saveButton = (
    <Button
      onClick={handleSave}
      disabled={saving || unauthenticated}
      className="w-full gap-2 bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:from-blue-700 hover:to-cyan-600"
    >
      {saving ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Sparkles className="h-4 w-4" />
      )}
      {t("保存并应用配置")}
    </Button>
  );

  return (
    <div className={variant === "dialog" ? "" : "space-y-3"}>
      {variant === "dialog" ? (
        <div className="sticky top-0 z-10 border-b bg-background/95 p-4 pr-12 backdrop-blur">
          <div className="space-y-1 text-left">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold leading-none tracking-tight">
                  {t("使用自己的 AI Key")}
                </h2>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {t("BYOK · 调用时优先使用你的密钥，不消耗服务器额度")}
                </p>
              </div>
              {enabledSwitch}
            </div>
            <p className="text-[10px] text-muted-foreground">
              {enabled ? t("已启用") : t("已停用")}
              {saved
                ? `${t(" · 当前平台已保存")} ${saved.hint}`
                : t(" · 当前平台尚未保存")}
            </p>
          </div>
        </div>
      ) : null}

      <div className="space-y-4 p-4">
        {variant === "inline" ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border bg-background p-3">
            <div>
              <p className="text-xs font-medium">{t("启用自带 Key")}</p>
              <p className="text-[10px] text-muted-foreground">
                {enabled ? t("已启用") : t("已停用")}
                {saved
                  ? `${t(" · 当前平台已保存")} ${saved.hint}`
                  : t(" · 当前平台尚未保存")}
              </p>
            </div>
            {enabledSwitch}
          </div>
        ) : null}
          {unauthenticated ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              {t("登录后才能保存 Key。你可以先阅读下方教程，登录后再回来配置。")}
            </div>
          ) : null}
          {error ? (
            <p className="flex items-center gap-1.5 text-xs text-destructive">
              <AlertCircle className="h-3.5 w-3.5" />
              {error}
            </p>
          ) : null}
          {loading ? (
            <p className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {t("正在读取已保存配置...")}
            </p>
          ) : null}

          {/* 服务商预设 */}
          <div className="space-y-1.5">
            <label htmlFor="byok-provider" className="text-xs font-medium">
              {t("服务商预设")}
            </label>
            <select
              id="byok-provider"
              value={providerId}
              onChange={(event) => handleProviderChange(event.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              {PRESETS.map((preset) => {
                const item = keys.find((key) => key.provider === preset.id);
                return (
                  <option key={preset.id} value={preset.id}>
                    {t(preset.label)}
                    {item ? ` (${t("已保存")} ${item.hint})` : ""}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Base URL 与模型 */}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <label htmlFor="byok-base-url" className="text-xs font-medium">
                {t("接口地址 Base URL")}
              </label>
              <Input
                id="byok-base-url"
                value={baseURL}
                onChange={(event) => setBaseURL(event.target.value)}
                placeholder="https://api.openai.com/v1"
                className="text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="byok-model" className="text-xs font-medium">
                {t("模型名称")}
              </label>
              <Input
                id="byok-model"
                value={model}
                onChange={(event) => setModel(event.target.value)}
                placeholder="gpt-4o-mini"
                className="text-xs"
              />
            </div>
          </div>

          {/* API Key */}
          <div className="space-y-1.5">
            <label htmlFor="byok-key" className="text-xs font-medium">
              API Key
            </label>
            <div className="relative">
              <Input
                id="byok-key"
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={
                  saved ? t("粘贴新 Key 可覆盖已保存的") : t("粘贴你的 API Key")
                }
                autoComplete="off"
                className="pr-9 text-xs"
              />
              <button
                type="button"
                aria-label={showKey ? t("隐藏 API Key") : t("显示 API Key")}
                onClick={() => setShowKey((value) => !value)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {saved ? (
              <p className="text-[10px] text-muted-foreground">
                {t("已保存：")}{saved.hint} · {saved.model || model} ·{" "}
                {t("留空保存会保留原 Key")}
              </p>
            ) : null}
          </div>

          {/* 配置教程 */}
          <details className="rounded-lg border bg-muted/20 p-3" open>
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium">
              <BookOpen className="h-3.5 w-3.5 text-primary" />
              {t("配置教程：如何获取并填写 API Key")}
            </summary>
            <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">1.</span>{" "}
                {t("打开任一服务商的开放平台，注册并登录（部分平台需要实名认证）。")}
              </p>
              <p>
                <span className="font-medium text-foreground">2.</span>{" "}
                {t("在控制台进入「API Keys / 密钥管理」，创建并复制新 Key。")}
              </p>
              <p>
                <span className="font-medium text-foreground">3.</span>{" "}
                {t("回到本页，选择服务商预设，粘贴 Key；自定义服务需同时填写 Base URL 与模型名。")}
              </p>
              <p>
                <span className="font-medium text-foreground">4.</span>{" "}
                {t("点击底部「保存并应用配置」，再点「测试连接」确认可用。")}
              </p>
            </div>
          </details>

          {/* 服务商速查 */}
          <div className="rounded-lg border">
            <p className="border-b bg-muted/40 px-3 py-2 text-xs font-medium">
              {t("服务商速查")}
            </p>
            <div className="divide-y">
              {QUICK_REFERENCE.map((item) => (
                <div key={item.label} className="grid grid-cols-[1fr_auto] gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium">{t(item.label)}</p>
                    <p className="truncate text-[10px] text-muted-foreground">{item.host}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-muted-foreground">{t("推荐模型")}</p>
                    <p className="text-[10px]">{item.model}</p>
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="col-span-2 inline-flex items-center gap-0.5 text-[10px] text-primary hover:underline"
                  >
                    {t("打开平台")}
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              ))}
            </div>
          </div>

          {/* 常见问题 */}
          <div className="rounded-lg border bg-muted/20 p-3">
            <p className="text-xs font-medium">{t("常见问题")}</p>
            <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted-foreground">
              {FAQ.map((item) => (
                <li key={item}>· {t(item)}</li>
              ))}
            </ul>
          </div>

          {/* 安全提示 */}
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <p className="flex items-center gap-1 font-medium">
              <ShieldCheck className="h-3.5 w-3.5" />
              {t("安全提示")}
            </p>
            <p className="mt-1">
              {t("Key 使用 AES-256-GCM 加密后保存在服务端，页面只显示后四位，接口不会返回明文。如果怀疑泄露，请先在平台控制台作废旧 Key，再在这里保存新 Key。")}
            </p>
          </div>

          {/* 已保存状态与操作 */}
          {saved ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border p-2.5 text-[11px]">
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t("已保存")} {saved.hint}
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-[11px]"
                onClick={handleTest}
                disabled={testing}
              >
                {testing ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
                {t("测试连接")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto h-7 px-2 text-[11px] text-destructive"
                onClick={handleDelete}
                disabled={saving}
              >
                <Trash2 className="mr-1 h-3 w-3" />
                {t("删除")}
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="w-full text-[11px]"
              onClick={handleTest}
              disabled
            >
              {t("保存后可测试连接")}
            </Button>
          )}

          {testResult ? (
            <p
              className={`flex items-start gap-1 text-[11px] ${
                testResult.ok ? "text-emerald-700" : "text-destructive"
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
              )}
              {testResult.message}
            </p>
          ) : null}

          {variant === "inline" ? saveButton : null}
        </div>

      {variant === "dialog" ? (
        <div className="sticky bottom-0 border-t bg-background/95 p-3 backdrop-blur">
          {saveButton}
        </div>
      ) : null}
    </div>
  );
}
