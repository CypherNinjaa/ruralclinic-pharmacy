import { ArrowRight } from "lucide-react";
import { cn, formatShortDate } from "../../lib/utils.js";
import { Button } from "../ui/button.jsx";
import { StatusBadge } from "./StatusBadge.jsx";
import { WindowStatusBadge } from "./WindowStatusBadge.jsx";

export function PrescriptionQueueCard({
  prescription,
  actionLabel = "Open",
  onAction,
  secondaryAction,
  className,
}) {
  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 sm:flex-row sm:items-center",
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-primary">
            {prescription.prescriptionId}
          </span>
          <StatusBadge status={prescription.status} />
          <WindowStatusBadge
            windowStatus={prescription.windowStatus}
            windowRemainingMs={prescription.windowRemainingMs}
            windowExpiresAt={prescription.windowExpiresAt}
          />
          <span className="text-xs text-muted-foreground">
            {prescription.itemsCount ??
              prescription.itemCount ??
              prescription.items?.length ??
              0}{" "}
            item(s)
          </span>
        </div>
        <p className="truncate text-sm font-medium text-foreground">
          {prescription.patientName}
          {prescription.patientAge != null ? `, ${prescription.patientAge}y` : ""}
          {prescription.diagnosis ? (
            <span className="font-normal text-muted-foreground">
              {" "}
              — {prescription.diagnosis}
            </span>
          ) : null}
        </p>
        <p className="text-xs text-muted-foreground">
          {prescription.doctorName}
          {prescription.prescribedAt
            ? ` · ${formatShortDate(prescription.prescribedAt)}`
            : ""}
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {secondaryAction}
        {onAction && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onAction(prescription.prescriptionId)}
          >
            {actionLabel}
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}
