import { generateTextWithFailover } from "@/lib/ai/failover";
import { resolveProvidersForUser } from "@/lib/ai/user-providers";
import { writeAudit } from "@/lib/audit";
import { maskPII } from "@/lib/safety";
import type {
  ExecutionVerifyReport,
  PreparedExecutionTask,
} from "./shared";
import {
  buildTaskGenerationPrompt,
  fallbackTasksFromPlan,
  parseGeneratedTasks,
  type ExecutionPlanContext,
} from "./tasks";
import {
  enrichExecutionTasks,
  type MatchableWorkspaceMaterial,
} from "./library";
import {
  buildVerifyPrompts,
  localVerifyTask,
  parseVerifyResult,
  type TaskVerificationInput,
} from "./verify";

export interface TaskGenerationOutcome {
  tasks: PreparedExecutionTask[];
  source: "ai" | "local";
  warning?: string;
}

export interface TaskVerificationOutcome {
  report: ExecutionVerifyReport;
  source: "ai" | "local";
  provider?: string;
  model?: string;
  warning?: string;
}

/**
 * 调用用户可用模型拆解方案任务，并为每个任务补齐教程、步骤与匹配的资料。
 * 未配置模型或调用失败时，降级为按方案 Markdown 结构提取任务。
 */
export async function generateTasksForUser(
  userId: string,
  plan: ExecutionPlanContext,
  workspaceMaterials: MatchableWorkspaceMaterial[] = []
): Promise<TaskGenerationOutcome> {
  try {
    const providers = await resolveProvidersForUser(userId);
    if (!providers.length) throw new Error("未配置可用模型");
    const { system, prompt } = buildTaskGenerationPrompt(plan);
    const startedAt = Date.now();
    const result = await generateTextWithFailover({
      system,
      prompt,
      temperature: 0.3,
      timeoutMs: 35000,
      providers,
    });
    const tasks = parseGeneratedTasks(result.value);
    if (!tasks.length) throw new Error("模型返回的任务格式无效");

    await writeAudit({
      userId,
      action: "execution_tasks",
      mode: plan.mode,
      success: true,
      inputChars: prompt.length,
      latencyMs: Date.now() - startedAt,
      totalTokens: result.usage.totalTokens,
      provider: result.provider.id,
      model: result.provider.model,
      fallbacks: result.attempts.filter((item) => !item.ok).length,
      preview: maskPII(plan.painPoint || plan.demand || plan.content.slice(0, 80)).slice(0, 120),
    });
    return {
      tasks: enrichExecutionTasks(tasks, workspaceMaterials),
      source: "ai",
    };
  } catch (error) {
    console.warn("[execution] AI 拆解任务失败，降级为本地规则:", error);
    return {
      tasks: enrichExecutionTasks(fallbackTasksFromPlan(plan), workspaceMaterials),
      source: "local",
      warning: "AI 拆解暂不可用，已按方案结构生成基础任务，可手动添加或稍后重试。",
    };
  }
}

/** 调用用户可用模型检验打卡成果；失败或无模型时降级为本地规则校验 */
export async function verifyTaskForUser(
  userId: string,
  input: TaskVerificationInput & { mode?: string }
): Promise<TaskVerificationOutcome> {
  try {
    const providers = await resolveProvidersForUser(userId);
    if (!providers.length) throw new Error("未配置可用模型");
    const { system, prompt } = buildVerifyPrompts(input);
    const startedAt = Date.now();
    const result = await generateTextWithFailover({
      system,
      prompt,
      temperature: 0.2,
      timeoutMs: 35000,
      providers,
    });
    const report = parseVerifyResult(result.value);
    if (!report) throw new Error("模型返回的检验结果格式无效");

    await writeAudit({
      userId,
      action: "execution_verify",
      mode: input.mode,
      success: true,
      inputChars: input.note.length,
      latencyMs: Date.now() - startedAt,
      totalTokens: result.usage.totalTokens,
      provider: result.provider.id,
      model: result.provider.model,
      fallbacks: result.attempts.filter((item) => !item.ok).length,
      preview: maskPII(input.note).slice(0, 120),
    });
    return {
      report,
      source: "ai",
      provider: result.provider.id,
      model: result.provider.model,
    };
  } catch (error) {
    console.warn("[execution] AI 成果检验失败，降级为本地规则:", error);
    return {
      report: localVerifyTask(input),
      source: "local",
      warning: "AI 检验暂不可用，已使用本地规则完成基础校验。",
    };
  }
}
