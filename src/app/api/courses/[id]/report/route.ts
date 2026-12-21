import { getCurrentUser } from "@/lib/auth";
import { loadCourseDetail } from "@/lib/course/server";
import { buildCourseReport } from "@/lib/course/report";

export const dynamic = "force-dynamic";

/** GET /api/courses/[id]/report —— 导出课程过程评估 Markdown 报告（仅课程教师） */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "未登录" }, { status: 401 });
  }

  const result = await loadCourseDetail(id, user.id);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }
  if (result.detail.course.role !== "teacher") {
    return Response.json(
      { error: "仅课程教师可导出过程评估报告" },
      { status: 403 }
    );
  }

  const markdown = buildCourseReport(result.detail);
  const filename = `${result.detail.course.name}-过程评估报告.md`.replace(
    /[\\/:*?"<>|]/g,
    "_"
  );
  return new Response(markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="course-report.md"; filename*=UTF-8''${encodeURIComponent(
        filename
      )}`,
      "Cache-Control": "no-store",
    },
  });
}
