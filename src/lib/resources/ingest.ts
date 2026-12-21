/**
 * 资源文件文本抽取与切块
 *
 * 支持 PDF、DOCX、纯文本 / Markdown / CSV / JSON 与图片。
 * 图片在配置视觉模型时自动 OCR 并提取组件 / 流程描述参与检索；
 * 未配置视觉模型或识别失败时回退到标题与描述。
 * 扫描版 PDF 若抽不出文字，会回退到标题与描述。
 */

import mammoth from "mammoth";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { detectAvatarMime } from "@/lib/avatar";
import {
  buildImageResourceText,
  type MultimodalInsight,
} from "@/lib/multimodal/insight";
import {
  analyzeImageDataUrl,
  hasVisionModel,
} from "@/lib/multimodal/vision";

const MAX_OCR_IMAGE_BYTES = 6 * 1024 * 1024;

export type ResourceKind = "pdf" | "docx" | "text" | "image";

export const MAX_RESOURCE_BYTES = 8 * 1024 * 1024;
export const MAX_EXTRACTED_CHARS = 200_000;
const MAX_CHUNKS = 80;
const CHUNK_SIZE = 700;

const PDF_MIME = "application/pdf";
const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const TEXT_MIME = "text/plain; charset=utf-8";
const SAFE_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const DANGEROUS_MIMES = new Set([
  "image/svg+xml",
  "text/html",
  "application/xhtml+xml",
  "text/xml",
  "application/xml",
  "text/javascript",
  "application/javascript",
  "application/x-javascript",
]);
const DANGEROUS_EXTENSIONS = new Set([
  ".svg",
  ".html",
  ".htm",
  ".xhtml",
  ".js",
  ".mjs",
  ".jsx",
  ".ts",
  ".tsx",
]);

const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".gif"];
const TEXT_EXTENSIONS = [".txt", ".md", ".markdown", ".csv", ".json", ".log"];

function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf(".");
  return index === -1 ? "" : fileName.slice(index).toLowerCase();
}

/** 根据文件名与 MIME 判断资源类型；不支持时返回 null */
export function detectResourceKind(
  fileName: string,
  mimeType: string
): ResourceKind | null {
  const ext = extensionOf(fileName);
  const mime = mimeType.toLowerCase();

  if (ext === ".pdf" || mime === "application/pdf") return "pdf";
  if (
    ext === ".docx" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }
  if (IMAGE_EXTENSIONS.includes(ext) || mime.startsWith("image/")) return "image";
  if (
    TEXT_EXTENSIONS.includes(ext) ||
    mime.startsWith("text/") ||
    mime === "application/json"
  ) {
    return "text";
  }
  return null;
}

export type ResourceUploadCheck =
  | { ok: true; kind: ResourceKind; mimeType: string }
  | { ok: false; error: string };

/**
 * 校验上传文件内容并返回可安全落库 / 回放的规范 MIME。
 * 防止通过伪造 MIME（如 text/html、image/svg+xml）制造存储型 XSS。
 */
export function validateResourceUpload(options: {
  fileName: string;
  declaredMime: string;
  buffer: Buffer;
}): ResourceUploadCheck {
  const { fileName, buffer } = options;
  const declaredMime = (options.declaredMime || "").toLowerCase().split(";")[0].trim();
  const ext = extensionOf(fileName);

  if (DANGEROUS_MIMES.has(declaredMime) || DANGEROUS_EXTENSIONS.has(ext)) {
    return { ok: false, error: "不支持该文件类型，请上传 PDF、DOCX、文本、Markdown、CSV、JSON 或常见图片" };
  }

  const kind = detectResourceKind(fileName, declaredMime);
  if (!kind) {
    return {
      ok: false,
      error:
        "暂不支持该格式，可上传 PDF、DOCX、TXT、Markdown、CSV、JSON 或图片（PNG/JPG/WEBP/GIF）",
    };
  }

  if (kind === "pdf") {
    if (buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
      return { ok: false, error: "文件内容不是有效的 PDF" };
    }
    return { ok: true, kind, mimeType: PDF_MIME };
  }

  if (kind === "docx") {
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      return { ok: false, error: "文件内容不是有效的 DOCX 文档" };
    }
    return { ok: true, kind, mimeType: DOCX_MIME };
  }

  if (kind === "image") {
    const detected = detectAvatarMime(new Uint8Array(buffer));
    if (!detected) {
      return { ok: false, error: "图片内容无法识别，请上传 PNG / JPG / WEBP / GIF 图片" };
    }
    return { ok: true, kind, mimeType: detected };
  }

  // 文本类：拒绝二进制内容，统一以纯文本回放
  if (buffer.subarray(0, 4096).includes(0)) {
    return { ok: false, error: "文件内容不是有效的文本文件" };
  }
  return { ok: true, kind, mimeType: TEXT_MIME };
}

