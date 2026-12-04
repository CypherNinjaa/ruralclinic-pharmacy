import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardEdit,
  FilePlus2,
  Package,
  PackagePlus,
  Pill,
  Plus,
  RefreshCw,
} from "lucide-react";
import { getDashboardSummary } from "../lib/api.js";
import { formatRelativeTime } from "../lib/utils.js";
import { AppendPrescriptionDialog } from "../components/shared/AppendPrescriptionDialog.jsx";
import { EmptyState } from "../components/shared/EmptyState.jsx";
import { MetricStrip } from "../components/shared/MetricStrip.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { PrescriptionQueueCard } from "../components/shared/PrescriptionQueueCard.jsx";
import { RestockDialog } from "../components/shared/RestockDialog.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { StockLevelBar } from "../components/shared/StockLevelBar.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Button } from "../components/ui/button.jsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card.jsx";

export function OverviewPage({ onNavigate, onOpenPrescription, onSummaryLoad }) {
  const { t } = useTranslation();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [restockTarget, setRestockTarget] = useState(null);
  const [appendTarget, setAppendTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getDashboardSummary();
      setSummary(res.data);
      onSummaryLoad?.(res.data);
    } catch (err) {
      setError(err.message || "Failed to load pharmacy overview.");
    } finally {
      setLoading(false);
    }
  }, [onSummaryLoad]);

  useEffect(() => {
    load();
  }, [load]);

  const metrics = [
    {
      key: "total",
      label: t("overview.metrics.total_items"),
      value: summary?.inventory?.totalItems ?? 0,
      tone: "neutral",
      icon: Package,
      hint: `${summary?.inventory?.healthy ?? 0} healthy`,
      onClick: () => onNavigate("inventory"),
    },
    {
      key: "low",
      label: t("overview.metrics.low_stock"),
      value: summary?.inventory?.lowStock ?? 0,
      tone: (summary?.inventory?.lowStock ?? 0) > 0 ? "warning" : "success",
      icon: AlertTriangle,
      onClick: () => onNavigate("inventory"),
    },
    {
      key: "out",
      label: t("overview.metrics.out_of_stock"),
      value: summary?.inventory?.outOfStock ?? 0,
      tone: (summary?.inventory?.outOfStock ?? 0) > 0 ? "destructive" : "success",
      icon: Pill,
      onClick: () => onNavigate("alerts"),
    },
    {
      key: "alerts",
      label: t("overview.metrics.open_alerts"),
      value: summary?.alerts?.total ?? 0,
      tone: (summary?.alerts?.critical ?? 0) > 0 ? "destructive" : "info",
      icon: BellRing,
      hint:
        (summary?.alerts?.critical ?? 0) > 0
          ? `${summary.alerts.critical} critical`
          : undefined,
      onClick: () => onNavigate("alerts"),
    },
  ];

  const queue = summary?.queue || [];
  const watchlist = summary?.watchlist || [];
  const activities = summary?.activities || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("overview.title")}
        subtitle={t("overview.subtitle")}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              {t("common.refresh")}
            </Button>
            <Button size="sm" onClick={() => onNavigate("new")}>
              <FilePlus2 className="h-4 w-4" />
              {t("app.tabs.new")}
            </Button>
          </>
        }
      />

      {error && (
        <Alert variant="destructive" title={t("common.error")} message={error} />
      )}

      <MetricStrip items={metrics} loading={loading && !summary} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column (7/12): Prescription queue + Live activity */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border">
              <div>
                <CardTitle>{t("overview.queue_title")}</CardTitle>
                <CardDescription>
                  {summary?.prescriptions
                    ? `${summary.prescriptions.pending} pending · ${summary.prescriptions.matched} matched · ${summary.prescriptions.dispensed} dispensed`
                    : "Pending & matched prescriptions"}
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate("dispense")}
              >
                {t("overview.actions.view_all")}
              </Button>
            </CardHeader>
            <CardContent className="pt-4 space-y-2.5">
              {queue.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title={t("overview.queue_empty")}
                  action={
                    <Button size="sm" onClick={() => onNavigate("new")}>
                      <FilePlus2 className="h-4 w-4" />
                      {t("app.tabs.new")}
                    </Button>
                  }
                />
              ) : (
                queue.map((rx) => (
                  <PrescriptionQueueCard
                    key={rx.prescriptionId}
                    prescription={rx}
                    actionLabel={t("overview.actions.dispense_now")}
                    onAction={(id) => onOpenPrescription("dispense", id)}
                    secondaryAction={
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setAppendTarget(rx)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Append
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            onOpenPrescription("edit", rx.prescriptionId)
                          }
                        >
                          <ClipboardEdit className="h-3.5 w-3.5" />
                          {t("overview.actions.edit_rx")}
                        </Button>
                      </>
                    }
                  />
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border">
              <div className="flex items-center gap-2">
                <Activity
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <CardTitle>{t("overview.activity_title")}</CardTitle>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate("history")}
              >
                {t("app.tabs.history")}
              </Button>
            </CardHeader>
            <CardContent className="pt-4">
              {activities.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">
                  {t("overview.activity_empty")}
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {activities.slice(0, 6).map((act) => (
                    <li
                      key={act._id}
                      className="flex items-start justify-between gap-3 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">
                          {act.title}
                        </p>
                        {act.details && (
                          <p className="text-xs text-muted-foreground">
                            {act.details}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={act.status} />
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          {formatRelativeTime(act.createdAt)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right column (5/12): Stock safety watchlist + Clinic quick panel */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border">
              <div>
                <CardTitle>{t("overview.watchlist_title")}</CardTitle>
                <CardDescription>
                  {t("alerts.inventory_panel.subtitle")}
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate("inventory")}
              >
                {t("overview.actions.view_all")}
              </Button>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              {watchlist.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title={t("overview.watchlist_empty")}
                />
              ) : (
                watchlist.map((item) => {
                  const isOut = item.stockQuantity === 0;
                  return (
                    <div
                      key={item._id}
                      className="rounded-lg border border-border p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {item.name}
                          </p>
                          <p className="font-mono text-xs text-muted-foreground">
                            {item.shelfLocation || "Shelf —"} ·{" "}
                            {item.strength || item.dosageForm}
                          </p>
                        </div>
                        <StatusBadge
                          status={isOut ? "out_of_stock" : "low_stock"}
                        />
                      </div>
                      <StockLevelBar
                        current={item.stockQuantity}
                        reorder={item.reorderThreshold ?? 10}
                      />
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono tabular-nums text-muted-foreground">
                          {item.stockQuantity} / reorder{" "}
                          {item.reorderThreshold ?? 10} {item.unit || "units"}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setRestockTarget(item)}
                        >
                          <PackagePlus className="h-3.5 w-3.5" />
                          {t("overview.actions.restock")}
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <img
              src="/clinic-hero-banner.jpg"
              alt="RuralClinic Pharmacy dispensing desk"
              className="h-36 w-full object-cover border-b border-border"
            />
            <CardContent className="pt-4 space-y-3">
              <div>
                <h3 className="text-[15px] font-medium text-foreground">
                  {t("app.title")}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t("app.subtitle")}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate("dispense")}
                >
                  <Pill className="h-3.5 w-3.5" />
                  {t("app.tabs.dispense")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate("inventory")}
                >
                  <Package className="h-3.5 w-3.5" />
                  {t("app.tabs.inventory")}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <RestockDialog
        item={restockTarget}
        onClose={() => setRestockTarget(null)}
        onSuccess={load}
      />

      <AppendPrescriptionDialog
        prescription={appendTarget}
        onClose={() => setAppendTarget(null)}
        onSuccess={load}
      />
    </div>
  );
}
