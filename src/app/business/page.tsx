import { Navbar } from "@/components/navbar";
import { PlanWorkspace } from "@/components/plan-workspace";
import { PageBackdrop } from "@/components/tech-backdrop";
import { loadInitialPlan } from "@/lib/plan-load";

/**
 * 创业创新页 /business（需登录鉴权）
 * 支持 ?plan=xxx 载入历史方案继续迭代
 */
export default async function BusinessPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>;
}) {
  const query = await searchParams;
  const planId = Array.isArray(query.plan) ? query.plan[0] : query.plan;
  const initialPlan = await loadInitialPlan("business", planId);

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <PageBackdrop />
      <Navbar />
      <main className="relative mx-auto max-w-6xl px-4 pb-16 pt-32 lg:pt-24">
        <PlanWorkspace mode="business" initialPlan={initialPlan} />
      </main>
    </div>
  );
}
