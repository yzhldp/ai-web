/**
 * Agent 工作流编排器
 *
 * 显式状态机：需求解析 → 知识检索 → 工具推理 → 方案生成 → 质检与架构图。
 * 每个阶段都通过 emit 推送结构化事件，前端据此渲染可观测时间线；
 * 任一阶段失败均有降级路径，只有「方案生成」失败才会中断。
 */

import { jsonSchema, tool as aiTool, type ToolSet } from "ai";
import { hasVisionModel } from "@/lib/ai";
import {
  formatMultimodalInsight,
  type MultimodalInsight,
} from "@/lib/multimodal/insight";
import { analyzeImageDataUrl } from "@/lib/multimodal/vision";
import {
  buildMediaPromptContext,
  type MediaAttachment,
} from "@/lib/multimodal/media";
import {
  generateJSONWithFailover,
  generateTextWithFailover,
  streamTextWithFailover,
  type ProviderAttempt,
} from "@/lib/ai/failover";
import type { ModelProvider } from "@/lib/ai/providers";
import { resolveProvidersForUser } from "@/lib/ai/user-providers";
import { isContentGrounded, searchKnowledge, tokenize } from "@/lib/rag";
import { searchUserResources } from "@/lib/resources/search";
import { inspectOutput, sanitizeOutput, validateCitations } from "@/lib/safety";
import {
  analysisSchema,
  qualitySchema,
  STAGE_LABELS,
  type AgentDecision,
  type AgentEvent,
  type AgentResult,
  type AgentRevision,
  type AgentStage,
  type AgentUsage,
  type PlanAnalysis,
  type QualityReport,
  type SourceRef,
  type ToolTrace,
} from "./types";
import {
  buildAnalysisPrompt,
  buildGroundedSystemPrompt,
  buildGroundedUserPrompt,
  buildQualityPrompt,
  buildToolSystemPrompt,
  buildToolUserPrompt,
  fallbackQuality,
  normalizeMermaid,
} from "./prompts";
import {
  estimateSchedule,
  planningTools,
  recommendTechStack,
  riskChecklist,
  summarizeRisks,
  summarizeSchedule,
  summarizeTech,
} from "./tools";
import {
  decideAgentStrategy,
  mergeSourceRefs,
  shouldExpandRetrieval,
} from "./strategy";
import {
  callExternalMcpTool,
  listExternalMcpTools,
} from "@/lib/mcp/client";
import {
  averageQualityScore,
  buildAgentRevision,
  buildRevisionPrompt,
  normalizeRevisionOutput,
  revisionSchema,
  shouldTriggerRevision,
} from "./revision";

export interface RunAgentInput {
  /** 当前用户 ID，用于读取用户自带 Key 与资源库 */
  userId: string;
  mode: "tool" | "business";
  painPoint: string;
  demand: string;
  idea: string;
  deep: boolean;
  imageDataUrl?: string | null;
  /** 音频 / 视频素材元数据（视频关键帧故事板通过 imageDataUrl 传入） */
  media?: MediaAttachment | null;
  /** 客户端断连信号，用于中止模型调用 */
  signal?: AbortSignal;
  /** generate：新建方案；iterate：基于当前方案迭代 */
  action?: "generate" | "iterate";
  /** 迭代补充需求 */
  instruction?: string;
  /** 迭代所基于的当前方案全文 */
  context?: string;
  /** 用户指定的优先供应商（auto 表示自动选择） */
  preferredProvider?: string;
  emit: (event: AgentEvent) => void;
}

const DOMAIN_HINTS: { domain: string; keywords: string[] }[] = [
  { domain: "教育", keywords: ["教育", "学习", "课程", "考试", "题库", "学生", "教师", "校园"] },
  { domain: "医疗健康", keywords: ["医疗", "健康", "问诊", "病历", "医院", "康复", "患者"] },
  { domain: "电商零售", keywords: ["电商", "商城", "购物", "订单", "支付", "商品", "店铺"] },
  { domain: "办公效率", keywords: ["办公", "协作", "文档", "会议", "企业", "效率", "知识库"] },
  { domain: "本地生活", keywords: ["本地", "外卖", "餐饮", "门店", "预约", "到店"] },
  { domain: "社交内容", keywords: ["社交", "社区", "内容", "创作者", "互动", "分享"] },
];

