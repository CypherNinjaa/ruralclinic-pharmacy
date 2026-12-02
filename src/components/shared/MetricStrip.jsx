import { cn } from "../../lib/utils.js";

const TONE_MAP = {
  neutral: "border-border bg-card text-foreground",
  success: "border-emerald-200 bg-card text-foreground",
  warning: "border-amber-300 bg-amber-50/40 text-foreground",
  destructive: "border-red-300 bg-red-50/40 text-foreground",
  info: "border-blue-200 bg-blue-50/40 text-foreground",
};

const DOT_MAP = {
  neutral: "bg-primary",
  success: "bg-emerald-600",
  warning: "bg-amber-600",
  destructive: "bg-red-600",
  info: "bg-blue-600",
};

export function MetricStrip({ items = [], loading = false }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => {
        const tone = item.tone || "neutral";
        const Icon = item.icon;
        const clickable = typeof item.onClick === "function";
        const Wrapper = clickable ? "button" : "div";

        return (
          <Wrapper
            key={item.key || item.label}
            type={clickable ? "button" : undefined}
            onClick={item.onClick}
            className={cn(
              "flex flex-col justify-between rounded-xl border p-4 text-left shadow-2xs transition-colors",
              TONE_MAP[tone],
              clickable && "cursor-pointer hover:border-primary/50",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span
                  className={cn("h-2 w-2 rounded-full", DOT_MAP[tone])}
                  aria-hidden="true"
                />
                {item.label}
              </span>
              {Icon && (
                <Icon
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                {loading ? "—" : item.value}
              </span>
              {item.hint && (
                <span className="text-xs text-muted-foreground">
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
