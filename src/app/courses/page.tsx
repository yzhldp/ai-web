import { Navbar } from "@/components/navbar";
import { PageBackdrop } from "@/components/tech-backdrop";
import { CourseCenter } from "@/components/course-center";
import { getServerLanguage } from "@/lib/i18n-server";
import { translate } from "@/lib/i18n";

export async function generateMetadata() {
  const lang = await getServerLanguage();
  return {
    title: `${translate(lang, "课程与导师空间")} - ${translate(lang, "创意雏形合成助手")}`,
  };
}

/** 课程与导师空间 /courses（需登录鉴权） */
export default function CoursesPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <PageBackdrop />
      <Navbar />
      <main className="relative mx-auto max-w-6xl px-4 pb-16 pt-32 lg:pt-24">
        <CourseCenter />
      </main>
    </div>
  );
}
