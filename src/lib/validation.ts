import { z } from "zod";
import { AGENT_PROVIDER_IDS } from "@/lib/ai/constants";
import { isSafeHttpUrl } from "@/lib/execution/shared";

/** Agent 生成请求 */
export const agentRequestSchema = z.object({
  mode: z.enum(["tool", "business"]),
  action: z.enum(["generate", "iterate"]).default("generate"),
  /** 用户选择的优先模型供应商（auto 表示自动路由） */
  preferredProvider: z.enum(AGENT_PROVIDER_IDS).default("auto"),
  painPoint: z.string().max(4000, "痛点描述不能超过 4000 字").default(""),
  demand: z.string().max(4000, "需求描述不能超过 4000 字").default(""),
  idea: z.string().max(4000, "奇思妙想不能超过 4000 字").default(""),
  /** 迭代补充需求 */
  instruction: z.string().max(4000, "补充需求不能超过 4000 字").default(""),
  /** 迭代所基于的当前方案 */
  context: z.string().max(20000, "方案上下文不能超过 20000 字").default(""),
  deep: z.boolean().default(true),
  /** 前端压缩后的图片 Data URL，限制 6MB 以内 */
  image: z
    .string()
    .max(6_000_000, "参考图过大，请压缩后重试")
    .refine((value) => value.startsWith("data:image/"), "参考图格式不正确")
    .nullable()
    .optional(),
  /** 音频 / 视频素材元数据（视频关键帧复用 image 字段上传故事板） */
  media: z
    .object({
      kind: z.enum(["audio", "video"]),
      fileName: z.string().min(1).max(200),
      mimeType: z.string().min(1).max(100),
      durationSec: z.number().min(0).max(900).default(0),
      frameCount: z.number().int().min(0).max(6).optional(),
      candidateFrames: z.number().int().min(0).max(8).optional(),
      skippedFrames: z.number().int().min(0).max(8).optional(),
      avgFrameQuality: z.number().min(0).max(1).optional(),
      transcript: z.string().max(8000).optional(),
      summary: z.string().max(1000).optional(),
      sizeBytes: z.number().int().min(0).max(20 * 1024 * 1024).optional(),
    })
    .nullable()
    .optional(),
});

export type AgentRequest = z.infer<typeof agentRequestSchema>;

/** 知识库检索请求 */
export const knowledgeQuerySchema = z.object({
  query: z.string().min(1, "请输入检索内容").max(500),
  topK: z.number().min(1).max(10).default(6),
  category: z.string().max(50).optional(),
});

/** 方案保存请求 */
export const planCreateSchema = z.object({
  mode: z.enum(["tool", "business"]),
  painPoint: z.string().max(4000).default(""),
  demand: z.string().max(4000).default(""),
  idea: z.string().max(4000).default(""),
  content: z.string().min(1, "方案内容不能为空").max(60000),
  analysis: z.string().max(20000).optional(),
  sources: z.string().max(30000).optional(),
  quality: z.string().max(10000).optional(),
  diagram: z.string().max(8000).optional(),
  imageInsight: z.string().max(20000).optional(),
  hasImage: z.boolean().optional(),
  visibility: z.enum(["public", "private"]).default("private"),
});

/** 统一提取 Zod 错误信息 */
export function formatZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "请求参数不合法";
}

/** 方案更新请求（内容 / 输入素材 / AI 元数据 / 公开与私有切换） */
export const planUpdateSchema = z.object({
  painPoint: z.string().max(4000, "痛点描述不能超过 4000 字").optional(),
  demand: z.string().max(4000, "需求描述不能超过 4000 字").optional(),
  idea: z.string().max(4000, "奇思妙想不能超过 4000 字").optional(),
  content: z.string().min(1, "方案内容不能为空").max(60000).optional(),
  analysis: z.string().max(20000).nullable().optional(),
  sources: z.string().max(30000).nullable().optional(),
  quality: z.string().max(10000).nullable().optional(),
  diagram: z.string().max(8000).nullable().optional(),
  imageInsight: z.string().max(20000).nullable().optional(),
  visibility: z.enum(["public", "private"]).optional(),
});

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** 登录请求：限制类型与长度，避免超大密码造成 bcrypt CPU 消耗 */
export const loginSchema = z.object({
  username: z
    .string({ invalid_type_error: "账号和密码不能为空" })
    .trim()
    .min(1, "账号和密码不能为空")
    .max(20, "账号长度需在 1-20 位之间"),
  password: z
    .string({ invalid_type_error: "账号和密码不能为空" })
    .min(1, "账号和密码不能为空")
    .max(200, "密码长度过长"),
});

