import { cookies } from "next/headers";
import {
  normalizeLanguage,
  translate,
  type Language,
} from "@/lib/i18n";

/** 读取当前请求语言（来自 cookie，默认中文） */
export async function getServerLanguage(): Promise<Language> {
  const cookieStore = await cookies();
  return normalizeLanguage(cookieStore.get("lang")?.value);
}

/** 服务端组件使用的翻译函数 */
export async function getServerI18n() {
  const lang = await getServerLanguage();
  return {
    lang,
    t: (text: string, vars?: Record<string, string | number>) =>
      translate(lang, text, vars),
  };
}
