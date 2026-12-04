import { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  History,
  RefreshCw,
  Search,
} from "lucide-react";
import { getPatientHistory } from "../lib/api.js";
import { formatDateTime, formatShortDate } from "../lib/utils.js";
import { EmptyState } from "../components/shared/EmptyState.jsx";
import { LoadingSkeleton } from "../components/shared/LoadingSkeleton.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { WindowStatusBadge } from "../components/shared/WindowStatusBadge.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import { Card, CardContent } from "../components/ui/card.jsx";
import { Input } from "../components/ui/input.jsx";
import { TabsList, TabsTrigger } from "../components/ui/tabs.jsx";

export function PatientHistoryPage({ user }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getPatientHistory({
        status: statusFilter,
        search: search.trim() || undefined,
      });
      setItems(res.data || []);
    } catch (err) {
      setError(err.message || "Failed to load patient history.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Patient Prescription History"
        subtitle={`Complete medical & dispensing record for ${user?.name || "Patient"} (${user?.patientId || "—"}).`}
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        }
      />

      {error && <Alert variant="destructive" title="Error" message={error} />}

      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <TabsList>
              <TabsTrigger
                active={statusFilter === "all"}
                onClick={() => setStatusFilter("all")}
              >
                All History
              </TabsTrigger>
              <TabsTrigger
                active={statusFilter === "open"}
                onClick={() => setStatusFilter("open")}
              >
                3-Day Window Open
              </TabsTrigger>
              <TabsTrigger
                active={statusFilter === "dispensed"}
                onClick={() => setStatusFilter("dispensed")}
              >
                Dispensed
              </TabsTrigger>
              <TabsTrigger
                active={statusFilter === "expired"}
                onClick={() => setStatusFilter("expired")}
              >
                Expired
              </TabsTrigger>
            </TabsList>

            <div className="relative flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search RX ID, doctor, diagnosis, medicine…"
                className="pl-9"
              />
            </div>
          </div>

          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={History}
              title="No prescription history found"
              description="No prescriptions matched your current filter."
            />
          ) : (
            <div className="space-y-3">
              {items.map((rx) => {
                const expanded = expandedId === rx.prescriptionId;
                return (
                  <div
                    key={rx.prescriptionId}
                    className="rounded-xl border border-border bg-card overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(expanded ? null : rx.prescriptionId)
                      }
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-muted/30 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-primary">
                            {rx.prescriptionId}
                          </span>
                          <StatusBadge status={rx.status} />
                          <WindowStatusBadge
                            windowStatus={rx.windowStatus}
                            windowRemainingMs={rx.windowRemainingMs}
                            windowExpiresAt={rx.windowExpiresAt}
                          />
                          <Badge variant="outline" className="font-mono">
                            {rx.items?.length || 0} medicine(s)
                          </Badge>
                        </div>
                        <p className="text-sm font-medium text-foreground">
                          {rx.diagnosis || "Consultation"} — {rx.doctorName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Prescribed {formatShortDate(rx.prescribedAt)}
                          {rx.dispensingRecord?.dispensedAt
                            ? ` · Dispensed ${formatDateTime(rx.dispensingRecord.dispensedAt)}`
                            : ""}
                        </p>
                      </div>
                      {expanded ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                    </button>

                    {expanded && (
                      <div className="border-t border-border bg-muted/20 px-4 py-4 space-y-3 text-sm">
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-foreground">
                              Prescribed Medicines & Stock
                            </p>
                            <ul className="space-y-1.5 text-xs">
                              {(rx.items || []).map((it, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                                >
                                  <div>
                                    <p className="font-semibold">
                                      {it.medicineName} ({it.dosage}{" "}
                                      {it.dosageUnit})
                                    </p>
                                    <p className="text-muted-foreground">
                                      Qty {it.quantity}
                                      {it.frequency ? ` · ${it.frequency}` : ""}
                                      {it.duration ? ` · ${it.duration}` : ""}
                                    </p>
                                  </div>
                                  <StatusBadge
                                    status={
                                      it.stockState === "in_stock"
                                        ? "healthy"
                                        : it.stockState
                                    }
                                  />
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-foreground">
                              Dispensing Summary
                            </p>
                            {rx.dispensingRecord ? (
                              <div className="rounded-lg border border-border bg-card p-3 text-xs space-y-2">
                                <p>
                                  <strong>Status:</strong>{" "}
                                  {rx.dispensingRecord.fulfilmentLabel}
                                </p>
                                <p>
                                  <strong>Pharmacist:</strong>{" "}
                                  <span className="font-mono">
                                    {rx.dispensingRecord.dispensedBy}
                                  </span>
                                </p>
                                {(rx.dispensingRecord.itemDecisions || []).map(
                                  (d, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center justify-between border-t border-border pt-1.5"
                                    >
                                      <span>{d.prescriptionItemName}</span>
                                      <StatusBadge status={d.decision} />
                                    </div>
                                  ),
                                )}
                              </div>
                            ) : (
                              <p className="rounded-lg border border-border bg-card p-3 text-xs text-muted-foreground">
                                Not dispensed yet. Valid until{" "}
                                {formatDateTime(rx.windowExpiresAt)}.
                              </p>
                            )}
                            {rx.notes && (
                              <p className="text-xs whitespace-pre-line text-muted-foreground">
                                <strong>Notes:</strong> {rx.notes}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
