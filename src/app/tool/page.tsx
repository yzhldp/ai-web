import { Navbar } from "@/components/navbar";
import { PlanWorkspace } from "@/components/plan-workspace";
import { PageBackdrop } from "@/components/tech-backdrop";

/**
 * 工具创新页 /tool（需登录鉴权）
 */
export default function ToolPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <PageBackdrop />
      <Navbar />
      <main className="relative mx-auto max-w-6xl px-4 pb-16 pt-32 lg:pt-24">
        <PlanWorkspace mode="tool" />
      </main>
    </div>
  );
}
