import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Pill,
  RefreshCw,
} from "lucide-react";
import { getPatientDashboard } from "../lib/api.js";
import { formatShortDate } from "../lib/utils.js";
import { EmptyState } from "../components/shared/EmptyState.jsx";
import { LoadingSkeleton } from "../components/shared/LoadingSkeleton.jsx";
import { MetricStrip } from "../components/shared/MetricStrip.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { PushNotificationCard } from "../components/shared/PushNotificationCard.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { WindowStatusBadge } from "../components/shared/WindowStatusBadge.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Button } from "../components/ui/button.jsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card.jsx";

const STOCK_LABEL = {
  in_stock: "In Stock",
  low_stock: "Low Stock",
  out_of_stock: "Out of Stock",
  unmatched: "Not in Stock",
};

const STOCK_BADGE = {
  in_stock: "healthy",
  low_stock: "low_stock",
  out_of_stock: "out_of_stock",
  unmatched: "unmatched",
};

export function PatientDashboardPage({ user, onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getPatientDashboard();
      setData(res.data);
    } catch (err) {
      setError(err.message || "Failed to load patient dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const stats = data?.stats || {};
  const activeRx = data?.activePrescriptions || [];
  const recentHistory = data?.recentHistory || [];

  const metrics = [
    {
      key: "total",
      label: "Total Prescriptions",
      value: stats.totalPrescriptions ?? 0,
      tone: "neutral",
      icon: FileText,
    },
    {
      key: "open",
      label: "3-Day Window Open",
      value: stats.openWindowCount ?? 0,
      tone: (stats.openWindowCount ?? 0) > 0 ? "info" : "neutral",
      icon: Clock,
      hint:
        (stats.expiringSoonCount ?? 0) > 0
          ? `${stats.expiringSoonCount} expiring soon`
          : undefined,
    },
    {
      key: "dispensed",
      label: "Dispensed",
      value: stats.dispensedCount ?? 0,
      tone: "success",
      icon: CheckCircle2,
      onClick: () => onNavigate("patient-history"),
    },
    {
      key: "expired",
      label: "Window Expired",
      value: stats.expiredCount ?? 0,
      tone: (stats.expiredCount ?? 0) > 0 ? "destructive" : "neutral",
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={user?.name || "Patient Portal"}
        subtitle={`Patient ID ${user?.patientId || "—"} · 3-day prescription window and medicine stock`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            <Button size="sm" onClick={() => onNavigate("patient-history")}>
              <History className="h-4 w-4" />
              Full History
            </Button>
          </>
        }
      />

      {error && <Alert variant="destructive" title="Error" message={error} />}

      <MetricStrip items={metrics} loading={loading && !data} />

      <PushNotificationCard
        title="Mobile Push Alerts for Your Prescriptions"
        description="Receive updates when medicines are appended, a 3-day window reopens, or your prescription is dispensed"
      />

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[17px] font-medium text-foreground">
            Active Prescriptions & 3-Day Window
          </h3>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {activeRx.length} active
          </span>
        </div>

        {loading && !data ? (
          <LoadingSkeleton rows={4} />
        ) : activeRx.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="No active pending prescriptions"
            description="Past prescriptions are dispensed or archived"
            action={
              <Button size="sm" onClick={() => onNavigate("patient-history")}>
                <History className="h-4 w-4" />
                Open Patient History
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            {activeRx.map((rx) => (
              <Card key={rx.prescriptionId}>
                <CardHeader className="border-b border-border flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-sm font-medium text-primary">
                        {rx.prescriptionId}
                      </span>
                      <StatusBadge status={rx.status} />
                      <WindowStatusBadge
                        windowStatus={rx.windowStatus}
                        windowRemainingMs={rx.windowRemainingMs}
                        windowExpiresAt={rx.windowExpiresAt}
                      />
                    </div>
                    <CardDescription className="mt-1">
                      {rx.doctorName}
                      {rx.clinicName ? ` · ${rx.clinicName}` : ""}
                      {rx.diagnosis ? ` — ${rx.diagnosis}` : ""}
                    </CardDescription>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground tabular-nums">
                    Prescribed {formatShortDate(rx.prescribedAt)}
                  </p>
                </CardHeader>

                <CardContent className="pt-4 space-y-3">
                  {rx.windowStatus === "expired" && (
                    <Alert
                      variant="warning"
                      title="3-Day Window Expired"
                      message="Ask the clinic pharmacist to reopen the 3-day window before collecting these medicines"
                    />
                  )}

                  <div className="divide-y divide-border rounded-lg border border-border">
                    {(rx.items || []).map((item, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center text-sm"
                      >
                        <div className="flex items-start gap-2.5">
                          <Pill
                            className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-medium text-foreground">
                              {item.medicineName}
                              <span className="ml-2 font-mono text-xs font-normal text-muted-foreground tabular-nums">
                                {item.dosage} {item.dosageUnit} · Qty{" "}
                                {item.quantity}
                              </span>
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {[item.frequency, item.duration, item.instructions]
                                .filter(Boolean)
                                .join(" · ") || "As directed"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          {item.shelfLocation && (
                            <span className="font-mono text-xs text-muted-foreground">
                              {item.shelfLocation}
                            </span>
                          )}
                          <StatusBadge
                            status={STOCK_BADGE[item.stockState] || "info"}
                            label={
                              STOCK_LABEL[item.stockState] || item.stockState
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {recentHistory.length > 0 && (
        <Card>
          <CardHeader className="border-b border-border flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Prescription Timeline</CardTitle>
              <CardDescription>
                Latest prescriptions & dispensing status for {user?.patientId}
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate("patient-history")}
            >
              View all
            </Button>
          </CardHeader>
          <CardContent className="divide-y divide-border pt-2">
            {recentHistory.slice(0, 4).map((rx) => (
              <div
                key={rx.prescriptionId}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-foreground">
                    <span className="font-mono text-xs font-semibold text-primary mr-2">
                      {rx.prescriptionId}
                    </span>
                    {rx.diagnosis || "General consultation"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {rx.doctorName} · {formatShortDate(rx.prescribedAt)} ·{" "}
                    {rx.items?.length || 0} medicine(s)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={rx.status} />
                  <WindowStatusBadge
                    windowStatus={rx.windowStatus}
                    windowRemainingMs={rx.windowRemainingMs}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
