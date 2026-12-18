"use client";

import {
  Children,
  Fragment,
  cloneElement,
  isValidElement,
  type ReactNode,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { splitCitationText } from "@/lib/citation";
import { useLanguage } from "@/components/language-provider";
import type { SourceRef } from "@/lib/agent/types";
import { cn } from "@/lib/utils";

interface CitationContext {
  sources?: SourceRef[];
  onCitationClick?: (index: number) => void;
  t: (text: string) => string;
}

function CitationMark({
  index,
  sources,
  onCitationClick,
  t,
}: {
  index: number;
  sources?: SourceRef[];
  onCitationClick?: (index: number) => void;
  t: (text: string) => string;
}) {
  const source = sources?.[index - 1];
  const hasSourceList = Boolean(sources);
  const valid = !hasSourceList || Boolean(source);
  const title = valid
    ? source
      ? `${source.docTitle} · ${source.heading}`
      : t("查看引用来源")
    : t("无效引用");

  const baseClass = cn(
    "mx-0.5 inline-flex h-4 min-w-[1.15rem] items-center justify-center rounded px-1 align-super text-[9px] font-semibold leading-none transition-colors",
    valid
      ? "bg-primary/10 text-primary"
      : "bg-rose-500/15 text-rose-600 dark:text-rose-300"
  );

  if (!valid) {
    return (
      <span title={title} className={baseClass}>
        [{index}]
      </span>
    );
  }

  if (onCitationClick) {
    return (
      <button
        type="button"
        title={title}
        onClick={() => onCitationClick(index)}
        className={cn(baseClass, "cursor-pointer hover:bg-primary/20")}
      >
        {index}
      </button>
    );
  }

  if (hasSourceList) {
    return (
      <a
        href={`#source-${index}`}
        title={title}
        className={cn(baseClass, "hover:bg-primary/20")}
      >
        {index}
      </a>
    );
  }

  return (
    <span title={title} className={baseClass}>
      {index}
    </span>
  );
}

function enhanceCitations(
  children: ReactNode,
  context: CitationContext
): ReactNode {
  return Children.map(children, (child) => {
    if (typeof child === "string") {
      const segments = splitCitationText(child);
      if (segments.every((segment) => segment.type === "text")) {
        return child;
      }
      return segments.map((segment, index) => {
        if (segment.type === "citation") {
          return (
            <CitationMark
              key={`cite-${index}`}
              index={segment.index ?? 0}
              sources={context.sources}
              onCitationClick={context.onCitationClick}
              t={context.t}
            />
          );
        }
        return <Fragment key={`text-${index}`}>{segment.text}</Fragment>;
      });
    }
    if (
      isValidElement<{ children?: ReactNode }>(child) &&
      child.type !== "code" &&
      child.type !== "pre" &&
      child.props.children !== undefined
    ) {
      return cloneElement(
        child,
        undefined,
        enhanceCitations(child.props.children, context)
      );
    }
    return child;
  });
}

/**
 * 方案内容的 Markdown 渲染组件
 * 支持将正文中的 [n] 渲染为可点击引用标记，并关联来源标题与无效引用提示。
 */
export function Markdown({
  content,
  sources,
  onCitationClick,
}: {
  content: string;
  sources?: SourceRef[];
  onCitationClick?: (index: number) => void;
}) {
  const { t } = useLanguage();
  const context: CitationContext = { sources, onCitationClick, t };
  const render = (children: ReactNode) => enhanceCitations(children, context);

  return (
    <div className="prose-sm max-w-none space-y-3 text-sm leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-xl font-bold text-foreground">
              {render(children)}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-5 border-b pb-1.5 text-lg font-bold text-primary">
              {render(children)}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3 text-base font-semibold text-foreground">
              {render(children)}
            </h3>
          ),
          p: ({ children }) => (
            <p className="leading-relaxed">{render(children)}</p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc space-y-1 pl-5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1 pl-5">{children}</ol>
          ),
          li: ({ children }) => <li>{render(children)}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-foreground">
              {render(children)}
            </strong>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-primary/40 bg-primary/5 px-4 py-2 italic text-muted-foreground">
              {render(children)}
            </blockquote>
          ),
          code: ({ children }) => (
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
              {children}
            </code>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border px-3 py-1.5 text-left font-semibold">
              {render(children)}
            </th>
          ),
          td: ({ children }) => (
            <td className="border px-3 py-1.5">{render(children)}</td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
