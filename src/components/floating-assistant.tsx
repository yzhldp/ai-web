"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, Loader2, Send, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { AssistantAvatar } from "@/components/assistant-avatar";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { compressImageFile } from "@/lib/image";
import {
  matchLocalIntent,
  OFFLINE_FALLBACK,
  parseAssistantReply,
  QUICK_QUESTIONS,
  resolveAssistantRoute,
} from "@/lib/assistant-faq";

const BALL_SIZE = 64;
const MARGIN = 16;
const POSITION_KEY = "assistant-ball-position";
const INTRO_KEY = "assistant-intro-seen";
const SELECTION_LIMIT = 2000;
const MAX_ASSISTANT_IMAGE_BYTES = 8 * 1024 * 1024;
/** 轮播图等入口唤起助手时派发的窗口事件 */
export const ASSISTANT_OPEN_EVENT = "assistant:open";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** 用户发送的图片缩略图 Data URL */
  image?: string;
}

interface SelectionPromptState {
  text: string;
  x: number;
  y: number;
  truncated: boolean;
}

interface Position {
  x: number;
  y: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** 默认位置：页面右侧中部，首次打开即可明显看到悬浮球 */
function defaultPosition(width: number, height: number): Position {
  const horizontal = width < 768 ? MARGIN : MARGIN + 12;
  return {
    x: width - BALL_SIZE - horizontal,
    y: clamp(Math.round(height * 0.38), MARGIN, height - BALL_SIZE - MARGIN),
  };
}

/**
 * 悬浮助手「点子」
 * - 首次打开位于页面右侧显眼位置，并展示引导气泡，避免被忽略；
 * - 可拖动悬浮球，位置记忆；
 * - 本地 FAQ + 页面跳转，不接 AI 也能用；
 * - 未命中本地意图时调用站内助手接口，失败自动降级。
 */
export function FloatingAssistant() {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [position, setPosition] = useState<Position | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [aiOnline, setAiOnline] = useState<boolean | null>(null);
  const [showGreeting, setShowGreeting] = useState(false);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [selectionContext, setSelectionContext] = useState<string | null>(null);
  const [selectionPrompt, setSelectionPrompt] =
    useState<SelectionPromptState | null>(null);

  const positionRef = useRef<Position | null>(null);
  const dragStartRef = useRef<
    { pointerX: number; pointerY: number; x: number; y: number } | null
  >(null);
  const draggingRef = useRef(false);
  const draggedRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number; at: number } | null>(
    null
  );

  const dismissGreeting = useCallback(() => {
    setShowGreeting(false);
    try {
      localStorage.setItem(INTRO_KEY, "1");
    } catch {
      // 忽略隐私模式等存储异常
    }
  }, []);

  // 初始化位置 + 监听窗口尺寸变化
  useEffect(() => {
    function updatePosition() {
      const width = window.innerWidth;
      const height = window.innerHeight;
      setViewport({ width, height });

      setPosition((previous) => {
        let next = previous;
        if (!next) {
          try {
            const saved = localStorage.getItem(POSITION_KEY);
            if (saved) {
              const parsed = JSON.parse(saved) as Position;
              if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
                next = parsed;
              }
            }
          } catch {
            // 忽略无效缓存
          }
        }
        if (!next) {
          next = defaultPosition(width, height);
        }
        const clamped = {
          x: clamp(next.x, MARGIN, width - BALL_SIZE - MARGIN),
          y: clamp(next.y, MARGIN, height - BALL_SIZE - MARGIN),
        };
        positionRef.current = clamped;
        return clamped;
      });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    return () => window.removeEventListener("resize", updatePosition);
  }, []);

  // 首次进入展示引导气泡，直到用户交互或自动收起
  useEffect(() => {
    try {
      if (localStorage.getItem(INTRO_KEY) !== "1") {
        setShowGreeting(true);
      }
    } catch {
      setShowGreeting(true);
    }
  }, []);

