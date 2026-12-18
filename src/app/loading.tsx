import { getServerI18n } from "@/lib/i18n-server";

/**
 * 全局加载骨架屏
 * 路由切换时先展示页面结构，减少白屏与布局跳动。
 */
export default async function Loading() {
  const { t } = await getServerI18n();
  return (
    <div className="min-h-screen bg-background" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{t("页面加载中")}</span>
      <div className="h-16 border-b bg-card/60" />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-32 lg:pt-24">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="mt-3 h-4 w-full max-w-md animate-pulse rounded bg-muted/70" />
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="rounded-2xl border bg-card/70 p-5">
              <div className="h-5 w-24 animate-pulse rounded-full bg-muted" />
              <div className="mt-4 h-4 w-full animate-pulse rounded bg-muted/70" />
              <div className="mt-2 h-4 w-4/5 animate-pulse rounded bg-muted/70" />
              <div className="mt-6 h-px bg-border" />
              <div className="mt-3 h-4 w-20 animate-pulse rounded bg-muted" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
