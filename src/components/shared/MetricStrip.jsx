import { cn } from "../../lib/utils.js";

const VALUE_TONE_MAP = {
  neutral: "text-foreground",
  success: "text-foreground",
  warning: "text-amber-700",
  destructive: "text-destructive",
  info: "text-primary",
};

const DOT_MAP = {
  neutral: "bg-border",
  success: "bg-emerald-600",
  warning: "bg-amber-600",
  destructive: "bg-red-600",
  info: "bg-primary",
};

export function MetricStrip({ items = [], loading = false }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => {
        const tone = item.tone || "neutral";
        const clickable = typeof item.onClick === "function";
        const Wrapper = clickable ? "button" : "div";

        return (
          <Wrapper
            key={item.key || item.label}
            type={clickable ? "button" : undefined}
            onClick={item.onClick}
            className={cn(
              "flex flex-col justify-between rounded-xl border border-border bg-card p-5 text-left shadow-[0_1px_2px_rgba(16,32,28,0.04)] transition-[border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
              clickable && "cursor-pointer hover:border-primary/40 hover:bg-secondary/30",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-normal text-muted-foreground">
                {item.label}
              </span>
              {tone !== "neutral" && (
                <span
                  className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT_MAP[tone])}
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="mt-4 flex items-baseline justify-between gap-2">
              <span
                className={cn(
                  "font-mono text-[28px] leading-none font-medium tabular-nums",
                  VALUE_TONE_MAP[tone],
                )}
              >
                {loading ? "—" : item.value}
              </span>
              {item.hint && (
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {item.hint}
                </span>
              )}
            </div>
          </Wrapper>
        );
      })}
    </div>
  );
}
