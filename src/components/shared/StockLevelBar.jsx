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
      className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}
      title={`${current} / ${ceiling}`}
    >
      <div
        className={cn("h-full rounded-full transition-all", barColor)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
