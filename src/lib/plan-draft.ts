/**
 * 灵感模板草稿：首页模板写入 localStorage，工作台读取后自动填入并清除。
 */

export const PLAN_DRAFT_KEY = "plan-template-draft";

export interface PlanDraft {
  mode: "tool" | "business";
  title: string;
  painPoint: string;
  demand: string;
  idea: string;
}

export function parsePlanDraft(raw: string | null): PlanDraft | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<PlanDraft> | null;
    if (!data || (data.mode !== "tool" && data.mode !== "business")) {
      return null;
    }
    return {
      mode: data.mode,
      title: typeof data.title === "string" ? data.title : "",
      painPoint: typeof data.painPoint === "string" ? data.painPoint : "",
      demand: typeof data.demand === "string" ? data.demand : "",
      idea: typeof data.idea === "string" ? data.idea : "",
    };
  } catch {
    return null;
  }
}

export function savePlanDraft(draft: PlanDraft) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PLAN_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // 存储不可用时忽略
  }
}

/** 读取并清除与当前模式匹配的草稿 */
export function takePlanDraft(mode: "tool" | "business"): PlanDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const draft = parsePlanDraft(window.localStorage.getItem(PLAN_DRAFT_KEY));
    if (!draft || draft.mode !== mode) return null;
    window.localStorage.removeItem(PLAN_DRAFT_KEY);
    return draft;
  } catch {
    return null;
  }
}