function emptyUsage(): AgentUsage {
  return { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
}

function addUsage(target: AgentUsage, usage?: Partial<AgentUsage> | null) {
  if (!usage) return;
  const count = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
  const promptTokens = count(usage.promptTokens);
  const completionTokens = count(usage.completionTokens);
  const totalTokens = count(usage.totalTokens);
  target.promptTokens += promptTokens;
  target.completionTokens += completionTokens;
  target.totalTokens += totalTokens > 0 ? totalTokens : promptTokens + completionTokens;
}

/** 无模型可用时的启发式需求解析，保证流程可继续 */
export function heuristicAnalysis(input: {
  painPoint: string;
  demand: string;
  idea: string;
  instruction?: string;
  context?: string;
}): PlanAnalysis {
  const raw = [input.painPoint, input.demand, input.idea, input.instruction, input.context?.slice(0, 2000)]
    .filter(Boolean)
    .join("\n");
  const sentences = raw
    .split(/[。！？!?；;\n]/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2);

  const domain =
    DOMAIN_HINTS.find((hint) => hint.keywords.some((keyword) => raw.includes(keyword)))?.domain ??
    "通用工具";

  const targetPool = ["学生", "教师", "企业员工", "商家", "开发者", "管理者", "患者", "家长", "自由职业者"];
  const targetUsers = targetPool.filter((user) => raw.includes(user)).slice(0, 4);

  const frequencies = new Map<string, number>();
  for (const token of tokenize(raw)) {
    if (token.length < 2 && !/[\u4e00-\u9fa5]/.test(token)) continue;
    frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
  }
  const keywords = Array.from(frequencies.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([token]) => token);

  return {
    summary: (sentences[0] ?? "用户希望整合零散想法形成完整方案").slice(0, 40),
    domain,
    targetUsers: targetUsers.length ? targetUsers : ["目标用户"],
    painPoints: sentences.slice(0, 4).length ? sentences.slice(0, 4) : ["需求尚未明确"],
    keyFeatures: sentences.slice(0, 6).length ? sentences.slice(0, 6) : ["核心功能待细化"],
    constraints: /预算|成本|经费/.test(raw)
      ? ["存在预算约束"]
      : /时间|周期|上线/.test(raw)
        ? ["存在时间约束"]
        : [],
    keywords: keywords.length ? keywords : [domain, "产品规划"],
  };
}

/** 汇总工具执行结果，控制回填长度 */
function summarizeToolResult(name: string, result: unknown): string {
  if (typeof result === "string") {
    return result.replace(/\s+/g, " ").slice(0, 320);
  }
  if (Array.isArray(result)) {
    return `检索到 ${result.length} 条知识库依据`;
  }
  if (result && typeof result === "object") {
    const record = result as Record<string, unknown>;
    if (typeof record.summary === "string") return record.summary;
    if (Array.isArray(record.items)) {
      return record.items
        .slice(0, 4)
        .map((item) => JSON.stringify(item))
        .join("；")
        .slice(0, 400);
    }
  }
  return JSON.stringify(result ?? "").slice(0, 300);
}

async function analyzeRequirements(
  input: RunAgentInput,
  imageInsight: string | null,
  mediaContext: string | null,
  warnings: string[],
  providers: ModelProvider[]
): Promise<{ analysis: PlanAnalysis; usage: AgentUsage; attempts: ProviderAttempt[] }> {
  const usage = emptyUsage();
  try {
    // JSON 提示词 + Zod 校验；任一供应商失败或结构不合法都会自动切换
    const result = await generateJSONWithFailover({
      schema: analysisSchema,
      temperature: 0.2,
      timeoutMs: 45000,
      signal: input.signal,
      providers,
      preferredProvider: input.preferredProvider,
      prompt: `${buildAnalysisPrompt({ ...input, imageInsight, mediaContext })}

只输出一个 JSON 对象，不要输出解释、Markdown 代码围栏或其他文字。JSON 字段必须包含：summary、domain、targetUsers、painPoints、keyFeatures、constraints、keywords。`,
    });
    addUsage(usage, result.usage);
    return { analysis: result.value, usage, attempts: result.attempts };
  } catch (error) {
    warnings.push("需求解析模型调用失败，已使用本地启发式解析。");
    console.warn("[agent] analysis fallback:", error);
    return {
      analysis: heuristicAnalysis({
        ...input,
        idea: mediaContext ? `${input.idea}\n${mediaContext}` : input.idea,
      }),
      usage,
      attempts: [],
    };
  }
}

async function buildAgentTools(): Promise<{
  tools: ToolSet;
  externalNames: string[];
}> {
  const tools: ToolSet = { ...planningTools };
  let externalTools: Awaited<ReturnType<typeof listExternalMcpTools>> = [];
  try {
    externalTools = await listExternalMcpTools();
  } catch {
    externalTools = [];
  }
  const externalNames: string[] = [];
  for (const item of externalTools) {
    const safeName = `mcp_${item.server}_${item.name}`
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 60);
    if (!safeName || tools[safeName]) continue;
    tools[safeName] = aiTool({
      description: `[外部 MCP · ${item.server}] ${item.description || item.name}`,
      parameters: jsonSchema(item.inputSchema as Parameters<typeof jsonSchema>[0]),
      execute: async (args: unknown) =>
        callExternalMcpTool(
          item.server,
          item.name,
          (args && typeof args === "object" ? args : {}) as Record<string, unknown>
        ),
    }) as ToolSet[string];
    externalNames.push(`${safeName}（${item.description || item.name}）`);
  }
  return { tools, externalNames };
}

