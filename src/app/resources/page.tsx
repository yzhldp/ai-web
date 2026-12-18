import { Navbar } from "@/components/navbar";
import { ResourceLibrary } from "@/components/resource-library";
import { PageBackdrop } from "@/components/tech-backdrop";
import { getServerLanguage } from "@/lib/i18n-server";
import { translate } from "@/lib/i18n";

export async function generateMetadata() {
  const lang = await getServerLanguage();
  return {
    title: `${translate(lang, "资源库")} - ${translate(lang, "创意雏形合成助手")}`,
  };
}

/** 资源库页 /resources（需登录鉴权） */
export default function ResourcesPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <PageBackdrop />
      <Navbar />
      <main className="relative mx-auto max-w-6xl px-4 pb-16 pt-32 lg:pt-24">
        <ResourceLibrary />
      </main>
    </div>
  );
}
