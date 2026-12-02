import { Card, CardContent } from "../ui/card.jsx";
import { cn } from "../../lib/utils.js";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}) {
  return (
    <Card className={cn("border-dashed", className)}>
      <CardContent className="flex flex-col items-center justify-center py-10 text-center">
        {Icon && (
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        {description && (
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {description}
          </p>
        )}
        {action && <div className="mt-4">{action}</div>}
      </CardContent>
    </Card>
  );
}