async function runToolStage(
  input: RunAgentInput,
  analysis: PlanAnalysis,
  sources: SourceRef[],
  emit: (event: AgentEvent) => void,
  warnings: string[],
  providers: ModelProvider[],
  decision: AgentDecision
): Promise<{ trace: ToolTrace[]; findings: string; usage: AgentUsage; attempts: ProviderAttempt[] }> {
  const trace: ToolTrace[] = [];
  let findings = "";
  const usage = emptyUsage();
  let attempts: ProviderAttempt[] = [];

  try {
    const started = Date.now();
    const { tools: availableTools, externalNames } = await buildAgentTools();
    const strategyHint = `\n\n【自主决策器执行建议】
优先调用工具：${decision.toolPlan.join("、") || "按需调用"}。${
      decision.webSearchEnabled
        ? "已检测到实时信息需求，请调用 web_search 获取最新公开信息，并在结论中注明来源与日期。"
        : "当前无需调用 web_search。"
    }${externalNames.length ? `\n已发现并使用外部 MCP 工具：${externalNames.join("；")}；当外部数据能提升结论准确性时优先调用。` : ""}`;
    const result = await generateTextWithFailover({
      system: buildToolSystemPrompt(),
      prompt: `${buildToolUserPrompt(analysis, input.mode, sources, input.instruction)}${strategyHint}`,
      tools: availableTools,
      maxSteps: 3,
      temperature: 0.2,
      timeoutMs: 60000,
      requireToolCalls: true,
      signal: input.signal,
      providers,
      preferredProvider: input.preferredProvider,
    });

    addUsage(usage, result.usage);
    attempts = result.attempts;
    findings = result.value.trim();

    for (const step of result.steps ?? []) {
      for (const call of step.toolCalls ?? []) {
        emit({
          type: "tool",
          name: call.toolName,
          status: "call",
          args: (call.args ?? {}) as Record<string, unknown>,
        });
      }
      for (const toolResult of step.toolResults ?? []) {
        const summary = summarizeToolResult(toolResult.toolName, toolResult.result);
        trace.push({
          name: toolResult.toolName,
          args: (toolResult.args ?? {}) as Record<string, unknown>,
          summary,
          durationMs: Date.now() - started,
        });
        emit({ type: "tool", name: toolResult.toolName, status: "result", summary });
      }
    }

    if (!trace.length) {
      throw new Error("模型未产生工具调用");
    }
  } catch (error) {
    warnings.push("模型工具调用不可用，已切换为内置规则引擎生成工具结论。");
    console.warn("[agent] tool stage fallback:", error);
  }

  // 补齐缺失的工具结论（保证技术选型、排期、风险三件套完整）
  const called = new Set(trace.map((item) => item.name));
  const supplement: ToolTrace[] = [];

  if (!called.has("recommend_tech_stack")) {
    const scenario = `${analysis.domain} ${analysis.summary} ${analysis.keyFeatures.join(" ")}`;
    const rec = recommendTechStack({ scenario, teamSize: 3 });
    supplement.push({
      name: "recommend_tech_stack",
      args: { scenario: analysis.domain, teamSize: 3 },
      summary: summarizeTech(rec),
      durationMs: 0,
    });
  }
  if (!called.has("estimate_schedule")) {
    const plan = estimateSchedule({
      moduleCount: Math.max(analysis.keyFeatures.length, 4),
      teamSize: 3,
      complexity: analysis.constraints.length > 2 ? "high" : "medium",
    });
    supplement.push({
      name: "estimate_schedule",
      args: { moduleCount: analysis.keyFeatures.length || 4, teamSize: 3 },
      summary: summarizeSchedule(plan),
      durationMs: 0,
    });
  }
  if (!called.has("risk_checklist")) {
    const risks = riskChecklist({ mode: input.mode, domain: analysis.domain });
    supplement.push({
      name: "risk_checklist",
      args: { mode: input.mode, domain: analysis.domain },
      summary: summarizeRisks(risks),
      durationMs: 0,
    });
  }

  for (const item of supplement) {
    trace.push(item);
    emit({
      type: "tool",
      name: item.name,
      status: "result",
      summary: `${item.summary}（系统补充）`,
    });
  }

  if (!findings) {
    findings = trace
      .map((item) => `- ${item.name}: ${item.summary}`)
      .join("\n")
      .slice(0, 1200);
  }

  return { trace, findings, usage, attempts };
}

