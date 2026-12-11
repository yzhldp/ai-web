import { describe, expect, it } from "vitest";
import {
  chunkResourceText,
  detectResourceKind,
  extractResourceText,
  normalizeText,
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

  it("chunks long text into bounded pieces", () => {
    const paragraphs = Array.from({ length: 8 }, (_, index) => `第${index + 1}段：${"内容".repeat(120)}`);
    const chunks = chunkResourceText(paragraphs.join("\n\n"));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.content.length <= 700)).toBe(true);
    expect(chunks[0].heading.length).toBeLessThanOrEqual(40);
  });
});
