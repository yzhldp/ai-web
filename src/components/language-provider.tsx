"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  normalizeLanguage,
  translate,
  type Language,
} from "@/lib/i18n";

interface LanguageContextValue {
  lang: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: (text: string, vars?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const COOKIE_NAME = "lang";
const STORAGE_KEY = "lang";

function persistLanguage(lang: Language) {
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
  document.cookie = `${COOKIE_NAME}=${lang}; path=/; max-age=31536000; samesite=lax`;
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // 忽略存储失败
  }
}

/** 中英文语言 Provider：写入 cookie + localStorage，并刷新服务端组件文案 */
export function LanguageProvider({
  initialLang = "zh",
  children,
}: {
  initialLang?: Language;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [lang, setLangState] = useState<Language>(normalizeLanguage(initialLang));

  useEffect(() => {
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
  }, [lang]);

  const setLanguage = useCallback(
    (next: Language) => {
      const normalized = normalizeLanguage(next);
      setLangState(normalized);
      persistLanguage(normalized);
      router.refresh();
    },
    [router]
  );

  const toggleLanguage = useCallback(() => {
    setLanguage(lang === "zh" ? "en" : "zh");
  }, [lang, setLanguage]);

  const t = useCallback(
    (text: string, vars?: Record<string, string | number>) =>
      translate(lang, text, vars),
    [lang]
  );

  const value = useMemo(
    () => ({ lang, setLanguage, toggleLanguage, t }),
    [lang, setLanguage, toggleLanguage, t]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage 必须在 LanguageProvider 内使用");
  }
  return context;
}