/** 质检评分与架构图生成（初评 / 修订后复评共用） */
async function gradePlan(
  content: string,
  analysis: PlanAnalysis,
  input: RunAgentInput,
  providers: ModelProvider[],
  usage: AgentUsage,
  onAttempts: (attempts: ProviderAttempt[]) => void,
  warningPrefix: string,
  warnings: string[]
): Promise<{ quality: QualityReport; evaluated: boolean }> {
  try {
    const result = await generateJSONWithFailover({
      schema: qualitySchema,
      temperature: 0.2,
      timeoutMs: 60000,
      signal: input.signal,
      providers,
      preferredProvider: input.preferredProvider,
      prompt: `${buildQualityPrompt(content, analysis)}

只输出一个 JSON 对象，不要输出解释或 Markdown 代码围栏。JSON 字段必须包含：dimensions（正好 5 个，元素含 name、score、comment）、suggestions（字符串数组，最多 6 条）、mermaid（字符串）。`,
    });
    addUsage(usage, result.usage);
    onAttempts(result.attempts);
    return {
      quality: {
        ...result.value,
        mermaid: normalizeMermaid(result.value.mermaid, analysis),
      },
      evaluated: true,
    };
  } catch (error) {
    warnings.push(`${warningPrefix}模型调用失败，已使用本地启发式评分。`);
    console.warn(`[agent] ${warningPrefix} fallback:`, error);
    return { quality: fallbackQuality(content, analysis), evaluated: false };
  }
}

