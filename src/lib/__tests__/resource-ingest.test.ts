import { describe, expect, it } from "vitest";
import {
  chunkResourceText,
  detectResourceKind,
  extractResourceText,
  normalizeText,
  sanitizeResourceMime,
  validateResourceUpload,
} from "@/lib/resources/ingest";

describe("resource ingest", () => {
  it("detects supported file kinds", () => {
    expect(detectResourceKind("report.pdf", "application/pdf")).toBe("pdf");
    expect(
      detectResourceKind(
        "plan.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      )
    ).toBe("docx");
    expect(detectResourceKind("notes.md", "text/markdown")).toBe("text");
    expect(detectResourceKind("photo.png", "image/png")).toBe("image");
    expect(detectResourceKind("archive.zip", "application/zip")).toBe(null);
  });

  it("normalizes whitespace and blank lines", () => {
    expect(normalizeText("  a  \r\n\r\n\r\n b  ")).toBe("a\n\n b");
  });

  it("extracts text from plain text files", async () => {
    const result = await extractResourceText({
      kind: "text",
      buffer: Buffer.from("# 标题\n\n正文内容", "utf8"),
      fileName: "notes.md",
      title: "笔记",
      description: "",
    });
    expect(result.text).toContain("正文内容");
  });

  it("uses title and description for images", async () => {
    const result = await extractResourceText({
      kind: "image",
      buffer: Buffer.from([0, 1, 2]),
      fileName: "roadmap.png",
      title: "产品路线图",
      description: "包含三个阶段",
    });
    expect(result.text).toContain("产品路线图");
    expect(result.text).toContain("包含三个阶段");
  });

  it("validates uploaded content and returns safe canonical MIME", () => {
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from([0, 0, 0, 0]),
    ]);
    expect(
      validateResourceUpload({ fileName: "a.png", declaredMime: "image/png", buffer: png })
    ).toEqual({ ok: true, kind: "image", mimeType: "image/png" });

    // 伪造图片 / SVG / HTML 必须被拒绝
    expect(
      validateResourceUpload({
        fileName: "a.png",
        declaredMime: "image/png",
        buffer: Buffer.from("<html><script>alert(1)</script></html>"),
      }).ok
    ).toBe(false);
    expect(
      validateResourceUpload({
        fileName: "a.svg",
        declaredMime: "image/svg+xml",
        buffer: Buffer.from("<svg onload=alert(1)></svg>"),
      }).ok
    ).toBe(false);
    expect(
      validateResourceUpload({
        fileName: "a.html",
        declaredMime: "text/html",
        buffer: Buffer.from("<script>alert(1)</script>"),
      }).ok
    ).toBe(false);

    // 文本统一落库为 text/plain
    expect(
      validateResourceUpload({
        fileName: "notes.md",
        declaredMime: "text/markdown",
        buffer: Buffer.from("# 标题"),
      })
    ).toEqual({ ok: true, kind: "text", mimeType: "text/plain; charset=utf-8" });

    // PDF 魔数校验
    expect(
      validateResourceUpload({
        fileName: "fake.pdf",
        declaredMime: "application/pdf",
        buffer: Buffer.from("not a pdf"),
      }).ok
    ).toBe(false);
    expect(
      validateResourceUpload({
        fileName: "real.pdf",
        declaredMime: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n..."),
      })
    ).toEqual({ ok: true, kind: "pdf", mimeType: "application/pdf" });
  });

  it("sanitizes legacy dangerous MIME types", () => {
    expect(sanitizeResourceMime("text/html")).toBe("application/octet-stream");
    expect(sanitizeResourceMime("image/svg+xml")).toBe("application/octet-stream");
    expect(sanitizeResourceMime("image/png")).toBe("image/png");
    expect(sanitizeResourceMime("text/plain; charset=utf-8")).toBe(
      "text/plain; charset=utf-8"
    );
  });

  it("chunks long text into bounded pieces", () => {
    const paragraphs = Array.from({ length: 8 }, (_, index) => `第${index + 1}段：${"内容".repeat(120)}`);
    const chunks = chunkResourceText(paragraphs.join("\n\n"));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.content.length <= 700)).toBe(true);
    expect(chunks[0].heading.length).toBeLessThanOrEqual(40);
  });
});
