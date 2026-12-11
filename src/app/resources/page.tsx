import { Navbar } from "@/components/navbar";
import { ResourceLibrary } from "@/components/resource-library";

export const metadata = {
  title: "资源库 - 创意雏形合成助手",
};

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
