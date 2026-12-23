import type { Metadata } from "next";
import { Toaster } from "sonner";
import { FloatingAssistant } from "@/components/floating-assistant";
import { GlobalApiKeyButton } from "@/components/global-api-key";
import { ThemeProvider } from "@/components/theme-provider";
import { LanguageProvider } from "@/components/language-provider";
import { getServerLanguage } from "@/lib/i18n-server";
import { translate } from "@/lib/i18n";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getServerLanguage();
  return {
    title: translate(lang, "创意雏形合成助手"),
    description: translate(
      lang,
      "输入痛点、需求、奇思妙想，AI 帮你整合生成完整的项目雏形规划"
    ),
  };
}

/** 在首屏渲染前应用主题，避免明暗主题闪烁 */
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('theme');if(t!=='dark'&&t!=='light'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}if(t==='dark'){document.documentElement.classList.add('dark');}document.documentElement.style.colorScheme=t;}catch(e){}})();`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lang = await getServerLanguage();

  return (
    <html
      lang={lang === "en" ? "en" : "zh-CN"}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
          <LanguageProvider initialLang={lang}>
            {children}
            {/* 每个页面都可见的悬浮助手「点子」 */}
            <FloatingAssistant />
            {/* 每个页面都可见的自带 API Key 配置入口 */}
            <GlobalApiKeyButton />
            {/* 全局 toast 提示 */}
            <Toaster position="top-center" richColors />
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
