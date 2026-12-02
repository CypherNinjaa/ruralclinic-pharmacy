import { cva } from "class-variance-authority";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "../../lib/utils.js";

const alertVariants = cva(
  "flex items-start gap-3 rounded-xl border p-4 text-sm",
  {
    variants: {
      variant: {
        default: "border-border bg-card text-foreground",
        success: "border-emerald-200 bg-emerald-50 text-emerald-950",
        warning: "border-amber-200 bg-amber-50 text-amber-950",
        destructive: "border-red-200 bg-red-50 text-red-950",
        info: "border-blue-200 bg-blue-50 text-blue-950",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const ICONS = {
  default: Info,
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  destructive: AlertCircle,
};

export function Alert({
  variant = "default",
  title,
  message,
  errors = [],
  className,
  children,
}) {
  const Icon = ICONS[variant] || Info;
  if (!title && !message && !children && errors.length === 0) return null;

  return (
    <div
      role="alert"
      className={cn(alertVariants({ variant }), className)}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-semibold leading-snug">{title}</p>}
        {message && <p className="text-sm opacity-90">{message}</p>}
        {errors.length > 0 && (
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
            {errors.map((err, i) => (
              <li key={i}>
                <strong>{err.field}:</strong> {err.message}
              </li>
            ))}
          </ul>
        )}
        {children}
      </div>
    </div>
  );
}
