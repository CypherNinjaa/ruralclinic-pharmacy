import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  PackagePlus,
  RefreshCw,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  getActiveStockAlerts,
  getAlertLogs,
  listInventory,
  resolveAlert,
  sendStockSummaryPush,
  updateAlertChannel,
} from "../lib/api.js";
import { formatDateTime, formatMonthYear } from "../lib/utils.js";
import { EmptyState } from "../components/shared/EmptyState.jsx";
import { LoadingSkeleton } from "../components/shared/LoadingSkeleton.jsx";
import { MetricStrip } from "../components/shared/MetricStrip.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { PushNotificationCard } from "../components/shared/PushNotificationCard.jsx";
import { RestockDialog } from "../components/shared/RestockDialog.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { StockLevelBar } from "../components/shared/StockLevelBar.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import { Card, CardContent } from "../components/ui/card.jsx";
import { Switch } from "../components/ui/switch.jsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table.jsx";
import { TabsList, TabsTrigger } from "../components/ui/tabs.jsx";

export function AlertsPage({ onAlertsChanged }) {
  const { t } = useTranslation();
  const [subTab, setSubTab] = useState("active");
  const [logResolvedFilter, setLogResolvedFilter] = useState("false");
  const [autoRefresh, setAutoRefresh] = useState(false);

  const [activeAlerts, setActiveAlerts] = useState([]);
  const [alertLogs, setAlertLogs] = useState([]);
  const [lowItems, setLowItems] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    critical: 0,
    warning: 0,
    info: 0,
  });

  const [loading, setLoading] = useState(true);
  const [resolvingId, setResolvingId] = useState(null);
  const [error, setError] = useState(null);
  const [restockTarget, setRestockTarget] = useState(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNotice, setPushNotice] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [openLogsRes, activeRes, logsRes, lowInvRes] = await Promise.all([
        getAlertLogs({ resolved: "false", limit: 200 }),
        getActiveStockAlerts(),
        getAlertLogs({ resolved: logResolvedFilter, limit: 100 }),
        listInventory({ lowStock: true, limit: 100 }),
      ]);

      const openList = openLogsRes.data || [];
      setStats({
        total: openList.length,
        critical: openList.filter((a) => a.severity === "critical").length,
        warning: openList.filter((a) => a.severity === "warning").length,
        info: openList.filter((a) => a.severity === "info").length,
      });
      setActiveAlerts(activeRes.data || []);
      setAlertLogs(logsRes.data || []);
      setLowItems(lowInvRes.data || []);
    } catch (err) {
      setError(err.message || "Failed to fetch alerts.");
    } finally {
      setLoading(false);
    }
  }, [logResolvedFilter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [autoRefresh, load]);

  const handleResolve = async (id) => {
    setResolvingId(id);
    try {
      await resolveAlert(id);
      await load();
      onAlertsChanged?.();
    } catch (err) {
      setError(err.message || "Failed to resolve alert.");
    } finally {
      setResolvingId(null);
    }
  };

  const handleChannelUpdate = async (id, channel, status) => {
    try {
      await updateAlertChannel(id, {
        channel,
        status,
        error: status === "failed" ? "Marked failed manually" : null,
      });
      await load();
    } catch (err) {
      setError(err.message || "Failed to update notification channel.");
    }
  };

  const handleSendSummaryPush = async () => {
    setPushBusy(true);
    setPushNotice(null);
    try {
      const res = await sendStockSummaryPush();
      const data = res.data || {};
      setPushNotice({
        variant: data.sent > 0 ? "success" : "info",
        message: `Stock summary broadcasted (${data.outCount ?? 0} Out of Stock, ${data.lowCount ?? 0} Low Stock) · Delivered to ${data.sent ?? 0} device(s).`,
      });
    } catch (err) {
      setPushNotice({
        variant: "destructive",
        message: err.message || "Failed to send stock summary push.",
      });
    } finally {
      setPushBusy(false);
    }
  };

  const outOfStockCount = lowItems.filter((i) => i.stockQuantity <= 0).length;
  const lowStockCount = lowItems.filter(
    (i) => i.stockQuantity > 0 && i.stockQuantity <= (i.reorderThreshold ?? 10),
  ).length;

  const summaryItems = [
    {
      key: "total",
      label: t("alerts.stats.title"),
      value: stats.total,
      tone: stats.total > 0 ? "warning" : "success",
      icon: BellRing,
    },
    {
      key: "critical",
      label: "Out of Stock",
      value: outOfStockCount || stats.critical,
      tone: outOfStockCount > 0 || stats.critical > 0 ? "destructive" : "success",
      icon: ShieldAlert,
    },
    {
      key: "warning",
      label: "Low Stock",
      value: lowStockCount || stats.warning,
      tone: lowStockCount > 0 || stats.warning > 0 ? "warning" : "neutral",
      icon: AlertTriangle,
    },
    {
      key: "active_low",
      label: t("alerts.inventory_panel.title"),
      value: activeAlerts.length,
      tone: activeAlerts.length > 0 ? "info" : "success",
      icon: PackagePlus,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("app.tabs.alerts")}
        subtitle={t("alerts.inventory_panel.subtitle")}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="auto-refresh-toggle"
              className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer"
            >
              <Switch
                id="auto-refresh-toggle"
                checked={autoRefresh}
                onCheckedChange={setAutoRefresh}
              />
              {t("alerts.auto_refresh")}
            </label>
            <Button
              variant="outline"
              size="sm"
              onClick={load}
              disabled={loading}
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              {t("common.refresh")}
            </Button>
          </div>
        }
      />

      {error && (
        <Alert variant="destructive" title={t("common.error")} message={error} />
      )}

      <MetricStrip items={summaryItems} loading={loading && stats.total === 0} />

      <PushNotificationCard
        title="Mobile Web-Push Stock & Clinic Alerts"
        description="Subscribe this device to receive instant Web Push alerts whenever a medicine drops to Low Stock or Out of Stock."
        extraAction={
          <Button
            size="sm"
            variant="secondary"
            onClick={handleSendSummaryPush}
            disabled={pushBusy}
          >
            <Send className="h-3.5 w-3.5" />
            {pushBusy ? "Sending..." : "Push Stock Summary"}
          </Button>
        }
      />

      {pushNotice && (
        <Alert
          variant={pushNotice.variant}
          title="Web Push Dispatch"
          message={pushNotice.message}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabsList>
          <TabsTrigger
            id="tab-active-alerts"
            active={subTab === "active"}
            onClick={() => setSubTab("active")}
          >
            {t("alerts.active_tab", { count: activeAlerts.length })}
          </TabsTrigger>
          <TabsTrigger
            id="tab-alert-history"
            active={subTab === "history"}
            onClick={() => setSubTab("history")}
          >
            {t("alerts.history_tab")}
          </TabsTrigger>
          <TabsTrigger
            id="tab-low-stock-inventory"
            active={subTab === "inventory"}
            onClick={() => setSubTab("inventory")}
          >
            {t("alerts.inventory_panel.title")}
          </TabsTrigger>
        </TabsList>

        {subTab === "history" && (
          <TabsList>
            <TabsTrigger
              active={logResolvedFilter === "false"}
              onClick={() => setLogResolvedFilter("false")}
            >
              Open
            </TabsTrigger>
            <TabsTrigger
              active={logResolvedFilter === "true"}
              onClick={() => setLogResolvedFilter("true")}
            >
              {t("common.resolved")}
            </TabsTrigger>
            <TabsTrigger
              active={logResolvedFilter === "all"}
              onClick={() => setLogResolvedFilter("all")}
            >
              All
            </TabsTrigger>
          </TabsList>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : subTab === "active" ? (
        activeAlerts.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title={t("alerts.healthy_inventory_title")}
            description={t("alerts.healthy_inventory_desc")}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {activeAlerts.map((al) => (
              <Card key={al._id}>
                <CardContent className="pt-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-foreground">
                        {al.medicineName}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {al.genericName}
                        {al.dosage ? ` · ${al.dosage}` : ""}
                        {al.shelfLocation ? ` · ${al.shelfLocation}` : ""}
                      </p>
                    </div>
                    <StatusBadge status={al.severity} />
                  </div>

                  <p className="text-sm text-foreground">{al.message}</p>

                  <StockLevelBar
                    current={al.currentStock}
                    reorder={al.reorderLevel}
                  />

                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    <span className="font-mono tabular-nums text-muted-foreground">
                      {t("alerts.current_stock")}:{" "}
                      <strong className="text-foreground">
                        {al.currentStock}
                      </strong>{" "}
                      / {t("alerts.reorder_level")}: {al.reorderLevel}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setRestockTarget({
                          _id: al._id,
                          name: al.medicineName,
                          stockQuantity: al.currentStock,
                          shelfLocation: al.shelfLocation,
                          unit: al.unit,
                        })
                      }
                    >
                      <PackagePlus className="h-3.5 w-3.5" />
                      {t("inventory.restock_btn")}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : subTab === "history" ? (
        alertLogs.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title={t("alerts.empty_history_title")}
            description={t("alerts.empty_history_desc")}
          />
        ) : (
          <div className="space-y-3">
            {alertLogs.map((log) => (
              <Card key={log._id}>
                <CardContent className="pt-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-foreground">
                          {log.medicineName}
                        </h3>
                        <StatusBadge
                          status={log.resolved ? "resolved" : log.severity}
                        />
                      </div>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {log.message}
                      </p>
                    </div>
                    {!log.resolved && (
                      <Button
                        id={`resolve-btn-${log._id}`}
                        size="sm"
                        variant="outline"
                        disabled={resolvingId === log._id}
                        onClick={() => handleResolve(log._id)}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {resolvingId === log._id
                          ? t("common.resolving")
                          : t("common.resolve")}
                      </Button>
                    )}
                  </div>

                  {(log.notifications || []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs">
                      <span className="font-medium text-muted-foreground">
                        {t("alerts.notification_status")}:
                      </span>
                      {log.notifications.map((n) => (
                        <div
                          key={n.channel}
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-1"
                        >
                          <span className="font-mono font-medium">
                            {n.channel.toUpperCase()}
                          </span>
                          <Badge
                            variant={
                              n.status === "success"
                                ? "success"
                                : n.status === "failed"
                                  ? "destructive"
                                  : "secondary"
                            }
                          >
                            {t(
                              n.status === "success"
                                ? "alerts.delivery.sent"
                                : n.status === "failed"
                                  ? "alerts.delivery.failed"
                                  : "alerts.delivery.queue",
                            )}
                          </Badge>
                          {!log.resolved && n.status !== "success" && (
                            <button
                              type="button"
                              title={t("alerts.notif_mark_sent")}
                              onClick={() =>
                                handleChannelUpdate(
                                  log._id,
                                  n.channel,
                                  "success",
                                )
                              }
                              className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                          )}
                          {!log.resolved && n.status !== "failed" && (
                            <button
                              type="button"
                              title={t("alerts.notif_mark_failed")}
                              onClick={() =>
                                handleChannelUpdate(
                                  log._id,
                                  n.channel,
                                  "failed",
                                )
                              }
                              className="rounded p-0.5 text-destructive hover:bg-red-100 cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="font-mono text-[11px] text-muted-foreground">
                    {t("alerts.logged_time", {
                      time: formatDateTime(log.createdAt),
                    })}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : lowItems.length === 0 ? (
        <EmptyState title={t("alerts.inventory_panel.empty")} />
      ) : (
        <Card>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("alerts.inventory_panel.col_medicine")}</TableHead>
                  <TableHead>{t("alerts.inventory_panel.col_stock")}</TableHead>
                  <TableHead>{t("alerts.inventory_panel.col_reorder")}</TableHead>
                  <TableHead>{t("alerts.inventory_panel.col_form")}</TableHead>
                  <TableHead>{t("alerts.inventory_panel.col_expiry")}</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lowItems.map((item) => (
                  <TableRow key={item._id}>
                    <TableCell>
                      <p className="font-semibold">{item.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.genericName}
                        {item.strength ? ` · ${item.strength}` : ""}
                      </p>
                    </TableCell>
                    <TableCell className="font-mono font-medium tabular-nums">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>
                          {item.stockQuantity} {item.unit || "units"}
                        </span>
                        <Badge
                          variant={
                            item.stockQuantity <= 0 ? "destructive" : "warning"
                          }
                        >
                          {item.stockQuantity <= 0 ? "Out of Stock" : "Low Stock"}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {item.reorderThreshold ?? 10}
                    </TableCell>
                    <TableCell className="capitalize">{item.dosageForm}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {formatMonthYear(item.expiryDate)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRestockTarget(item)}
                      >
                        <PackagePlus className="h-3.5 w-3.5" />
                        {t("inventory.restock_btn")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <RestockDialog
        item={restockTarget}
        onClose={() => setRestockTarget(null)}
        onSuccess={async () => {
          await load();
          onAlertsChanged?.();
        }}
      />
    </div>
  );
}
