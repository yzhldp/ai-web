import { Navbar } from "@/components/navbar";
import { PageBackdrop } from "@/components/tech-backdrop";
import { ExecutionWorkspace } from "@/components/execution-workspace";
import { getServerLanguage } from "@/lib/i18n-server";
import { translate } from "@/lib/i18n";

export async function generateMetadata() {
  const lang = await getServerLanguage();
  return {
    title: `${translate(lang, "方案执行工作区")} - ${translate(lang, "创意雏形合成助手")}`,
  };
}

/**
 * 方案执行工作区 /execution（需登录鉴权）
 * 支持 ?plan=xxx 直接定位到指定方案的执行工作区
 */
export default async function ExecutionPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>;
}) {
  const query = await searchParams;
  const planId = Array.isArray(query.plan) ? query.plan[0] : query.plan;

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <PageBackdrop />
      <Navbar />
      <main className="relative mx-auto max-w-6xl px-4 pb-16 pt-32 lg:pt-24">
        <ExecutionWorkspace initialPlanId={planId} />
      </main>
    </div>
  );
}