/** 回放下载时再次规范化 MIME，兼容历史数据中的危险类型 */
export function sanitizeResourceMime(mimeType: string): string {
  const base = (mimeType || "").toLowerCase().split(";")[0].trim();
  if (base === "application/pdf") return PDF_MIME;
  if (base === DOCX_MIME) return DOCX_MIME;
  if (SAFE_IMAGE_MIMES.has(base)) return base;
  if (base === "text/plain") return TEXT_MIME;
  return "application/octet-stream";
}

export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** 抽取可检索文本；kind 由 detectResourceKind 得出 */
function clampExtracted(text: string, warning?: string) {
  if (text.length <= MAX_EXTRACTED_CHARS) {
    return warning ? { text, warning } : { text };
  }
  const truncatedWarning = "抽取文本过长，已截断为前 20 万字符";
  return {
    text: text.slice(0, MAX_EXTRACTED_CHARS),
    warning: warning ? `${warning}；${truncatedWarning}` : truncatedWarning,
  };
}

/** 抽取可检索文本；kind 由 detectResourceKind 得出 */
export async function extractResourceText(options: {
  kind: ResourceKind;
  buffer: Buffer;
  fileName: string;
  title: string;
  description: string;
}): Promise<{ text: string; warning?: string }> {
  const { kind, buffer, fileName, title, description } = options;

  if (kind === "pdf") {
    const parsed = await pdfParse(buffer);
    const text = normalizeText(parsed.text);
    if (text.length >= 20) return clampExtracted(text);
    return {
      text: normalizeText(`${title}\n${description}`),
      warning: "PDF 未抽取到足够文字（可能是扫描件），已使用标题与描述作为检索文本",
    };
  }

  if (kind === "docx") {
    const parsed = await mammoth.extractRawText({ buffer });
    const text = normalizeText(parsed.value);
    if (text.length >= 10) return clampExtracted(text);
    return {
      text: normalizeText(`${title}\n${description}`),
      warning: "文档未抽取到足够文字，已使用标题与描述作为检索文本",
    };
  }

  if (kind === "image") {
    const fallbackText = normalizeText(
      `${title}\n${description}\n图片文件：${fileName}\n（图片内容未做 OCR，检索依据为标题与描述）`
    );
    if (!hasVisionModel()) {
      return {
        text: fallbackText,
        warning: "未配置视觉模型，图片未做 OCR，检索依据为标题与描述",
      };
    }
    const mimeType = detectAvatarMime(new Uint8Array(buffer));
    if (!mimeType) {
      return {
        text: fallbackText,
        warning: "图片内容无法识别，检索依据为标题与描述",
      };
    }
    if (buffer.length > MAX_OCR_IMAGE_BYTES) {
      return {
        text: fallbackText,
        warning: "图片较大，已跳过 OCR，检索依据为标题与描述",
      };
    }
    try {
      const dataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
      const insight: MultimodalInsight = await analyzeImageDataUrl(dataUrl);
      const text = buildImageResourceText({
        title,
        description,
        fileName,
        insight,
      });
      return {
        ...clampExtracted(normalizeText(text)),
        warning: "已通过视觉模型提取图片 OCR 与内容描述，用于检索",
      };
    } catch (error) {
      console.warn("[resources] 图片 OCR 失败，回退标题与描述", error);
      return {
        text: fallbackText,
        warning: "图片 OCR 失败，已使用标题与描述作为检索文本",
      };
    }
  }

  const decoded = normalizeText(buffer.toString("utf8"));
  return clampExtracted(
    decoded.length ? decoded : normalizeText(`${title}\n${description}`)
  );
}

export interface TextChunk {
  heading: string;
  content: string;
}

/** 按段落聚合切块；单段过长时按固定长度切分 */
export function chunkResourceText(text: string): TextChunk[] {
  const paragraphs = normalizeText(text)
    .split(/\n{2,}/)
    .map((item) => item.trim())
    .filter(Boolean);

  const groups: string[] = [];
  let current = "";
  for (const paragraph of paragraphs) {
    if (paragraph.length > CHUNK_SIZE) {
      if (current) {
        groups.push(current);
        current = "";
      }
      for (let index = 0; index < paragraph.length; index += CHUNK_SIZE) {
        groups.push(paragraph.slice(index, index + CHUNK_SIZE));
      }
      continue;
    }
    if (current.length + paragraph.length + 2 > CHUNK_SIZE && current) {
      groups.push(current);
      current = paragraph;
    } else {
      current = current ? `${current}\n\n${paragraph}` : paragraph;
    }
  }
  if (current) groups.push(current);

  return groups.slice(0, MAX_CHUNKS).map((content, index) => {
    const firstLine = content.split("\n")[0].replace(/^#+\s*/, "").trim();
    return {
      heading: (firstLine || `第 ${index + 1} 段`).slice(0, 40),
      content,
    };
  });
}
