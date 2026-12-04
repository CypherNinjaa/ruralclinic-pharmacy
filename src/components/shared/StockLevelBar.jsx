import { cn } from "../../lib/utils.js";

export function StockLevelBar({ current, reorder = 10, className }) {
  if (current === undefined || current === null) return null;
  const ceiling = Math.max((reorder ?? 10) * 2, 10);
  const pct = Math.min(100, Math.round((current / ceiling) * 100));
  const barColor =
    current === 0
      ? "bg-red-600"
      : current <= (reorder ?? 10)
        ? "bg-amber-500"
        : "bg-emerald-600";

  return (
    <div
      className={cn("h-1.5 w-full overflow-hidden rounded bg-muted", className)}
      title={`${current} / ${ceiling}`}
    >
      <div
        className={cn(
          "h-full rounded transition-[width,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
          barColor,
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
