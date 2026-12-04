import { cn } from "../../lib/utils.js";

export function PageHeader({ title, subtitle, actions, className }) {
  return (
    <div
      className={cn(
        "mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="space-y-1">
        <h2 className="text-[28px] leading-[1.15] font-medium tracking-[-0.02em] text-foreground">
          {title}
        </h2>
        {subtitle && (
          <p className="max-w-2xl text-sm text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
