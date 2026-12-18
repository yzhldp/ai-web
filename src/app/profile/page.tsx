import { redirect } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { ProfileView } from "@/components/profile-view";
import { PageBackdrop } from "@/components/tech-backdrop";
import { getCurrentUser } from "@/lib/auth";

/**
 * 个人主页 /profile（需登录鉴权）
 */
export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <PageBackdrop />
      <Navbar />
      <div className="relative">
        <ProfileView initialUser={user} />
      </div>
    </div>
  );
}
