"use client";

import {
  useEffect,
  useState,
  type ComponentType,
  type Dispatch,
  type KeyboardEvent,
  type SetStateAction,
} from "react";
import { motion } from "framer-motion";
import {
  ChevronDown,
  Cpu,
  ImagePlus,
  KeyRound,
  Sparkles,
  Square,
  Wand2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiKeyPanel } from "@/components/api-key-panel";
import { VoiceInputButton } from "@/components/voice-input-button";
import { MediaInput } from "@/components/media-input";
import { useLanguage } from "@/components/language-provider";
import type {
  MediaAttachment,
  MediaProgress,
} from "@/lib/multimodal/media";

export interface ProviderOption {
  id: string;
  label: string;
  model: string;
  configured: boolean;
  enabled: boolean;
  active: boolean;
  primary: boolean;
  /** 是否使用用户自己保存的 Key */
  userConfigured?: boolean;
  hint?: string;
}

export interface PlanInputConfig {
  name: string;
  subtitle: string;
  desc: string;
  gradient: string;
  icon: ComponentType<{ className?: string }>;
  sample: {
    painPoint: string;
    demand: string;
    idea: string;
  };
}

export interface PlanInputPanelProps {
  mode: "tool" | "business";
  config: PlanInputConfig;
  painPoint: string;
  setPainPoint: Dispatch<SetStateAction<string>>;
  demand: string;
  setDemand: Dispatch<SetStateAction<string>>;
  idea: string;
  setIdea: Dispatch<SetStateAction<string>>;
  image: string | null;
  setImage: Dispatch<SetStateAction<string | null>>;
  media: MediaAttachment | null;
  mediaLoading: boolean;
  mediaProgress: MediaProgress | null;
  handleMediaFile: (file: File | undefined) => Promise<void> | void;
  handleMediaTranscriptChange: (text: string) => void;
  handleRemoveMedia: () => void;
  handleCancelMedia: () => void;
  deep: boolean;
  setDeep: Dispatch<SetStateAction<boolean>>;
  generating: boolean;
  onGenerate: () => void;
  onStop: () => void;
  providers: ProviderOption[];
  providerChoice: string;
  fallbackEnabled: boolean;
  onProviderChange: (value: string) => void;
  refreshProviders: () => Promise<void> | void;
  handleImageFile: (file: File | undefined) => Promise<void> | void;
}

