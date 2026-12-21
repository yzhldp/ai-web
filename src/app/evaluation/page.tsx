import { Navbar } from "@/components/navbar";
import { PageBackdrop } from "@/components/tech-backdrop";
import { EvaluationCenter } from "@/components/evaluation-center";
import { getServerLanguage } from "@/lib/i18n-server";
import { translate } from "@/lib/i18n";

export async function generateMetadata() {
  const lang = await getServerLanguage();
  return {
    title: `${translate(lang, "评测中心")} - ${translate(lang, "创意雏形合成助手")}`,
  };
}

/** 评测中心 /evaluation（需登录鉴权） */
export default function EvaluationPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <PageBackdrop />
      <Navbar />
      <main className="relative mx-auto max-w-6xl px-4 pb-16 pt-32 lg:pt-24">
        <EvaluationCenter />
      </main>
    </div>
  );
}
