import { Fragment, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronDown,
  ChevronUp,
  History,
  RefreshCw,
  Search,
} from "lucide-react";
import { listDispensingLogs } from "../lib/api.js";
import { formatDateTime } from "../lib/utils.js";
import { EmptyState } from "../components/shared/EmptyState.jsx";
import { LoadingSkeleton } from "../components/shared/LoadingSkeleton.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import { Card, CardContent } from "../components/ui/card.jsx";
import { Input } from "../components/ui/input.jsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table.jsx";
import { TabsList, TabsTrigger } from "../components/ui/tabs.jsx";

export function HistoryPage() {
  const { t } = useTranslation();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listDispensingLogs({
        status: statusFilter,
        search: search.trim() || undefined,
        date: dateFilter || undefined,
        limit: 100,
      });
      setLogs(res.data || []);
    } catch (err) {
      setError(err.message || "Failed to load dispensing logs.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, dateFilter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("history.title")}
        subtitle={t("history.subtitle")}
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            {t("common.refresh")}
          </Button>
        }
      />

      {error && (
        <Alert variant="destructive" title={t("common.error")} message={error} />
      )}

      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <TabsList>
              <TabsTrigger
                active={statusFilter === "all"}
                onClick={() => setStatusFilter("all")}
              >
                {t("history.filter_all")}
              </TabsTrigger>
              <TabsTrigger
                active={statusFilter === "completed"}
                onClick={() => setStatusFilter("completed")}
              >
                {t("history.filter_completed")}
              </TabsTrigger>
              <TabsTrigger
                active={statusFilter === "flagged"}
                onClick={() => setStatusFilter("flagged")}
              >
                {t("history.filter_flagged")}
              </TabsTrigger>
            </TabsList>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1 sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("history.search_placeholder")}
                  className="pl-9"
                />
              </div>
              <Input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full sm:w-40"
              />
              {(search || dateFilter) && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSearch("");
                    setDateFilter("");
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : logs.length === 0 ? (
            <EmptyState icon={History} title={t("history.empty")} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Prescription</TableHead>
                  <TableHead>Patient</TableHead>
                  <TableHead>Doctor</TableHead>
                  <TableHead>Medicines</TableHead>
                  <TableHead>Pharmacist</TableHead>
                  <TableHead>Dispensed At</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => {
                  const expanded = expandedId === log.prescriptionId;
                  return (
                    <Fragment key={log.prescriptionId}>
                      <TableRow
                        className="cursor-pointer"
                        onClick={() =>
                          setExpandedId(expanded ? null : log.prescriptionId)
                        }
                      >
                        <TableCell>
                          <p className="font-mono text-xs font-semibold text-primary">
                            {log.prescriptionId}
                          </p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {log.logId}
                          </p>
                        </TableCell>
                        <TableCell className="font-medium">
                          {log.patientName}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {log.doctorName}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {log.confirmedCount}/{log.itemsCount} confirmed
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-mono">
                            {log.dispensedBy}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(log.dispensedAt)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            status={log.status}
                            label={log.fulfilmentLabel}
                          />
                        </TableCell>
                        <TableCell>
                          {expanded ? (
                            <ChevronUp className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-muted-foreground" />
                          )}
                        </TableCell>
                      </TableRow>

                      {expanded && (
                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                          <TableCell colSpan={8} className="p-4">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                              <div className="space-y-2">
                                <p className="text-xs font-semibold text-foreground">
                                  Item Decisions
                                </p>
                                <ul className="space-y-1.5 text-xs">
                                  {(log.itemDecisions || []).map((d, i) => (
                                    <li
                                      key={i}
                                      className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2"
                                    >
                                      <div>
                                        <span className="font-medium">
                                          {d.prescriptionItemName}
                                        </span>
                                        {d.matchedMedicineName &&
                                          d.matchedMedicineName !==
                                            d.prescriptionItemName && (
                                            <span className="text-muted-foreground">
                                              {" "}
                                              → {d.matchedMedicineName}
                                            </span>
                                          )}
                                        {d.flagReason && (
                                          <p className="text-destructive">
                                            Reason: {d.flagReason}
                                          </p>
                                        )}
                                      </div>
                                      <StatusBadge status={d.decision} />
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              <div className="space-y-2">
                                <p className="text-xs font-semibold text-foreground">
                                  Stock Deductions
                                </p>
                                {log.deductions?.length > 0 ? (
                                  <ul className="space-y-1.5 text-xs">
                                    {log.deductions.map((ded, i) => (
                                      <li
                                        key={i}
                                        className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2"
                                      >
                                        <span className="font-medium">
                                          {ded.medicineName}
                                        </span>
                                        <span className="font-mono tabular-nums text-muted-foreground">
                                          -{ded.quantityDispensed} (left:{" "}
                                          {ded.remainingStock})
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-xs text-muted-foreground">
                                    No inventory deducted.
                                  </p>
                                )}
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