/** 注册请求：账号禁止空白与控制字符，密码保持原有 8-20 位且非纯数字规则 */
export const registerSchema = z.object({
  username: z
    .string({ invalid_type_error: "账号和密码不能为空" })
    .trim()
    .min(1, "账号长度需在 1-20 位之间")
    .max(20, "账号长度需在 1-20 位之间")
    .refine((value) => !/\s/.test(value) && !CONTROL_CHARS.test(value), "账号不能包含空格或控制字符"),
  password: z
    .string({ invalid_type_error: "账号和密码不能为空" })
    .min(8, "密码长度需在 8-20 位之间")
    .max(20, "密码长度需在 8-20 位之间")
    .refine((value) => !/^\d+$/.test(value), "密码不能为纯数字"),
});

/** 更新昵称请求 */
export const nicknameSchema = z.object({
  nickname: z
    .string({ invalid_type_error: "昵称格式不正确" })
    .max(20, "昵称长度不能超过 20 位")
    .refine((value) => !CONTROL_CHARS.test(value), "昵称包含非法字符")
    .default(""),
});

const chatTextPartSchema = z.object({
  type: z.literal("text"),
  text: z.string().max(8000, "单条消息不能超过 8000 字"),
});

const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.union([
    z.string().max(8000, "单条消息不能超过 8000 字"),
    z.array(chatTextPartSchema).max(10),
  ]),
});

/** 兼容旧版 /api/chat 的请求校验 */
export const chatRequestSchema = z.object({
  messages: z.array(chatMessageSchema).min(1, "消息不能为空").max(30, "消息条数不能超过 30 条"),
  action: z.enum(["assistant", "generate", "iterate"]).default("assistant"),
  mode: z.enum(["tool", "business"]).default("tool"),
  context: z.string().max(20000, "方案上下文过长，请精简后重试").default(""),
});

const httpUrlField = z
  .string()
  .trim()
  .max(500, "链接不能超过 500 字")
  .refine((value) => !value || isSafeHttpUrl(value), "请输入以 http:// 或 https:// 开头的有效链接");

/** 创建执行工作区 */
export const executionWorkspaceCreateSchema = z.object({
  planId: z.string().trim().min(1, "缺少方案标识").max(64),
});

/** 手动新增执行任务 */
export const executionTaskCreateSchema = z.object({
  title: z.string().trim().min(1, "请输入任务标题").max(120, "任务标题不能超过 120 字"),
  description: z.string().trim().max(2000, "任务描述不能超过 2000 字").default(""),
  phase: z.string().trim().max(60, "阶段名称不能超过 60 字").default(""),
});

/** AI 拆解执行任务 */
export const executionTaskGenerateSchema = z.object({
  replace: z.boolean().default(false),
});

/** 任务打卡与 AI 成果检验 */
export const executionCheckinSchema = z.object({
  note: z.string().trim().min(1, "请填写执行成果说明").max(4000, "成果说明不能超过 4000 字"),
  evidenceUrl: httpUrlField.default(""),
});

/** 新增工作区资料 */
export const executionMaterialCreateSchema = z.object({
  title: z.string().trim().min(1, "请输入资料标题").max(120, "资料标题不能超过 120 字"),
  category: z.enum(["learning", "resource"]).default("learning"),
  url: httpUrlField.default(""),
  content: z.string().trim().max(2000, "资料说明不能超过 2000 字").default(""),
});

/** 更新工作区资料 */
export const executionMaterialUpdateSchema = z.object({
  title: z.string().trim().min(1, "请输入资料标题").max(120, "资料标题不能超过 120 字").optional(),
  category: z.enum(["learning", "resource"]).optional(),
  url: httpUrlField.optional(),
  content: z.string().trim().max(2000, "资料说明不能超过 2000 字").optional(),
});

/** 创建课程 / 导师班级 */
export const courseCreateSchema = z.object({
  name: z.string().trim().min(1, "请输入课程名称").max(60, "课程名称不能超过 60 字"),
  description: z
    .string()
    .trim()
    .max(300, "课程简介不能超过 300 字")
    .default(""),
});

/** 通过邀请码加入课程 */
export const courseJoinSchema = z.object({
  inviteCode: z
    .string()
    .trim()
    .min(4, "请输入课程邀请码")
    .max(20, "邀请码格式不正确"),
});