/** 执行完整 Agent 工作流 */
export async function runAgent(input: RunAgentInput): Promise<AgentResult> {
  const { mode, emit } = input;

  // 服务器环境变量与用户自带 Key 合并；没有任何可用供应商时立即失败
  const providers = await resolveProvidersForUser(input.userId, input.preferredProvider);
  if (!providers.length) {
    throw new Error(
      "未配置任何模型供应商，请在 API Key 面板添加自己的密钥，或在环境变量中设置 DEEPSEEK_API_KEY / DASHSCOPE_API_KEY / ZHIPU_API_KEY 等"
    );
  }

  const startedAt = Date.now();
  const warnings: string[] = [];
  const mediaContext = input.media ? buildMediaPromptContext(input.media) : null;
  if (input.media?.kind === "audio" && !input.media.transcript?.trim()) {
    warnings.push(
      "音频素材未包含转写文本，已仅使用时长与文件名信息；可补充转写内容后重新生成。"
    );
  }
  const safetyFlags: string[] = [];
  const allAttempts: ProviderAttempt[] = [];
  const usage = emptyUsage();
  const deep = input.deep;
  let fallbackCount = 0;
  let providerInfo: { id: string; label: string; model: string } | null = null;

  // ===== 阶段零：自主决策（评估复杂度、检索范围、工具组合与联网需求） =====
  const decision = decideAgentStrategy({
    mode,
    action: input.action,
    painPoint: input.painPoint,
    demand: input.demand,
    idea: input.idea,
    instruction: input.instruction,
    context: input.context,
    deep,
    hasImage: Boolean(input.imageDataUrl),
    hasMedia: Boolean(input.media),
    tavilyConfigured: Boolean(process.env.TAVILY_API_KEY),
  });
  emit({ type: "decision", decision });

  if (process.env.AI_FAILOVER_DEMO === "1" || process.env.AI_FAILOVER_DEMO === "true") {
    warnings.push("演示模式：首选供应商将被强制返回 401，用于验证自动故障转移链路。");
  }

  const countFailures = (attempts: ProviderAttempt[]) => {
    fallbackCount += attempts.filter((item) => !item.ok).length;
  };

  const stageStart = (stage: AgentStage, detail?: string) =>
    emit({ type: "stage", stage, status: "start", label: STAGE_LABELS[stage], detail });
  const stageEnd = (stage: AgentStage, started: number, detail?: string) =>
    emit({
      type: "stage",
      stage,
      status: "end",
      label: STAGE_LABELS[stage],
      detail,
      durationMs: Date.now() - started,
    });

  // ===== 多模态参考图理解（结构化 OCR + 组件 + 流程 + 设计建议） =====
  let imageInsight: string | null = null;
  let imageAnalysis: MultimodalInsight | null = null;
  if (input.imageDataUrl) {
    if (hasVisionModel()) {
      stageStart("analyze", "正在识别参考图并解析界面 / 流程…");
      const imageStart = Date.now();
      try {
        imageAnalysis = await analyzeImageDataUrl(
          input.imageDataUrl,
          input.signal
        );
        imageInsight = formatMultimodalInsight(imageAnalysis);
        emit({ type: "image", insight: imageAnalysis });
        emit({
          type: "stage",
          stage: "analyze",
          status: "start",
          label: "参考图理解",
          detail: `${imageAnalysis.summary.slice(0, 80)} · OCR ${imageAnalysis.ocrText.length} 条 · 组件 ${imageAnalysis.components.length} 个`,
        });
      } catch (error) {
        warnings.push("参考图识别失败，已忽略图片继续生成。");
        console.warn("[agent] vision failed:", error);
      }
      emit({
        type: "stage",
        stage: "analyze",
        status: "end",
        label: "参考图理解",
        durationMs: Date.now() - imageStart,
      });
    } else {
      warnings.push("未配置视觉模型，参考图已忽略。可配置 VISION_MODEL 或通义 / 智谱密钥启用多模态理解。");
    }
  }

  // ===== 阶段一：需求解析 =====
  const analyzeStart = Date.now();
  stageStart("analyze", deep ? "提取领域、目标用户、核心功能与检索关键词" : "快速模式：本地解析需求");
  let analysis: PlanAnalysis;
  if (deep) {
    const analyzed = await analyzeRequirements(
      input,
      imageInsight,
      mediaContext,
      warnings,
      providers
    );
    analysis = analyzed.analysis;
    addUsage(usage, analyzed.usage);
    countFailures(analyzed.attempts);
    allAttempts.push(...analyzed.attempts);
  } else {
    analysis = heuristicAnalysis({
      ...input,
      idea: mediaContext ? `${input.idea}\n${mediaContext}` : input.idea,
    });
  }
  emit({ type: "analysis", analysis });
  stageEnd("analyze", analyzeStart, `${analysis.domain} · ${analysis.keyFeatures.length} 项核心功能`);

  // ===== 阶段二：知识检索（RAG） =====
  const retrieveStart = Date.now();
  stageStart("retrieve", "BM25 + 稀疏向量混合召回");
  const query = [
    analysis.summary,
    analysis.domain,
    ...analysis.keywords,
    ...analysis.keyFeatures.slice(0, 4),
    input.painPoint,
    input.demand,
    input.idea,
    mediaContext,
    input.instruction,
    input.context?.slice(0, 1500),
  ]
    .filter(Boolean)
    .join(" ");

  const knowledgeSources: SourceRef[] = searchKnowledge(query, {
    topK: decision.retrievalTopK,
  }).map((item) => ({
    ...item,
    sourceType: "knowledge",
    grounded: isContentGrounded(item.docId, item.content),
  }));
  // 用户资源库与内置知识库同时召回，按得分融合后排在前 8 条
  const resourceSources = await searchUserResources(input.userId, query, {
    topK: decision.complexity === "high" ? 4 : 3,
    minScore: 0.16,
  });
  let sources: SourceRef[] = [...knowledgeSources, ...resourceSources]
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  if (!sources.length) {
    sources = searchKnowledge(`${analysis.domain} 项目规划 技术选型 风险`, { topK: 4 }).map(
      (item) => ({
        ...item,
        sourceType: "knowledge" as const,
        grounded: isContentGrounded(item.docId, item.content),
      })
    );
  }

  // 自主重规划：首轮召回不足时自动扩展关键词进行二次检索并合并去重
  if (
    decision.adaptiveRetrieval &&
    shouldExpandRetrieval(sources, decision.replanThreshold)
  ) {
    const expandedQuery = `${query} ${
      mode === "business"
        ? "商业模式 目标用户 落地计划 竞品分析"
        : "系统架构 技术选型 开发排期 验收标准"
    }`;
    const extraKnowledge: SourceRef[] = searchKnowledge(expandedQuery, {
      topK: decision.retrievalTopK,
    }).map((item) => ({
      ...item,
      sourceType: "knowledge" as const,
      grounded: isContentGrounded(item.docId, item.content),
    }));
    const extraResources = await searchUserResources(input.userId, expandedQuery, {
      topK: 2,
      minScore: 0.14,
    });
    const merged = mergeSourceRefs(
      sources,
      [...extraKnowledge, ...extraResources],
      8
    );
    if (
      merged.length > sources.length ||
      (merged[0]?.score ?? 0) > (sources[0]?.score ?? 0)
    ) {
      sources = merged;
      decision.replanned = true;
      emit({ type: "decision", decision: { ...decision } });
    }
  }

  emit({ type: "sources", sources });
  stageEnd(
    "retrieve",
    retrieveStart,
    sources.length
      ? `命中 ${sources.length} 条依据（资源库 ${resourceSources.length} 条）· 最高相关度 ${sources[0]?.score ?? 0}${decision.replanned ? " · 已自动扩展关键词二次检索" : ""}`
      : "未命中高相关度资料"
  );

  // ===== 阶段三：工具推理 =====
  let tools: ToolTrace[] = [];
  let toolFindings = "";
  if (deep) {
    const toolsStart = Date.now();
    stageStart(
      "tools",
      `自主规划工具：${decision.toolPlan.join(" / ") || "知识检索 / 技术选型 / 排期估算 / 风险清单"}`
    );
    const result = await runToolStage(
      input,
      analysis,
      sources,
      emit,
      warnings,
      providers,
      decision
    );
    tools = result.trace;
    toolFindings = result.findings;
    addUsage(usage, result.usage);
    countFailures(result.attempts);
    allAttempts.push(...result.attempts);
    stageEnd("tools", toolsStart, `完成 ${tools.length} 个工具调用`);
  } else {
    emit({ type: "stage", stage: "tools", status: "skip", label: STAGE_LABELS.tools, detail: "快速模式跳过工具推理" });
  }

  // ===== 阶段四：方案生成（流式） =====
  const generateStart = Date.now();
  stageStart(
    "generate",
    input.action === "iterate"
      ? "基于当前方案与补充需求输出更新后的完整方案"
      : deep
        ? "基于检索依据与工具结论生成完整方案"
        : "快速模式：单次流式生成"
  );
  const system = buildGroundedSystemPrompt(mode, input.action === "iterate");
  const prompt = buildGroundedUserPrompt({
    ...input,
    analysis,
    sources,
    tools,
    imageInsight,
    mediaContext,
  });

  let fullContent = "";
  const streamResult = await streamTextWithFailover({
    system,
    prompt,
    temperature: mode === "tool" ? 0.65 : 0.7,
    timeoutMs: 150000,
    signal: input.signal,
    providers,
    preferredProvider: input.preferredProvider,
    onToken: (delta) => emit({ type: "token", delta }),
    onProvider: (provider, failures) => {
      providerInfo = { id: provider.id, label: provider.label, model: provider.model };
      emit({
        type: "provider",
        provider: provider.id,
        label: provider.label,
        model: provider.model,
        fallbacks: fallbackCount + failures,
      });
    },
    onFailure: (attempt) => {
      console.warn(`[agent] 供应商 ${attempt.label} 调用失败，尝试切换：${attempt.error}`);
    },
  });

  addUsage(usage, streamResult.usage);
  countFailures(streamResult.attempts);
  allAttempts.push(...streamResult.attempts);
  fullContent = streamResult.value;
  providerInfo = {
    id: streamResult.provider.id,
    label: streamResult.provider.label,
    model: streamResult.provider.model,
  };

  const sanitized = sanitizeOutput(fullContent, { requireDisclaimer: true });
  safetyFlags.push(...sanitized.flags);
  fullContent = sanitized.content;

  // 引用编号校验：移除超出检索来源数量的引用，避免编造依据
  const citationCheck = validateCitations(fullContent, sources.length);
  fullContent = citationCheck.content;
  if (citationCheck.invalid.length) {
    safetyFlags.push(`已移除非法引用 [${citationCheck.invalid.join(",")}]`);
  }
  if (sources.length > 0 && citationCheck.validCount === 0) {
    safetyFlags.push("正文未引用知识库依据");
  }

  // 输出侧风险扫描：仅记录标记，不直接改写正文
  const outputRisks = inspectOutput(fullContent);
  if (outputRisks.length) {
    safetyFlags.push(...outputRisks.map((risk) => `输出风险·${risk}`));
  }

  if (!fullContent.trim()) {
    throw new Error("AI 未返回有效内容，请稍后重试或检查模型配置");
  }
  stageEnd("generate", generateStart, `${fullContent.length} 字`);

  // ===== 阶段五：质检 + Critic 自修订 + 架构图 =====
  const qualityStart = Date.now();
  stageStart("quality", "五维质量评分与架构图生成");
  const firstGrade = deep
    ? await gradePlan(
        fullContent,
        analysis,
        input,
        providers,
        usage,
        (attempts) => {
          countFailures(attempts);
          allAttempts.push(...attempts);
        },
        "",
        warnings
      )
    : { quality: fallbackQuality(fullContent, analysis), evaluated: false };
  let quality: QualityReport = firstGrade.quality;
  let revision: AgentRevision | null = null;

  // Critic + Reviser：深度模式下针对质检薄弱项自动修订，并复评验证是否提升
  if (deep && shouldTriggerRevision(quality, deep)) {
    const beforeScore = averageQualityScore(quality);
    try {
      const revisionPrompt = buildRevisionPrompt({
        content: fullContent,
        quality,
        analysis,
        mode,
      });
      const result = await generateJSONWithFailover({
        schema: revisionSchema,
        system: revisionPrompt.system,
        prompt: `${revisionPrompt.prompt}\n\n只输出一个 JSON 对象，不要输出解释或 Markdown 代码围栏。`,
        temperature: 0.25,
        timeoutMs: 90000,
        signal: input.signal,
        providers,
        preferredProvider: input.preferredProvider,
      });
      addUsage(usage, result.usage);
      countFailures(result.attempts);
      allAttempts.push(...result.attempts);

      const normalized = normalizeRevisionOutput(
        {
          decision: result.value.decision ?? "revise",
          summary: result.value.summary ?? "",
          critique: Array.isArray(result.value.critique)
            ? result.value.critique
            : [],
          changedSections: Array.isArray(result.value.changedSections)
            ? result.value.changedSections
            : [],
          content: result.value.content ?? "",
        },
        fullContent
      );
      if (normalized.applied) {
        const sanitizedRev = sanitizeOutput(normalized.revisedContent, {
          requireDisclaimer: true,
        });
        safetyFlags.push(...sanitizedRev.flags);
        let revisedContent = sanitizedRev.content;
        const citationCheckRev = validateCitations(revisedContent, sources.length);
        revisedContent = citationCheckRev.content;
        if (citationCheckRev.invalid.length) {
          safetyFlags.push(`已移除修订稿非法引用 [${citationCheckRev.invalid.join(",")}]`);
        }
        const outputRisksRev = inspectOutput(revisedContent);
        if (outputRisksRev.length) {
          safetyFlags.push(...outputRisksRev.map((risk) => `修订稿输出风险·${risk}`));
        }

        if (revisedContent.trim().length >= 300) {
          const afterGrade = await gradePlan(
            revisedContent,
            analysis,
            input,
            providers,
            usage,
            (attempts) => {
              countFailures(attempts);
              allAttempts.push(...attempts);
            },
            "修订后质检",
            warnings
          );
          const afterScore = averageQualityScore(afterGrade.quality);
          const keepOriginal = afterGrade.evaluated && afterScore < beforeScore;
          revision = buildAgentRevision({
            normalized,
            originalContent: fullContent,
            revisedContent,
            beforeScore,
            afterScore: afterGrade.evaluated ? afterScore : beforeScore,
            beforeQuality: quality,
            afterQuality: afterGrade.evaluated ? afterGrade.quality : quality,
            keptOriginal: keepOriginal,
          });
          if (!keepOriginal) {
            fullContent = revisedContent;
            if (afterGrade.evaluated) quality = afterGrade.quality;
          }
        } else {
          revision = buildAgentRevision({
            normalized: {
              ...normalized,
              applied: false,
              reason: "修订稿内容过短，保留初稿",
              changedSections: [],
            },
            originalContent: fullContent,
            revisedContent: fullContent,
            beforeScore,
            afterScore: beforeScore,
            beforeQuality: quality,
            afterQuality: quality,
          });
        }
      } else {
        revision = buildAgentRevision({
          normalized,
          originalContent: fullContent,
          revisedContent: fullContent,
          beforeScore,
          afterScore: beforeScore,
          beforeQuality: quality,
          afterQuality: quality,
        });
      }
      emit({ type: "revision", revision });
    } catch (error) {
      warnings.push("Critic 自评审暂不可用，已保留初稿方案。");
      console.warn("[agent] revision failed:", error);
    }
  }

  const diagram = normalizeMermaid(quality.mermaid, analysis);
  emit({ type: "quality", quality });
  emit({ type: "diagram", mermaid: diagram });
  stageEnd(
    "quality",
    qualityStart,
    revision?.applied
      ? `初稿 ${revision.beforeScore} 分 → 自修订后 ${revision.afterScore} 分`
      : `综合 ${averageQualityScore(quality)} 分`
  );

  // 汇总本次运行的供应商与切换次数
  if (providerInfo) {
    emit({
      type: "provider",
      provider: providerInfo.id,
      label: providerInfo.label,
      model: providerInfo.model,
      fallbacks: fallbackCount,
    });
    if (fallbackCount > 0) {
      warnings.push(
        `主供应商调用异常，已自动切换 ${fallbackCount} 次，最终使用 ${providerInfo.label}（${providerInfo.model}）。`
      );
    }
  }

  for (const warning of warnings) emit({ type: "warning", message: warning });

  const publicResult = {
    content: fullContent,
    analysis,
    sources,
    tools,
    quality,
    diagram,
    imageInsight,
    imageAnalysis,
    deep,
    usage,
    latencyMs: Date.now() - startedAt,
    warnings,
    provider: providerInfo?.id ?? "",
    model: providerInfo?.model ?? "",
    fallbacks: fallbackCount,
    attempts: allAttempts,
    decision,
    revision,
  };

  emit({ type: "done", data: publicResult });

  return {
    ...publicResult,
    safetyFlags,
  };
}
