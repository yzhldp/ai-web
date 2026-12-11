"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface SavedKey {
  provider: string;
  hint: string;
  updatedAt: string;
}

interface ProviderItem {
  id: string;
  label: string;
  model: string;
  helpUrl: string;
  keyPlaceholder: string;
}

const PROVIDERS: ProviderItem[] = [
  {
    id: "deepseek",
    label: "DeepSeek",
    model: "deepseek-chat",
    helpUrl: "https://platform.deepseek.com/api_keys",
    keyPlaceholder: "sk-...",
  },
  {
    id: "zhipu",
    label: "智谱 GLM",
    model: "glm-4-flash",
    helpUrl: "https://open.bigmodel.cn/usercenter/apikeys",
    keyPlaceholder: "xxxxxxxx.xxxxxxxx",
  },
  {
    id: "qwen",
    label: "通义千问",
    model: "qwen-plus",
    helpUrl: "https://bailian.console.aliyun.com/",
    keyPlaceholder: "sk-...",
  },
  {
    id: "moonshot",
    label: "Kimi（Moonshot）",
    model: "moonshot-v1-8k",
    helpUrl: "https://platform.moonshot.cn/console/api-keys",
    keyPlaceholder: "sk-...",
  },
  {
    id: "doubao",
    label: "豆包（火山方舟）",
    model: "doubao-1-5-pro-32k",
    helpUrl: "https://console.volcengine.com/ark",
    keyPlaceholder: "粘贴方舟 API Key",
  },
];

/**
 * 全局 API Key 配置入口
 * 固定在左下角，登录、首页、工作台、资源库等所有页面均可见。
 */
