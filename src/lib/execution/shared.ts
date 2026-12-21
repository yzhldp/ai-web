/** 方案执行工作区公共类型与纯函数（客户端 / 服务端均可引用） */

export type ExecutionTaskStatus = "todo" | "completed" | "needs_work";
export type ExecutionMaterialCategory = "learning" | "resource";
export type VerificationSource = "ai" | "local";
export type BuiltInMaterialKind = "image" | "pdf" | "doc" | "link";

export interface TaskMaterialRef {
  source: "builtin" | "material";
  id: string;
}

export interface GeneratedExecutionTask {
  title: string;
  description: string;
  phase: string;
  tutorial?: string;
  steps?: string[];
  builtinMaterialIds?: string[];
}

export interface PreparedExecutionTask extends GeneratedExecutionTask {
  tutorial: string;
  steps: string[];
  materialRefs: TaskMaterialRef[];
}

export interface ExecutionVerifyReport {
  score: number;
  passed: boolean;
  summary: string;
  strengths: string[];
  suggestions: string[];
}

export interface ExecutionCheckinView {
  id: string;
  note: string;
  evidenceUrl: string | null;
  score: number;
  passed: boolean;
  summary: string;
  strengths: string[];
  suggestions: string[];
  source: VerificationSource;
  provider: string | null;
  model: string | null;
  createdAt: string;
}

export interface ExecutionTaskView {
  id: string;
  title: string;
  description: string;
  phase: string;
  tutorial: string;
  steps: string[];
  materialRefs: TaskMaterialRef[];
  sortOrder: number;
  status: ExecutionTaskStatus;
  createdAt: string;
  updatedAt: string;
  latestCheckin: ExecutionCheckinView | null;
}

export interface ExecutionMaterialFile {
  resourceId: string;
  kind: string;
  mimeType: string;
  fileName: string;
  size: number;
  url: string;
}

export interface ExecutionMaterialView {
  id: string;
  title: string;
  category: ExecutionMaterialCategory;
  url: string | null;
  content: string;
  file: ExecutionMaterialFile | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExecutionWorkspaceSummary {
  id: string;
  planId: string;
  title: string;
  mode: string;
  createdAt: string;
  updatedAt: string;
  taskCount: number;
  completedCount: number;
  materialCount: number;
}

export interface ExecutionWorkspaceDetail {
  id: string;
  planId: string;
  title: string;
  mode: string;
  createdAt: string;
  updatedAt: string;
  plan: {
    id: string;
    mode: string;
    painPoint: string;
    demand: string;
    idea: string;
    updatedAt: string;
  };
  tasks: ExecutionTaskView[];
  materials: ExecutionMaterialView[];
}

export function clampScore(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(100, Math.max(0, Math.round(num)));
}

/** 仅允许 http / https 链接，避免 javascript: 等危险协议 */
export function isSafeHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** 截断文本并统一去除多余空白 */
export function truncateText(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

/** 安全解析字符串数组 JSON */
export function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 6);
  } catch {
    return [];
  }
}

/** 安全解析任务关联资料引用 JSON */
export function parseMaterialRefs(raw: string | null | undefined): TaskMaterialRef[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const refs: TaskMaterialRef[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const source = record.source === "material" ? "material" : record.source === "builtin" ? "builtin" : null;
      const id = typeof record.id === "string" ? record.id.trim() : "";
      if (!source || !id) continue;
      const key = `${source}:${id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      refs.push({ source, id });
      if (refs.length >= 8) break;
    }
    return refs;
  } catch {
    return [];
  }
}
