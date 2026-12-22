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
import { Send, X } from "lucide-react";
import { toast } from "sonner";
import { AssistantAvatar } from "@/components/assistant-avatar";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
/** 轮播图等入口唤起助手时派发的窗口事件 */
export const ASSISTANT_OPEN_EVENT = "assistant:open";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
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

  const positionRef = useRef<Position | null>(null);
  const dragStartRef = useRef<
    { pointerX: number; pointerY: number; x: number; y: number } | null
  >(null);
  const draggingRef = useRef(false);
  const draggedRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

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

  async function send(raw: string, matchText?: string) {
    const text = raw.trim();
    if (!text || loading) return;

    const history = messages.slice(-6).map((item) => ({
      role: item.role,
      content: item.content,
    }));
    setInput("");
    setMessages((previous) => [
      ...previous,
      { id: makeId(), role: "user", content: text },
    ]);

    // 1. 本地 FAQ / 页面跳转：不依赖 AI
    const local = matchLocalIntent(matchText ?? text, { currentPath: pathname });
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
              label: resolveAssistantRoute(local.path)?.label ?? t("目标页面"),
            })
          );
        }, 650);
      }
      return;
    }

    // 2. 未命中本地意图，再请求站内 AI 助手（附带最近对话与当前页面上下文）
    setLoading(true);
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          currentPath: pathname,
          history,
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
                    className={`max-w-[80%] whitespace-pre-wrap rounded-xl px-3 py-2 text-xs leading-relaxed ${
                      message.role === "user"
                        ? "rounded-tr-sm bg-primary text-primary-foreground"
                        : "rounded-tl-sm bg-muted"
                    }`}
                  >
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
              className="flex items-center gap-2 border-t p-3"
            >
              <Input
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={t("问项目问题，或说「跳转到工具创新」")}
                className="flex-1 text-xs"
                maxLength={500}
                aria-label={t("向点子提问")}
              />
              <Button
                type="submit"
                size="icon"
                aria-label={t("发送消息")}
                disabled={loading || !input.trim()}
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>

            <p className="border-t bg-muted/30 px-3 py-1.5 text-center text-[10px] text-muted-foreground">
              {aiOnline === false
                ? t("未接入 AI，仍可回答项目问题与跳转页面")
                : t("支持项目问答、功能说明与页面跳转")}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