  useEffect(() => {
    if (!showGreeting) return;
    const timer = window.setTimeout(() => setShowGreeting(false), 12000);
    function handleScroll() {
      if (window.scrollY > 120) setShowGreeting(false);
    }
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [showGreeting]);

  // 轮播图 / 链接入口唤起助手
  useEffect(() => {
    function handleOpen() {
      setOpen(true);
      dismissGreeting();
    }
    function handleHash() {
      if (window.location.hash === "#assistant") {
        handleOpen();
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}`
        );
      }
    }
    window.addEventListener(ASSISTANT_OPEN_EVENT, handleOpen);
    window.addEventListener("hashchange", handleHash);
    handleHash();
    return () => {
      window.removeEventListener(ASSISTANT_OPEN_EVENT, handleOpen);
      window.removeEventListener("hashchange", handleHash);
    };
  }, [dismissGreeting]);

  // 检测 AI 是否接入（仅用于状态提示，不影响离线问答）
  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => {
        if (active) setAiOnline(Boolean(data?.ai?.textModelConfigured));
      })
      .catch(() => {
        if (active) setAiOnline(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // 新消息自动滚动到底部
  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages, loading, open]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 180);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  // 选中页面任意文字后，弹出「要问一下点子吗？」确认气泡；确认后填入对话框不自动发送
  useEffect(() => {
    let timer: number | undefined;

    function handlePointerUp(event: PointerEvent) {
      lastPointerRef.current = {
        x: event.clientX,
        y: event.clientY,
        at: Date.now(),
      };
    }

    function clearPrompt() {
      setSelectionPrompt(null);
    }

    function evaluateSelection() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
          setSelectionPrompt(null);
          return;
        }
        const rawText = selection.toString().trim();
        if (rawText.length < 2) {
          setSelectionPrompt(null);
          return;
        }
        const range = selection.getRangeAt(0);
        const ancestor = range.commonAncestorContainer;
        const element =
          ancestor.nodeType === 1
            ? (ancestor as Element)
            : ancestor.parentElement;
        if (
          element?.closest("[data-assistant-root]") ||
          element?.closest("[data-selection-prompt]") ||
          element?.closest("input, textarea, [contenteditable='true']")
        ) {
          setSelectionPrompt(null);
          return;
        }
        const rect = range.getBoundingClientRect();
        if (!rect || (rect.width === 0 && rect.height === 0)) {
          setSelectionPrompt(null);
          return;
        }
        const pointer =
          lastPointerRef.current && Date.now() - lastPointerRef.current.at < 1800
            ? lastPointerRef.current
            : null;
        const anchorX = pointer?.x ?? rect.left + Math.min(rect.width / 2, 160);
        const anchorY = pointer?.y ?? rect.bottom;
        const x = clamp(
          anchorX,
          140,
          Math.max(140, window.innerWidth - 140)
        );
        const y =
          anchorY + 14 > window.innerHeight - 64
            ? Math.max(8, anchorY - 56)
            : anchorY + 14;
        setSelectionPrompt({
          text: rawText.slice(0, SELECTION_LIMIT),
          x,
          y,
          truncated: rawText.length > SELECTION_LIMIT,
        });
      }, 120);
    }

    document.addEventListener("pointerup", handlePointerUp);
    document.addEventListener("selectionchange", evaluateSelection);
    window.addEventListener("resize", clearPrompt);
    window.addEventListener("scroll", clearPrompt, { capture: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("selectionchange", evaluateSelection);
      window.removeEventListener("resize", clearPrompt);
      window.removeEventListener("scroll", clearPrompt, { capture: true });
    };
  }, []);

  function handleAskSelection() {
    if (!selectionPrompt) return;
    const selected = selectionPrompt.text;
    setSelectionPrompt(null);
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // 忽略选区清理异常
    }
    setOpen(true);
    dismissGreeting();
    setSelectionContext(selected);
    setInput((previous) => {
      const base = previous.trim();
      const next = base ? `${base}\n${selected}` : selected;
      return next.slice(0, SELECTION_LIMIT);
    });
    window.setTimeout(() => {
      const element = inputRef.current;
      if (element) {
        element.focus();
        const end = element.value.length;
        element.setSelectionRange(end, end);
      }
    }, 220);
    toast.success(t("已填入选中内容，可继续补充问题"));
  }

  async function handleAssistantImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(t("请选择图片文件"));
      return;
    }
    if (file.size > MAX_ASSISTANT_IMAGE_BYTES) {
      toast.error(t("图片不能超过 8MB"));
      return;
    }
    setImageLoading(true);
    try {
      const dataUrl = await compressImageFile(file, {
        // 助手仅需识别截图/照片内容，适当降低尺寸与质量可减少上传耗时和视觉 Token 成本
        maxSide: 896,
        quality: 0.72,
      });
      setPendingImage(dataUrl);
      setOpen(true);
      dismissGreeting();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("图片处理失败"));
    } finally {
      setImageLoading(false);
    }
  }

  function handleRemovePendingImage() {
    setPendingImage(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
  }

  async function send(raw: string, matchText?: string) {
    const text = raw.trim();
    const image = pendingImage;
    if ((!text && !image) || loading || imageLoading) return;

    const effectiveText = text || t("请帮我识别这张图片");
    const fromSelection = Boolean(
      selectionContext && text.includes(selectionContext)
    );
    // 仅发送最近 4 条历史且每条截断为 300 字，避免长选中内容在多轮对话中重复消耗 Token
    const history = messages.slice(-4).map((item) => ({
      role: item.role,
      content:
        item.content.length > 300
          ? `${item.content.slice(0, 300)}…`
          : item.content,
    }));
    setSelectionContext(null);
    setInput("");
    setPendingImage(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
    setMessages((previous) => [
      ...previous,
      {
        id: makeId(),
        role: "user",
        content: effectiveText,
        image: image ?? undefined,
      },
    ]);

    // 1. 本地 FAQ / 页面跳转：不依赖 AI（携带图片或选中内容时交给 AI 理解上下文）
    if (!image && !fromSelection) {
      const local = matchLocalIntent(matchText ?? text, {
        currentPath: pathname,
      });
      if (local) {
        window.setTimeout(() => {
          setMessages((previous) => [
            ...previous,
            { id: makeId(), role: "assistant", content: local.reply },
          ]);
        }, 220);

        if (local.path && local.path !== pathname) {
          window.setTimeout(() => {
            router.push(local.path as string);
            toast.success(
              t("已为你打开「{label}」", {
                label:
                  resolveAssistantRoute(local.path)?.label ?? t("目标页面"),
              })
            );
          }, 650);
        }
        return;
      }
    }

    // 2. 未命中本地意图，再请求站内 AI 助手（附带历史、当前页面与可选图片）
    setLoading(true);
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: effectiveText,
          currentPath: pathname,
          history,
          imageDataUrl: image ?? undefined,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        reply?: string;
        navigation?: { id?: string; path?: string; label?: string } | null;
        error?: string;
      } | null;
      if (!response.ok) throw new Error(data?.error || t("助手暂时不可用"));

      const rawReply =
        typeof data?.reply === "string" && data.reply.trim()
          ? data.reply
          : OFFLINE_FALLBACK;
      const parsedReply = parseAssistantReply(rawReply);
      const serverRoute =
        typeof data?.navigation?.path === "string"
          ? resolveAssistantRoute(data.navigation.path)
          : null;
      const navTarget = serverRoute
        ? { path: serverRoute.path, label: serverRoute.label }
        : parsedReply.navigation;
      const reply = parsedReply.reply || rawReply;

      setMessages((previous) => [
        ...previous,
        { id: makeId(), role: "assistant", content: reply },
      ]);

      if (navTarget && navTarget.path !== pathname) {
        window.setTimeout(() => {
          router.push(navTarget.path);
          toast.success(t("已为你打开「{label}」", { label: navTarget.label }));
        }, 600);
      }
    } catch {
      setMessages((previous) => [
        ...previous,
        { id: makeId(), role: "assistant", content: OFFLINE_FALLBACK },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    const current = positionRef.current;
    if (!current) return;

    dragStartRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      x: current.x,
      y: current.y,
    };
    draggingRef.current = true;
    draggedRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!draggingRef.current || !dragStartRef.current) return;

    const start = dragStartRef.current;
    const dx = event.clientX - start.pointerX;
    const dy = event.clientY - start.pointerY;
    if (Math.abs(dx) + Math.abs(dy) > 5) draggedRef.current = true;

    const next = {
      x: clamp(start.x + dx, MARGIN, window.innerWidth - BALL_SIZE - MARGIN),
      y: clamp(start.y + dy, MARGIN, window.innerHeight - BALL_SIZE - MARGIN),
    };
    positionRef.current = next;
    setPosition(next);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;

    if (draggedRef.current && positionRef.current) {
      localStorage.setItem(POSITION_KEY, JSON.stringify(positionRef.current));
      dismissGreeting();
      // 让紧随其后的 click 事件被忽略，避免拖拽结束误触展开
      window.setTimeout(() => {
        draggedRef.current = false;
      }, 60);
    }

    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // 指针已释放时忽略
    }
  }

  function handleBallClick() {
    if (draggedRef.current) return;
    if (!open) dismissGreeting();
    setOpen((value) => !value);
  }

  // 面板位置：根据悬浮球周围空间自适应，优先放在空间更大的一侧，避免遮挡悬浮球
  const panelWidth = Math.min(360, Math.max(280, viewport.width - 24));
  const maxPanelHeight = Math.min(480, Math.max(240, viewport.height - 24));
  let panelHeight = maxPanelHeight;
  let panelLeft = Math.max(12, viewport.width - panelWidth - 16);
  let panelTop = 16;

  if (position) {
    panelLeft = clamp(
      position.x + BALL_SIZE - panelWidth,
      12,
      Math.max(12, viewport.width - panelWidth - 12)
    );
    const spaceAbove = position.y - 24;
    const spaceBelow = viewport.height - position.y - BALL_SIZE - 24;
    if (spaceBelow >= 280 && spaceBelow > spaceAbove) {
      panelHeight = Math.min(maxPanelHeight, spaceBelow);
      panelTop = Math.min(
        position.y + BALL_SIZE + 12,
        Math.max(12, viewport.height - panelHeight - 12)
      );
    } else {
      panelHeight = Math.min(maxPanelHeight, Math.max(200, spaceAbove));
      panelTop = Math.max(12, position.y - panelHeight - 12);
    }
  }

  const bubbleLeft = position
    ? Math.max(12, position.x - 236)
    : Math.max(12, viewport.width - 236 - 16);
  const bubbleTop = position
    ? clamp(
        position.y + BALL_SIZE / 2 - 42,
        12,
        Math.max(12, viewport.height - 96)
      )
    : 16;
  const pillLeft = position
    ? clamp(
        position.x + BALL_SIZE / 2 - 54,
        8,
        Math.max(8, viewport.width - 116)
      )
    : 8;

  const statusText =
    aiOnline === false
      ? t("离线问答模式 · 可拖动")
      : aiOnline
        ? t("AI 在线 · 可拖动")
        : t("项目问答 · 可拖动");

  return (
    <>
      {/* 可拖动卡通悬浮球 */}
      <button
        type="button"
        aria-label={
          open
            ? t("关闭点子（可拖动）")
            : t("打开点子（可拖动）")
        }
        aria-expanded={open}
        title={t("点子：可拖动，点击聊天")}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        onClick={handleBallClick}
        style={position ? { left: position.x, top: position.y } : undefined}
        className={`fixed z-50 flex h-16 w-16 touch-none select-none items-center justify-center rounded-full bg-gradient-to-br from-blue-500 via-blue-600 to-cyan-500 shadow-xl shadow-blue-500/40 ring-4 ring-white/70 transition-transform hover:scale-105 active:scale-95 ${
          position ? "cursor-grab active:cursor-grabbing" : "right-4 top-[38%] sm:right-7"
        }`}
      >
        {/* 首次引导呼吸波纹 */}
        {showGreeting && !open && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 animate-ping rounded-full border-2 border-cyan-300/70 [animation-duration:2.4s]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 animate-ping rounded-full border border-blue-300/60 [animation-delay:0.9s] [animation-duration:2.4s]"
            />
          </>
        )}

        <AssistantAvatar className="h-12 w-12 drop-shadow-sm" />

        {/* 关闭角标 */}
        {open && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white">
            <X className="h-3 w-3" />
          </span>
        )}

        {/* AI / 离线状态点 */}
        <span
          className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white ${
            aiOnline ? "bg-emerald-400" : "bg-amber-400"
          }`}
          title={aiOnline ? t("AI 已接入") : t("离线问答模式")}
        />
      </button>

      {/* 首次进入引导气泡 */}
      <AnimatePresence>
        {showGreeting && !open && position && (
          <motion.div
            initial={{ opacity: 0, x: 12, scale: 0.92 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 8, scale: 0.94 }}
            transition={{ duration: 0.22 }}
            style={{ left: bubbleLeft, top: bubbleTop }}
            className="fixed z-50 hidden w-[224px] sm:block"
          >
            <div className="relative rounded-2xl border border-white/70 bg-card/95 p-2.5 pr-7 shadow-xl shadow-blue-500/20 backdrop-blur-xl dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  setOpen(true);
                  dismissGreeting();
                }}
                className="flex w-full items-center gap-2 text-left"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 via-blue-600 to-cyan-500 ring-2 ring-white/70">
                  <AssistantAvatar className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold leading-snug">
                    {t("嗨，我是点子，有问题随时问我～")}
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
                    {t("点我聊天，也可以拖到任意位置")}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-label={t("收起点子引导")}
                onClick={dismissGreeting}
                className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
              <span
                aria-hidden="true"
                className="absolute -right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-r border-t border-white/70 bg-card dark:border-white/10"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 移动端轻量引导标签，避免遮挡主操作区 */}
      {showGreeting && !open && position && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            dismissGreeting();
          }}
          style={{ left: pillLeft, top: position.y + BALL_SIZE + 8 }}
          className="fixed z-50 inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-card/95 px-2.5 py-1 text-[10px] font-semibold text-foreground shadow-lg shadow-blue-500/20 backdrop-blur-xl dark:border-white/10 sm:hidden"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" />
          {t("点子 · 点我聊天")}
        </button>
      )}

      {/* 对话面板 */}
      <AnimatePresence>
        {open && (
          <motion.div
            data-assistant-root="true"
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            style={{
              left: panelLeft,
              top: panelTop,
              width: panelWidth,
              height: panelHeight,
            }}
            className="fixed z-50 flex flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl"
          >
            {/* 头部 */}
            <div className="flex items-center gap-2.5 bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-3 text-white">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 ring-2 ring-white/30">
                <AssistantAvatar className="h-8 w-8" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t("点子")}</p>
                <p className="truncate text-[11px] text-white/80">{statusText}</p>
              </div>
              <button
                type="button"
                aria-label={t("关闭点子")}
                onClick={() => setOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 消息列表 */}
            <div
              ref={scrollRef}
              className="flex-1 space-y-3 overflow-y-auto p-3.5"
            >
              {messages.length === 0 && (
                <div className="space-y-3">
                  <div className="flex items-start gap-2">
                    <AssistantAvatar className="mt-0.5 h-7 w-7 shrink-0" />
                    <div className="rounded-xl rounded-tl-sm bg-muted px-3 py-2 text-xs leading-relaxed">
                      {t("你好，我是点子。可以拖动我到任意位置，也可以问我项目使用问题或让我帮你跳转页面。")}
                    </div>
                  </div>

                  <div className="space-y-1.5 pl-9">
                    {QUICK_QUESTIONS.map((question) => (
                      <button
                        key={question}
                        type="button"
                        onClick={() => send(t(question), question)}
                        className="block w-full rounded-lg border bg-background px-2.5 py-1.5 text-left text-[11px] transition-colors hover:border-primary/40 hover:bg-primary/5"
                      >
                        {t(question)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex items-start gap-2 ${
                    message.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {message.role === "assistant" && (
                    <AssistantAvatar className="mt-0.5 h-7 w-7 shrink-0" />
                  )}
                  <div
                    className={`max-w-[82%] whitespace-pre-wrap rounded-xl px-3 py-2 text-xs leading-relaxed ${
                      message.role === "user"
                        ? "rounded-tr-sm bg-primary text-primary-foreground"
                        : "rounded-tl-sm bg-muted"
                    }`}
                  >
                    {message.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={message.image}
                        alt={t("已发送图片")}
                        className="mb-1.5 max-h-40 w-auto max-w-full rounded-lg border border-white/20 object-contain"
                      />
                    )}
                    {message.content}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex items-start gap-2">
                  <AssistantAvatar className="mt-0.5 h-7 w-7 shrink-0" />
                  <div className="rounded-xl rounded-tl-sm bg-muted px-3 py-2 text-xs text-muted-foreground">
                    {t("正在思考...")}
                  </div>
                </div>
              )}
            </div>

            {/* 输入区 */}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void send(input);
              }}
              className="border-t p-3"
            >
              {pendingImage && (
                <div className="mb-2 flex items-center gap-2 rounded-lg border bg-muted/30 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pendingImage}
                    alt={t("待发送图片预览")}
                    className="h-14 w-14 shrink-0 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1 text-[10px] leading-relaxed text-muted-foreground">
                    <p className="font-medium text-foreground">
                      {t("图片已添加，点子会先识别图片再回答")}
                    </p>
                    <p>{t("可以继续输入问题，或直接发送")}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={t("移除图片")}
                    onClick={handleRemovePendingImage}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="flex items-end gap-2">
                <label
                  title={t("上传图片给点子识别")}
                  className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border bg-background text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary ${
                    loading || imageLoading ? "pointer-events-none opacity-50" : ""
                  }`}
                >
                  {imageLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="h-4 w-4" />
                  )}
                  <span className="sr-only">{t("上传图片给点子识别")}</span>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={loading || imageLoading}
                    onChange={(event) => {
                      void handleAssistantImage(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                </label>
                <Textarea
                  ref={inputRef}
                  rows={2}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void send(input);
                    }
                  }}
                  onPaste={(event) => {
                    const file = Array.from(event.clipboardData.files).find(
                      (item) => item.type.startsWith("image/")
                    );
                    if (file) {
                      event.preventDefault();
                      void handleAssistantImage(file);
                    }
                  }}
                  placeholder={t("问项目问题，上传图片，或选中页面文字问我")}
                  className="max-h-24 min-h-[44px] flex-1 resize-none text-xs"
                  maxLength={2000}
                  aria-label={t("向点子提问")}
                />
                <Button
                  type="submit"
                  size="icon"
                  aria-label={t("发送消息")}
                  disabled={
                    loading || imageLoading || (!input.trim() && !pendingImage)
                  }
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                {t("Enter 发送，Shift+Enter 换行；支持图片识别与选中页面文字提问")}
              </p>
            </form>

            <p className="border-t bg-muted/30 px-3 py-1.5 text-center text-[10px] text-muted-foreground">
              {aiOnline === false
                ? t("未接入 AI，仍可回答项目问题与跳转页面；选中文字也可先填入对话框")
                : t("支持项目问答、图片识别、选中文字提问与页面跳转")}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 页面文字选中后的确认气泡 */}
      {selectionPrompt && (
        <div
          data-selection-prompt="true"
          style={{
            left: selectionPrompt.x,
            top: selectionPrompt.y,
            transform: "translateX(-50%)",
          }}
          onMouseDown={(event) => event.preventDefault()}
          className="fixed z-[60] flex max-w-[calc(100vw-24px)] flex-wrap items-center gap-1.5 rounded-xl border border-white/70 bg-popover/95 px-2.5 py-2 text-xs shadow-xl shadow-blue-500/20 backdrop-blur-xl dark:border-white/10"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="whitespace-nowrap font-medium">
            {selectionPrompt.truncated
              ? t("选中内容较长，将截取前 2000 字")
              : t("要问一下点子吗？")}
          </span>
          <button
            type="button"
            onClick={handleAskSelection}
            className="rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("问点子")}
          </button>
          <button
            type="button"
            aria-label={t("取消")}
            onClick={() => {
              setSelectionPrompt(null);
              try {
                window.getSelection()?.removeAllRanges();
              } catch {
                // 忽略选区清理异常
              }
            }}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </>
  );
}
