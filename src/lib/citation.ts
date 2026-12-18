/**
 * 引用真实性校验（纯函数，可在客户端运行）
 *
 * 两件事：
 * 1) 解析正文中的 [n] 标记，确认每个编号都有对应的检索来源；
 * 2) 检查来源切块能否回查到知识库原文（grounded），识别「看似有引用、实则无依据」。
 */

import type { SourceRef } from "./agent/types";

export interface CitationItem {
  index: number;
  docTitle: string;
  heading: string;
  /** 正文是否出现该编号 */
  cited: boolean;
  /** 出现次数 */
  count: number;
  /** 原文可回查；null 表示旧数据未记录 */
  grounded: boolean | null;
}

export interface CitationReport {
  totalSources: number;
  /** 被正文引用的来源数量 */
  citedSources: number;
  /** 正文引用标记总数 */
  markerCount: number;
  /** 原文可回查的来源数量 */
  groundedSources: number;
  /** 被引用但无法回查原文的来源编号 */
  ungroundedIndexes: number[];
  /** 无对应来源的编号 */
  unmatchedIndexes: number[];
  items: CitationItem[];
}

export interface CitationTextSegment {
  type: "text" | "citation";
  text: string;
  index?: number;
}

/** 将一段文本拆分为普通文本与 [n] 引用标记，供渲染组件生成可点击引用 */
export function splitCitationText(text: string): CitationTextSegment[] {
  const segments: CitationTextSegment[] = [];
  const pattern = /\[(\d{1,2})\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", text: text.slice(lastIndex, match.index) });
    }
    segments.push({
      type: "citation",
      text: match[0],
      index: Number(match[1]),
    });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    segments.push({ type: "text", text: text.slice(lastIndex) });
  }
  return segments;
}

export function verifyCitations(content: string, sources: SourceRef[]): CitationReport {
  const counts = new Map<number, number>();
  const pattern = /\[(\d{1,2})\]/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content)) !== null) {
    const index = Number(match[1]);
    counts.set(index, (counts.get(index) ?? 0) + 1);
  }

  const validIndexes = new Set(sources.map((_, index) => index + 1));
  const unmatchedIndexes = Array.from(counts.keys())
    .filter((index) => !validIndexes.has(index))
    .sort((a, b) => a - b);

  const items: CitationItem[] = sources.map((source, index) => {
    const citationIndex = index + 1;
    return {
      index: citationIndex,
      docTitle: source.docTitle,
      heading: source.heading,
      cited: counts.has(citationIndex),
      count: counts.get(citationIndex) ?? 0,
      grounded: source.grounded ?? null,
    };
  });

  return {
    totalSources: sources.length,
    citedSources: items.filter((item) => item.cited).length,
    markerCount: Array.from(counts.values()).reduce((sum, value) => sum + value, 0),
    groundedSources: items.filter((item) => item.grounded === true).length,
    ungroundedIndexes: items
      .filter((item) => item.cited && item.grounded === false)
      .map((item) => item.index),
    unmatchedIndexes,
    items,
  };
}
