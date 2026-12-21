import type {
  ExecutionCheckin,
  ExecutionMaterial,
  ExecutionTask,
} from "@prisma/client";
import {
  parseMaterialRefs,
  parseStringArray,
  type ExecutionCheckinView,
  type ExecutionMaterialCategory,
  type ExecutionMaterialView,
  type ExecutionTaskStatus,
  type ExecutionTaskView,
  type VerificationSource,
} from "./shared";

export interface SerializableResource {
  id: string;
  kind: string;
  mimeType: string;
  fileName: string;
  size: number;
}

export function serializeCheckin(checkin: ExecutionCheckin): ExecutionCheckinView {
  return {
    id: checkin.id,
    note: checkin.note,
    evidenceUrl: checkin.evidenceUrl,
    score: checkin.score,
    passed: checkin.passed,
    summary: checkin.summary,
    strengths: parseStringArray(checkin.strengths),
    suggestions: parseStringArray(checkin.suggestions),
    source: (checkin.source === "local" ? "local" : "ai") as VerificationSource,
    provider: checkin.provider,
    model: checkin.model,
    createdAt: checkin.createdAt.toISOString(),
  };
}

export function serializeTask(
  task: ExecutionTask & { checkins?: ExecutionCheckin[] }
): ExecutionTaskView {
  const latest = task.checkins?.[0] ?? null;
  const status: ExecutionTaskStatus =
    task.status === "completed" || task.status === "needs_work"
      ? task.status
      : "todo";
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    phase: task.phase,
    tutorial: task.tutorial ?? "",
    steps: parseStringArray(task.steps),
    materialRefs: parseMaterialRefs(task.materialRefs),
    sortOrder: task.sortOrder,
    status,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
    latestCheckin: latest ? serializeCheckin(latest) : null,
  };
}

export function serializeMaterial(
  material: ExecutionMaterial,
  resource?: SerializableResource | null
): ExecutionMaterialView {
  return {
    id: material.id,
    title: material.title,
    category: (material.category === "resource"
      ? "resource"
      : "learning") as ExecutionMaterialCategory,
    url: material.url || null,
    content: material.content,
    file: resource
      ? {
          resourceId: resource.id,
          kind: resource.kind,
          mimeType: resource.mimeType,
          fileName: resource.fileName,
          size: resource.size,
          url: `/api/resources/${resource.id}/file`,
        }
      : null,
    createdAt: material.createdAt.toISOString(),
    updatedAt: material.updatedAt.toISOString(),
  };
}
