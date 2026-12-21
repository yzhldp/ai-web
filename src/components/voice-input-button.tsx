"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const target = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return target.SpeechRecognition ?? target.webkitSpeechRecognition ?? null;
}

/**
 * 浏览器语音输入按钮（Web Speech API）
 * 识别结果追加到对应输入框；不支持的浏览器给出降级提示。
 */
export function VoiceInputButton({
  onTranscript,
  label,
  className,
}: {
  onTranscript: (text: string) => void;
  label: string;
  className?: string;
}) {
  const { lang, t } = useLanguage();
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTextRef = useRef("");

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort?.();
      recognitionRef.current = null;
    };
  }, []);

  function startListening() {
    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      toast.error(t("当前浏览器不支持语音输入，请使用 Chrome / Edge"));
      return;
    }
    if (recognitionRef.current) {
      recognitionRef.current.abort?.();
      recognitionRef.current = null;
    }

    const recognition = new Ctor();
    recognition.lang = lang === "en" ? "en-US" : "zh-CN";
    recognition.interimResults = false;
    recognition.continuous = false;
    finalTextRef.current = "";

    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        const alternative = result?.[0];
        if (alternative?.transcript) transcript += alternative.transcript;
      }
      const cleaned = transcript.trim();
      if (cleaned) finalTextRef.current = cleaned;
    };
    recognition.onerror = (event) => {
      const code = event.error ?? "";
      if (code !== "aborted" && code !== "no-speech") {
        toast.error(t("语音输入失败，请检查麦克风权限"));
      }
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      const text = finalTextRef.current.trim();
      if (text) {
        onTranscript(text);
        toast.success(t("已追加语音内容"));
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setListening(false);
      toast.error(t("语音输入失败，请检查麦克风权限"));
    }
  }

  function stopListening() {
    recognitionRef.current?.stop();
  }

  const ariaLabel = listening
    ? t("停止语音输入")
    : t("语音输入：{field}", { field: label });

  return (
    <button
      type="button"
      onClick={listening ? stopListening : startListening}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
        listening
          ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300"
          : "border-border/70 bg-background/70 text-muted-foreground hover:border-primary/40 hover:text-primary",
        className
      )}
    >
      {listening ? (
        <MicOff className="h-3 w-3 animate-pulse" />
      ) : (
        <Mic className="h-3 w-3" />
      )}
      {listening ? t("正在聆听...") : t("语音输入")}
    </button>
  );
}