/** 方案工作台左侧输入区：素材、多模态参考图、深度模式与模型选择 */
export function PlanInputPanel({
  mode,
  config,
  painPoint,
  setPainPoint,
  demand,
  setDemand,
  idea,
  setIdea,
  image,
  setImage,
  media,
  mediaLoading,
  mediaProgress,
  handleMediaFile,
  handleMediaTranscriptChange,
  handleRemoveMedia,
  handleCancelMedia,
  deep,
  setDeep,
  generating,
  onGenerate,
  onStop,
  providers,
  providerChoice,
  fallbackEnabled,
  onProviderChange,
  refreshProviders,
  handleImageFile,
}: PlanInputPanelProps) {
  const { t } = useLanguage();
  const Icon = config.icon;
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem("workspace-quick-guide-dismissed")) {
        setShowGuide(true);
      }
    } catch {
      // 隐私模式下 localStorage 不可用时默认不展示引导
    }
  }, []);

  function dismissGuide() {
    setShowGuide(false);
    try {
      window.localStorage.setItem("workspace-quick-guide-dismissed", "1");
    } catch {
      // 忽略存储异常
    }
  }

  function handleShortcut(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !generating) {
      event.preventDefault();
      onGenerate();
    }
  }

  function fillSample() {
    setPainPoint(t(config.sample.painPoint));
    setDemand(t(config.sample.demand));
    setIdea(t(config.sample.idea));
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5 }}
      className="rounded-2xl border bg-card/70 p-4 backdrop-blur sm:p-6"
    >
      <div className="mb-5 flex items-center gap-3">
        <div
          className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${config.gradient} text-white`}
        >
          <Icon className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">{t(config.name)}</h2>
          <p className="text-sm text-muted-foreground">{t(config.subtitle)}</p>
        </div>
        <button
          type="button"
          onClick={fillSample}
          className="shrink-0 text-xs text-primary hover:underline"
        >
          {t("填入示例")}
        </button>
      </div>

      {showGuide && (
        <div className="mb-4 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs">
          <div className="flex items-start justify-between gap-2">
            <p className="flex items-center gap-1.5 font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              {t("3 步快速开始")}
            </p>
            <button
              type="button"
              onClick={dismissGuide}
              aria-label={t("关闭快速引导")}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <ol className="mt-2 grid gap-1.5 text-[11px] leading-relaxed text-muted-foreground sm:grid-cols-3">
            <li className="flex gap-1.5">
              <span className="font-bold text-primary">1.</span>
              {t("填写痛点、需求与想法，或语音输入 / 上传音视频素材")}
            </li>
            <li className="flex gap-1.5">
              <span className="font-bold text-primary">2.</span>
              {t("可选上传参考图，视频会自动抽取关键帧故事板")}
            </li>
            <li className="flex gap-1.5">
              <span className="font-bold text-primary">3.</span>
              {t("选择深度模式并点击创新合成，支持 Ctrl/⌘ + Enter")}
            </li>
          </ol>
        </div>
      )}

      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${mode}-pain`}>{t("痛点描述")}</Label>
            <VoiceInputButton
              label={t("痛点描述")}
              onTranscript={(text) =>
                setPainPoint((prev) =>
                  prev.trim() ? `${prev.trim()} ${text}` : text
                )
              }
            />
          </div>
          <Textarea
            id={`${mode}-pain`}
            rows={3}
            placeholder={t("你遇到了什么困扰或问题？")}
            value={painPoint}
            onChange={(e) => setPainPoint(e.target.value)}
            onKeyDown={handleShortcut}
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${mode}-demand`}>{t("需求描述")}</Label>
            <VoiceInputButton
              label={t("需求描述")}
              onTranscript={(text) =>
                setDemand((prev) =>
                  prev.trim() ? `${prev.trim()} ${text}` : text
                )
              }
            />
          </div>
          <Textarea
            id={`${mode}-demand`}
            rows={3}
            placeholder={t("你希望实现什么功能或目标？")}
            value={demand}
            onChange={(e) => setDemand(e.target.value)}
            onKeyDown={handleShortcut}
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${mode}-idea`}>{t("奇思妙想")}</Label>
            <VoiceInputButton
              label={t("奇思妙想")}
              onTranscript={(text) =>
                setIdea((prev) =>
                  prev.trim() ? `${prev.trim()} ${text}` : text
                )
              }
            />
          </div>
          <Textarea
            id={`${mode}-idea`}
            rows={3}
            placeholder={t("你有哪些天马行空的想法？")}
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            onKeyDown={handleShortcut}
          />
        </div>

        {/* 多模态参考图 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>{t("参考图（可选）")}</Label>
            <span className="text-[11px] text-muted-foreground">
              {t("界面截图 / 手绘草图 / 白板照片")}
            </span>
          </div>
          {image ? (
            <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image}
                alt={t("参考图预览")}
                className="h-20 w-20 rounded object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">
                  {t("已添加参考图，生成时由视觉模型识别其中的界面或草图信息。")}
                </p>
                <Button
                  size="sm"
                  variant="ghost"
                  className="mt-1 h-7 gap-1 px-2 text-xs text-destructive"
                  onClick={() => setImage(null)}
                >
                  <X className="h-3 w-3" />
                  {t("移除")}
                </Button>
              </div>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary">
              <ImagePlus className="h-4 w-4" />
              {t("上传参考图，让 AI 理解草图")}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleImageFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>

        {/* 音频 / 视频素材 */}
        <MediaInput
          media={media}
          loading={mediaLoading}
          progress={mediaProgress}
          onSelectFile={handleMediaFile}
          onTranscriptChange={handleMediaTranscriptChange}
          onRemove={handleRemoveMedia}
          onCancel={handleCancelMedia}
        />

        {/* 深度模式开关 */}
        <button
          type="button"
          onClick={() => setDeep((value) => !value)}
          className="flex w-full items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3 text-left"
        >
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <Sparkles className="h-4 w-4 text-primary" />
              {t("深度 Agent 模式")}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              {t("需求解析 → RAG 检索 → 工具调用 → 方案生成 → 质检；关闭后为单次快速生成")}
            </p>
          </div>
          <span
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
              deep ? "bg-primary" : "bg-muted-foreground/30"
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                deep ? "left-[18px]" : "left-0.5"
              }`}
            />
          </span>
        </button>

        <Button
          onClick={generating ? onStop : onGenerate}
          title={t("快捷键：Ctrl/⌘ + Enter")}
          className={`w-full gap-2 ${
            generating
              ? "bg-muted-foreground text-white"
              : `bg-gradient-to-r ${config.gradient} text-white`
          }`}
        >
          {generating ? (
            <>
              <Square className="h-4 w-4" />
              {t("停止生成")}
            </>
          ) : (
            <>
              <Wand2 className="h-4 w-4" />
              {t("创新合成")}
            </>
          )}
        </Button>
        <p className="text-right text-[10px] text-muted-foreground">
          {t("快捷键")}：Ctrl/⌘ + Enter
        </p>

        {/* 工作台内嵌 BYOK：与左下角悬浮面板同一套能力 */}
        <details className="group rounded-lg border bg-muted/20">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-3">
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <KeyRound className="h-4 w-4 text-primary" />
              {t("使用自己的 AI Key")}
            </span>
            <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
              {t("可选 · 展开配置")}
              <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
            </span>
          </summary>
          <div className="border-t">
            <ApiKeyPanel
              variant="inline"
              onSaved={() => {
                void refreshProviders();
              }}
            />
          </div>
        </details>

        {/* AI 大模型选择：生成前可随时切换 */}
        <div className="rounded-lg border bg-muted/20 p-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`model-select-${mode}`}
              className="flex items-center gap-1.5 text-sm font-medium"
            >
              <Cpu className="h-4 w-4 text-primary" />
              {t("AI 大模型")}
            </label>
            <span className="text-[10px] text-muted-foreground">
              {generating ? t("生成中不可切换") : t("可随时切换")}
            </span>
          </div>
          <select
            id={`model-select-${mode}`}
            value={providerChoice}
            onChange={(e) => onProviderChange(e.target.value)}
            disabled={generating}
            aria-label={t("选择 AI 大模型")}
            className="mt-2 w-full rounded-md border bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <option value="auto">
              {t("自动选择（推荐")}
              {fallbackEnabled ? t("，失败自动切换") : ""}
              {t("）")}
            </option>
            {providers.map((provider) => (
              <option
                key={provider.id}
                value={provider.id}
                disabled={!provider.enabled}
              >
                {provider.label} · {provider.model}
                {!provider.enabled
                  ? t("（未配置）")
                  : provider.userConfigured
                    ? t("（我的 Key）")
                    : provider.primary
                      ? t("（默认）")
                      : ""}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
            {providers.filter((provider) => provider.enabled).length === 0
              ? t("尚未配置可用模型，请设置 DEEPSEEK_API_KEY 等环境变量后再生成。")
              : providerChoice === "auto"
                ? t("按服务器优先级自动选择，调用失败时自动切换下一家。")
                : `${t("优先使用")} ${
                    providers.find((item) => item.id === providerChoice)?.label ??
                    providerChoice
                  }${t("，")}${
                    fallbackEnabled
                      ? t("失败时自动切换其他模型")
                      : t("已关闭自动切换")
                  }${t("。")}`}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 text-[10px] text-muted-foreground">
          {["Agent 工作流", "RAG 引用", "Function Calling", "多模态", "内容安全"].map(
            (item) => (
              <span key={item} className="rounded-full bg-muted px-2 py-0.5">
                {t(item)}
              </span>
            )
          )}
        </div>
      </div>
    </motion.div>
  );
}
