/**
 * Critic + Reviser：自我评审与自动修订
 *
 * 在初稿与质检报告生成后，由同一结构化调用完成评审与修订：
 * - 只有深度模式且存在可改进空间时触发；
 * - 修订稿需重新经过安全清理与引用校验；
 * - 复评分数未提升时自动保留初稿，避免越改越差。
 */
import { z } from "zod";
import type { AgentRevision, PlanAnalysis, QualityReport } from "./types";

export const revisionSchema = z.object({
  decision: z.enum(["revise", "pass"]).default("revise"),
  summary: z.string().max(400).default(""),
  critique: z.array(z.string().max(240)).max(8).default([]),
  changedSections: z.array(z.string().max(80)).max(10).default([]),
  content: z.string().max(60000).optional().default(""),
});

export type RevisionOutput = z.infer<typeof revisionSchema>;

export function averageQualityScore(quality?: QualityReport | null): number {
  if (!quality?.dimensions.length) return 0;
  const sum = quality.dimensions.reduce((acc, item) => acc + item.score, 0);
  return Math.round(sum / quality.dimensions.length);
}

/** 深度模式下，只要质检未达优秀或存在改进建议，就触发 Critic 自评审 */
export function shouldTriggerRevision(
  quality: QualityReport | null,
  deep: boolean
): boolean {
  if (!deep || !quality) return false;
  return averageQualityScore(quality) < 92 || quality.suggestions.length > 0;
}

export function buildRevisionPrompt(input: {
  content: string;
  quality: QualityReport;
  analysis: PlanAnalysis;
  mode: "tool" | "business";
}): { system: string; prompt: string } {
  const system = `你是项目规划 Agent 的 Critic（评审专家）与 Reviser（修订专家）。
你的职责：对照需求解析与五维质检报告，找出当前方案的具体薄弱点，并直接产出修订后的完整方案。

评审标准：
1. 需求覆盖度：是否回应痛点、需求与奇思妙想；
2. 技术可行性：技术选型与架构是否具体、合理；
3. 落地可执行性：排期、里程碑、验收标准是否可执行；
4. 创新性：是否有明确差异化与亮点；
5. 风险完整性：是否识别关键风险并给出可执行对策；
6. 引用与事实：保留合理的 [编号] 引用，不得编造来源或数据。

请严格输出 JSON 对象，不要输出解释文字或 Markdown 围栏，格式：
{"decision":"revise","summary":"一句话说明修订重点","critique":["指出当前方案的具体问题"],"changedSections":["修改的章节名"],"content":"修订后的完整 Markdown 方案"}
要求：
- 只要存在可改进空间，decision 必须为 revise，并在 content 中输出修订后的完整方案；
- 保留原方案合理结构与有效内容，重点补强质检指出的薄弱项；
- 不得只输出修改片段，不要删减必要章节；
- 全文控制在 1400-2600 字；
- 文末保留声明行：> 本方案由 AI 生成，仅为创意参考，不代表绝对可行性。`;

  const prompt = `模式：${input.mode === "business" ? "创业项目规划" : "软件开发规划"}

【需求解析】
${JSON.stringify(input.analysis)}

【初稿质检报告】
${JSON.stringify(input.quality)}

【当前方案初稿】
${input.content.slice(0, 16000)}

请完成评审与修订，并输出 JSON。`;

  return { system, prompt };
}

export interface NormalizedRevision {
  applied: boolean;
  reason: string;
  summary: string;
  critique: string[];
  changedSections: string[];
  revisedContent: string;
}

/** 校验并规范化 Critic/Reviser 输出 */
export function normalizeRevisionOutput(
  output: RevisionOutput,
  originalContent: string
): NormalizedRevision {
  const critique = output.critique.map((item) => item.trim()).filter(Boolean).slice(0, 6);
  const changedSections = output.changedSections
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);
  const summary = output.summary.trim().slice(0, 240);
  const content = output.content.trim();

  if (output.decision !== "revise") {
    return {
      applied: false,
      reason: "Critic 判断当前方案已达标，保留初稿",
      summary: summary || "方案已通过自评审",
      critique,
      changedSections: [],
      revisedContent: originalContent,
    };
  }
  if (content.length < 300) {
    return {
      applied: false,
      reason: "修订稿内容过短，保留初稿",
      summary: summary || "修订稿校验未通过",
      critique,
      changedSections: [],
      revisedContent: originalContent,
    };
  }
  if (content === originalContent.trim()) {
    return {
      applied: false,
      reason: "修订稿与初稿一致，无需替换",
      summary: summary || "未产生实际修订",
      critique,
      changedSections: [],
      revisedContent: originalContent,
    };
  }
  return {
    applied: true,
    reason: "Critic 发现可提升项，已生成修订稿",
    summary: summary || "针对质检薄弱项完成修订",
    critique,
    changedSections,
    revisedContent: content,
  };
}

/** 组装最终可展示/持久化的修订结果 */
export function buildAgentRevision(input: {
  normalized: NormalizedRevision;
  originalContent: string;
  revisedContent: string;
  beforeScore: number;
  afterScore: number;
  beforeQuality: QualityReport | null;
  afterQuality: QualityReport | null;
  keptOriginal?: boolean;
}): AgentRevision {
  const applied = input.normalized.applied && !input.keptOriginal;
  return {
    applied,
    reason: input.keptOriginal
      ? "修订稿复评分数未提升，已自动保留初稿"
      : input.normalized.reason,
    summary: input.normalized.summary,
    critique: input.normalized.critique,
    changedSections: applied ? input.normalized.changedSections : [],
    beforeScore: input.beforeScore,
    afterScore: input.keptOriginal ? input.beforeScore : input.afterScore,
    originalContent: input.originalContent,
    revisedContent: applied ? input.revisedContent : input.originalContent,
    beforeQuality: input.beforeQuality,
    afterQuality: applied ? input.afterQuality : input.beforeQuality,
  };
}

/** 记录进 AgentRun 的轻量修订元数据（不含全文） */
export function revisionMetadata(revision: AgentRevision) {
  return {
    applied: revision.applied,
    reason: revision.reason,
    summary: revision.summary,
    critique: revision.critique,
    changedSections: revision.changedSections,
    beforeScore: revision.beforeScore,
    afterScore: revision.afterScore,
  };
}
