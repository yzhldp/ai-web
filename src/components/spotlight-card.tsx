"use client";

import { useRef, type MouseEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * 鼠标跟随聚光卡片
 * 悬停时在卡片内跟随指针显示柔光，用于首页能力卡片与社区项目卡片。
 */
export function SpotlightCard({
  children,
  className,
  spotlightClassName,
}: {
  children: ReactNode;
  className?: string;
  spotlightClassName?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function handleMouseMove(event: MouseEvent<HTMLDivElement>) {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    element.style.setProperty(
      "--spotlight-x",
      `${event.clientX - rect.left}px`
    );
    element.style.setProperty(
      "--spotlight-y",
      `${event.clientY - rect.top}px`
    );
  }

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      className={cn("group/spotlight relative overflow-hidden", className)}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-300 group-hover/spotlight:opacity-100",
          spotlightClassName
        )}
        style={{
          background:
            "radial-gradient(420px circle at var(--spotlight-x, 50%) var(--spotlight-y, 50%), hsl(var(--primary) / 0.16), transparent 62%)",
        }}
      />
      <div className="relative z-10 flex h-full flex-col">{children}</div>
    </div>
  );
}
