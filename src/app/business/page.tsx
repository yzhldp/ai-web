import { Navbar } from "@/components/navbar";
import { PlanWorkspace } from "@/components/plan-workspace";
import { PageBackdrop } from "@/components/tech-backdrop";

/**
 * 创业创新页 /business（需登录鉴权）
 */
export default function BusinessPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <PageBackdrop />
      <Navbar />
      <main className="relative mx-auto max-w-6xl px-4 pb-16 pt-32 lg:pt-24">
        <PlanWorkspace mode="business" />
      </main>
    </div>
  );
}
