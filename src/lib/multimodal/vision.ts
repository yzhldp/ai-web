/**
 * 视觉模型调用封装
 *
 * 统一用于：
 * - 方案工作台参考图的结构化理解；
 * - 资源库图片上传时的 OCR 与内容理解。
 */

import { generateText } from "ai";
import { getVisionModel, hasVisionModel } from "@/lib/ai";
import { timeoutSignal } from "@/lib/ai/failover";
import { parseMultimodalInsight, type MultimodalInsight } from "./insight";

const VISION_PROMPT = `你是多模态信息提取助手。请客观分析用户提供的参考图（界面截图、手绘草图、白板照片或流程图），只输出一个 JSON 对象，不要输出解释或 Markdown 代码围栏。

JSON 字段要求：
- summary：字符串，不超过 120 字，概括图片内容与用途；
- imageType：字符串，取值之一 ui / sketch / whiteboard / diagram / photo / other；
- ocrText：字符串数组，原样摘录图中可见文字（按钮、标题、标签、批注等），最多 12 条；
- components：字符串数组，识别到的界面模块、组件或关键元素，最多 10 条；
- flows：字符串数组，可推断的用户操作流程或业务步骤，按顺序排列，最多 8 条；
- designHints：字符串数组，基于图片内容给出的产品/界面设计建议，最多 6 条。

要求：只描述图片中能看到或可合理推断的信息，不要编造图中不存在的内容；OCR 文字保持原文。`;

export { hasVisionModel };

/** 调用视觉模型解析参考图，返回结构化多模态理解结果 */
export async function analyzeImageDataUrl(
  imageDataUrl: string,
  signal?: AbortSignal
): Promise<MultimodalInsight> {
  const { text } = await generateText({
    model: getVisionModel(),
    temperature: 0.1,
    // 结构化 JSON 输出长度有界，限制 token 防止视觉模型冗长返回
    maxTokens: 700,
    maxRetries: 1,
    abortSignal: timeoutSignal(30000, signal),
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: VISION_PROMPT },
          { type: "image", image: imageDataUrl },
        ],
      },
    ],
  });
  return parseMultimodalInsight(text);
}
