import { cn } from "@/lib/utils";

const PARTICLES = [
  { left: "8%", top: "18%", size: 4, delay: "0s", duration: "6s" },
  { left: "18%", top: "64%", size: 3, delay: "1.2s", duration: "7s" },
  { left: "32%", top: "12%", size: 2, delay: "2.4s", duration: "5.5s" },
  { left: "55%", top: "80%", size: 3, delay: "0.8s", duration: "8s" },
  { left: "72%", top: "22%", size: 4, delay: "1.8s", duration: "6.5s" },
  { left: "86%", top: "58%", size: 2, delay: "3s", duration: "7.5s" },
  { left: "93%", top: "32%", size: 3, delay: "0.4s", duration: "6.2s" },
];

/**
 * 工作台类页面顶部轻量背景装饰
 * 仅保留淡网格与顶部光晕，避免干扰表单与数据阅读。
 */
export function PageBackdrop({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 h-[520px] overflow-hidden",
        className
      )}
    >
      <div className="tech-grid tech-grid-fade absolute inset-0 opacity-70 dark:opacity-50" />
      <div className="absolute left-1/2 top-0 h-72 w-[44rem] max-w-full -translate-x-1/2 -translate-y-1/3 rounded-full bg-primary/10 blur-3xl dark:bg-primary/15" />
      <div className="absolute -right-16 top-10 h-64 w-64 rounded-full bg-cyan-400/15 blur-3xl dark:bg-cyan-500/10" />
    </div>
  );
}

/**
 * 科技感背景装饰层
 * 包含网格、极光光晕与浮行粒子，供首页与登录页复用。
 */
export function TechBackdrop({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className
      )}
    >
      <div className="tech-grid tech-grid-fade absolute inset-0 opacity-80 dark:opacity-60" />
      <div className="animate-aurora absolute -left-32 -top-36 h-[30rem] w-[30rem] rounded-full bg-blue-400/30 blur-3xl dark:bg-blue-600/20" />
      <div className="animate-aurora-slow absolute -right-28 top-4 h-[26rem] w-[26rem] rounded-full bg-cyan-300/30 blur-3xl dark:bg-cyan-500/20" />
      <div className="animate-pulse-glow absolute left-1/3 top-1/2 h-[24rem] w-[24rem] -translate-x-1/2 rounded-full bg-violet-300/25 blur-3xl dark:bg-violet-600/15" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent" />

      {PARTICLES.map((particle, index) => (
        <span
          key={index}
          className="animate-float absolute rounded-full bg-primary/40 shadow-[0_0_12px_hsl(var(--primary)/0.8)]"
          style={{
            left: particle.left,
            top: particle.top,
            width: particle.size,
            height: particle.size,
            animationDelay: particle.delay,
            animationDuration: particle.duration,
          }}
        />
      ))}
    </div>
  );
}
