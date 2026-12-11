/**
 * 资源文件文本抽取与切块
 *
 * 支持 PDF、DOCX、纯文本 / Markdown / CSV / JSON 与图片。
 * 图片不做 OCR，使用标题与用户填写的描述作为可检索文本；
 * 扫描版 PDF 若抽不出文字，会回退到标题与描述。
 */

import mammoth from "mammoth";
import pdfParse from "pdf-parse/lib/pdf-parse.js";

export type ResourceKind = "pdf" | "docx" | "text" | "image";

export const MAX_RESOURCE_BYTES = 8 * 1024 * 1024;
const MAX_CHUNKS = 80;
const CHUNK_SIZE = 700;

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

export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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
    if (text.length >= 20) return { text };
    return {
      text: normalizeText(`${title}\n${description}`),
      warning: "PDF 未抽取到足够文字（可能是扫描件），已使用标题与描述作为检索文本",
    };
  }

  if (kind === "docx") {
    const parsed = await mammoth.extractRawText({ buffer });
    const text = normalizeText(parsed.value);
    if (text.length >= 10) return { text };
    return {
      text: normalizeText(`${title}\n${description}`),
      warning: "文档未抽取到足够文字，已使用标题与描述作为检索文本",
    };
  }

  if (kind === "image") {
    return {
      text: normalizeText(
        `${title}\n${description}\n图片文件：${fileName}\n（图片内容未做 OCR，检索依据为标题与描述）`
      ),
    };
  }

  const decoded = normalizeText(buffer.toString("utf8"));
  return {
    text: decoded.length ? decoded : normalizeText(`${title}\n${description}`),
  };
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
