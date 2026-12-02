import { Check } from "lucide-react";
import { cn } from "../../lib/utils.js";

export function StepProgress({ steps = [], currentStep = 1, label = "Steps" }) {
  return (
    <nav
      aria-label={label}
      className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 shadow-2xs"
    >
      {steps.map((stepLabel, idx) => {
        const num = idx + 1;
        const done = currentStep > num;
        const active = currentStep === num;
        return (
          <div key={stepLabel} className="flex flex-1 items-center gap-2 min-w-[120px]">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums transition-colors",
                  done &&
                    "border-primary bg-primary text-primary-foreground",
                  active &&
                    "border-primary bg-accent text-accent-foreground ring-2 ring-primary/20",
                  !done &&
                    !active &&
                    "border-border bg-muted text-muted-foreground",
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : num}
              </span>
              <span
                className={cn(
                  "text-sm font-medium whitespace-nowrap",
                  active || done ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {stepLabel}
              </span>
            </div>
            {idx < steps.length - 1 && (
              <div
                className={cn(
                  "hidden h-px flex-1 sm:block",
                  done ? "bg-primary" : "bg-border",
                )}
                aria-hidden="true"
              />
            )}
          </div>
        );
      })}
    </nav>
  );
}
