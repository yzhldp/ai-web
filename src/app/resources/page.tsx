import { Navbar } from "@/components/navbar";
import { ResourceLibrary } from "@/components/resource-library";
import { getServerLanguage } from "@/lib/i18n-server";
import { translate } from "@/lib/i18n";

export function generateMetadata() {
  const lang = getServerLanguage();
  return {
    title: `${translate(lang, "资源库")} - ${translate(lang, "创意雏形合成助手")}`,
  };
}

/** 资源库页 /resources（需登录鉴权） */
export default function ResourcesPage() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-24">
        <ResourceLibrary />
      </main>
    </div>
  );
}
