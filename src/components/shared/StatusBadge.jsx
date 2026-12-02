import { Badge } from "../ui/badge.jsx";

const STATUS_MAP = {
  pending: { variant: "warning", label: "Pending" },
  matched: { variant: "info", label: "Matched" },
  dispensed: { variant: "success", label: "Dispensed" },
  cancelled: { variant: "secondary", label: "Cancelled" },
  completed: { variant: "success", label: "Completed" },
  flagged: { variant: "destructive", label: "Flagged" },
  confirmed: { variant: "success", label: "Confirmed" },
  skipped: { variant: "secondary", label: "Skipped" },
  exact: { variant: "success", label: "Exact" },
  generic: { variant: "info", label: "Generic" },
  alternative: { variant: "warning", label: "Alternative" },
  unmatched: { variant: "destructive", label: "Unmatched" },
  critical: { variant: "destructive", label: "Critical" },
  warning: { variant: "warning", label: "Warning" },
  info: { variant: "info", label: "Info" },
  out_of_stock: { variant: "destructive", label: "Out of stock" },
  low_stock: { variant: "warning", label: "Low stock" },
  healthy: { variant: "success", label: "In stock" },
  resolved: { variant: "success", label: "Resolved" },
};

export function StatusBadge({ status, label, className }) {
  const key = String(status || "").toLowerCase();
  const entry = STATUS_MAP[key] || {
    variant: "secondary",
    label: status || "Unknown",
  };
  return (
    <Badge variant={entry.variant} className={className}>
      {label ?? entry.label}
    </Badge>
  );
}
