import { cn } from "../../lib/utils.js";

export function Textarea({ className, error = false, ...props }) {
  return (
    <textarea
      aria-invalid={error || undefined}
      className={cn(
        "flex min-h-[76px] w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground shadow-2xs transition-colors placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70",
        error && "border-destructive focus-visible:ring-destructive",
        className,
      )}
      {...props}
    />
  );
}