export function GlobalApiKeyButton() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [error, setError] = useState("");
  const [keys, setKeys] = useState<SavedKey[]>([]);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<Record<string, "save" | "test" | "delete" | null>>({});
  const [testResult, setTestResult] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});

  const loadKeys = useCallback(async () => {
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
      if (!response.ok) throw new Error(data.error || "加载失败");
      setUnauthenticated(false);
      setKeys(Array.isArray(data.keys) ? data.keys : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void loadKeys();
  }, [open, loadKeys]);

  const savedMap = new Map(keys.map((item) => [item.provider, item]));

  async function handleSave(provider: ProviderItem) {
    const apiKey = inputs[provider.id]?.trim();
    if (!apiKey) {
      toast.error("请先粘贴 API Key");
      return;
    }
    setBusy((prev) => ({ ...prev, [provider.id]: "save" }));
    try {
      const response = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: provider.id, apiKey }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "保存失败");
      setInputs((prev) => ({ ...prev, [provider.id]: "" }));
      setTestResult((prev) => ({ ...prev, [provider.id]: undefined as never }));
      toast.success(`${provider.label} 的 Key 已加密保存`);
      await loadKeys();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setBusy((prev) => ({ ...prev, [provider.id]: null }));
    }
  }

  async function handleTest(provider: ProviderItem) {
    setBusy((prev) => ({ ...prev, [provider.id]: "test" }));
    setTestResult((prev) => ({ ...prev, [provider.id]: undefined as never }));
    try {
      const response = await fetch("/api/keys/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: provider.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "测试失败");
      if (data.ok) {
        setTestResult((prev) => ({
          ...prev,
          [provider.id]: {
            ok: true,
            message: `连接成功 · ${data.model ?? provider.model} · ${data.latencyMs}ms`,
          },
        }));
      } else {
        setTestResult((prev) => ({
          ...prev,
          [provider.id]: {
            ok: false,
            message: data.error || "调用失败，请检查 Key 或额度",
          },
        }));
      }
    } catch (err) {
      setTestResult((prev) => ({
        ...prev,
        [provider.id]: {
          ok: false,
          message: err instanceof Error ? err.message : "测试失败",
        },
      }));
    } finally {
      setBusy((prev) => ({ ...prev, [provider.id]: null }));
    }
  }

  async function handleDelete(provider: ProviderItem) {
    setBusy((prev) => ({ ...prev, [provider.id]: "delete" }));
    try {
      const response = await fetch(
        `/api/keys?provider=${encodeURIComponent(provider.id)}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "删除失败");
      toast.success(`已删除 ${provider.label} 的 Key，将回退服务器配置`);
      setTestResult((prev) => ({ ...prev, [provider.id]: undefined as never }));
      await loadKeys();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    } finally {
      setBusy((prev) => ({ ...prev, [provider.id]: null }));
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="配置自己的大模型 API Key"
          className="fixed bottom-20 left-4 z-50 inline-flex items-center gap-1.5 rounded-full border bg-background/90 px-3 py-2 text-xs font-medium text-muted-foreground shadow-lg backdrop-blur transition-colors hover:border-primary hover:text-primary md:bottom-6"
        >
          <KeyRound className="h-3.5 w-3.5" />
          API Key
        </button>
      </DialogTrigger>

      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            使用自己的大模型 API Key
          </DialogTitle>
          <DialogDescription>
            保存后，生成请求会优先使用你自己的 Key；未配置时自动回退到服务器配置。
            Key 加密存储，接口永不返回明文。
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="config">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="config">密钥配置</TabsTrigger>
            <TabsTrigger value="tutorial">
              <BookOpen className="mr-1 h-3.5 w-3.5" />
              详细教程
            </TabsTrigger>
          </TabsList>

          <TabsContent value="config" className="mt-4 space-y-3">
            {unauthenticated ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                登录后即可保存自己的 Key。你可以先阅读「详细教程」，登录后再回来配置。
              </div>
            ) : null}
            {loading ? (
              <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                正在读取已保存的密钥...
              </p>
            ) : null}
            {error ? (
              <p className="flex items-center gap-1.5 text-xs text-destructive">
                <AlertCircle className="h-3.5 w-3.5" />
                {error}
              </p>
            ) : null}

            {PROVIDERS.map((provider) => {
              const saved = savedMap.get(provider.id);
              const state = busy[provider.id];
              const result = testResult[provider.id];
              return (
                <div key={provider.id} className="rounded-lg border bg-background p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{provider.label}</span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {provider.model}
                    </span>
                    {saved ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        已保存 {saved.hint}
                      </span>
                    ) : (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                        未配置
                      </span>
                    )}
                    <a
                      href={provider.helpUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-auto inline-flex items-center gap-0.5 text-[11px] text-primary hover:underline"
                    >
                      获取 Key
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <Input
                      type="password"
                      value={inputs[provider.id] ?? ""}
                      onChange={(event) =>
                        setInputs((prev) => ({
                          ...prev,
                          [provider.id]: event.target.value,
                        }))
                      }
                      placeholder={saved ? "粘贴新 Key 可覆盖" : provider.keyPlaceholder}
                      aria-label={`${provider.label} API Key`}
                      autoComplete="off"
                      className="flex-1"
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleSave(provider)}
                        disabled={unauthenticated || state === "save"}
                      >
                        {state === "save" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        保存
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleTest(provider)}
                        disabled={!saved || state === "test"}
                      >
                        {state === "test" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        测试
                      </Button>
                      {saved ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`删除 ${provider.label} 的 Key`}
                          onClick={() => handleDelete(provider)}
                          disabled={state === "delete"}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {result ? (
                    <p
                      className={`mt-1.5 flex items-center gap-1 text-[11px] ${
                        result.ok ? "text-emerald-700" : "text-destructive"
                      }`}
                    >
                      {result.ok ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertCircle className="h-3 w-3" />
                      )}
                      {result.message}
                    </p>
                  ) : null}
                </div>
              );
            })}

            <div className="rounded-lg border bg-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
              <p className="flex items-center gap-1 font-medium text-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                安全说明
              </p>
              <p className="mt-1">
                Key 使用 AES-256-GCM 加密后存入数据库，页面只显示后四位；不会写入日志或返回给浏览器。
                如果怀疑泄露，请先在平台控制台作废旧 Key，再在这里保存新 Key。
              </p>
            </div>
          </TabsContent>

          <TabsContent value="tutorial" className="mt-4 space-y-3 text-sm">
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="font-semibold">第 1 步：在模型平台创建 API Key</p>
              <ul className="mt-1.5 space-y-1 text-xs text-muted-foreground">
                <li>
                  DeepSeek：进入{" "}
                  <a
                    className="text-primary hover:underline"
                    href="https://platform.deepseek.com/api_keys"
                    target="_blank"
                    rel="noreferrer"
                  >
                    platform.deepseek.com/api_keys
                  </a>
                  ，登录后点击「创建 API Key」，复制 `sk-` 开头的字符串。
                </li>
                <li>
                  智谱 GLM：进入{" "}
                  <a
                    className="text-primary hover:underline"
                    href="https://open.bigmodel.cn/usercenter/apikeys"
                    target="_blank"
                    rel="noreferrer"
                  >
                    open.bigmodel.cn/usercenter/apikeys
                  </a>
                  ，创建后复制完整 Key。
                </li>
                <li>通义千问、Kimi、豆包：在各自控制台的「API Key」页面创建，步骤相同。</li>
              </ul>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="font-semibold">第 2 步：保存并测试</p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                回到「密钥配置」标签，选择对应平台，粘贴 Key 后点击「保存」；再点击「测试」。
                看到「连接成功」即表示 Key 可用。保存后页面只显示 `sk-...abcd` 形式的后四位。
              </p>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="font-semibold">第 3 步：在生成时使用</p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                进入「工具创新」或「创业创新」页面，在「AI 大模型」选择器中保持「自动选择」，
                或显式选择你配置的平台。生成请求会优先使用你的 Key；你的 Key 调用失败时，
                会自动切换到其他已配置供应商。
              </p>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="font-semibold">第 4 步：管理与回退</p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                点击垃圾桶图标可删除自己的 Key，之后自动回退到服务器环境变量中的配置。
                每个平台独立保存，互不影响；更换 Key 时直接粘贴新值保存即可。
              </p>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="font-semibold">本地开发配置（可选）</p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                如果在本机运行，也可以把 Key 写入项目根目录 `.env`（已被 Git 忽略）：
              </p>
              <pre className="mt-2 overflow-x-auto rounded bg-background p-2 text-[11px]">
{`DEEPSEEK_API_KEY="你的 Key"
ZHIPU_API_KEY="你的 Key"
AI_PROVIDER_ORDER="deepseek,zhipu"`}
              </pre>
            </div>

            <div className="rounded-lg border bg-emerald-50 p-3 text-xs text-emerald-800">
              <p className="flex items-center gap-1 font-semibold">
                <Sparkles className="h-3.5 w-3.5" />
                计费提示
              </p>
              <p className="mt-1 leading-relaxed">
                使用自己的 Key 时，Token 费用由你的平台账号承担。DeepSeek 与智谱均有免费额度或低价模型，
                建议先用自己的 Key 测试，再决定是否长期使用。
              </p>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
