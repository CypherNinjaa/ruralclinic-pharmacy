import { Clock } from "lucide-react";
import { Badge } from "../ui/badge.jsx";

function formatRemaining(ms) {
  if (!ms || ms <= 0) return "0h";
  const totalHours = Math.floor(ms / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h left`;
  const mins = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
  return hours > 0 ? `${hours}h ${mins}m left` : `${Math.max(1, mins)}m left`;
}

export function WindowStatusBadge({
  windowStatus,
  windowRemainingMs,
  windowExpiresAt,
  className,
}) {
  if (!windowStatus) return null;

  if (windowStatus === "dispensed") {
    return (
      <Badge variant="success" className={className}>
        Dispensed
      </Badge>
    );
  }
  if (windowStatus === "cancelled") {
    return (
      <Badge variant="secondary" className={className}>
        Cancelled
      </Badge>
    );
  }

  const remaining = formatRemaining(windowRemainingMs);
  const title = windowExpiresAt
    ? `3-day window expires ${new Date(windowExpiresAt).toLocaleString()}`
    : undefined;

  if (windowStatus === "expired") {
    return (
      <Badge variant="destructive" className={className} title={title}>
        <Clock className="h-3 w-3" />
        3d Window Expired
      </Badge>
    );
  }

  if (windowStatus === "expiring_soon") {
    return (
      <Badge variant="warning" className={className} title={title}>
        <Clock className="h-3 w-3" />
        3d Window · {remaining}
      </Badge>
    );
  }

  return (
    <Badge variant="info" className={className} title={title}>
      <Clock className="h-3 w-3" />
      3d Window · {remaining}
    </Badge>
  );
}
