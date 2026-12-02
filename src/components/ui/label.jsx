import { cn } from "../../lib/utils.js";

export function Label({ className, required, children, ...props }) {
  return (
    <label
      className={cn(
        "inline-flex items-center gap-1 text-sm font-medium text-foreground",
        className,
      )}
      {...props}
    >
      {children}
      {required && (
        <span className="text-destructive" aria-hidden="true">
          *
        </span>
      )}
    </label>
  );
}
