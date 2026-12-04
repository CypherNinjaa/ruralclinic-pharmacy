import { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Pill,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { listDispensedPatients } from "../lib/api.js";
import { formatDateTime } from "../lib/utils.js";
import { EmptyState } from "../components/shared/EmptyState.jsx";
import { LoadingSkeleton } from "../components/shared/LoadingSkeleton.jsx";
import { MetricStrip } from "../components/shared/MetricStrip.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Button } from "../components/ui/button.jsx";
import { Card, CardContent } from "../components/ui/card.jsx";
import { Input } from "../components/ui/input.jsx";

export function PatientListPage() {
  const [patients, setPatients] = useState([]);
  const [summary, setSummary] = useState({
    totalPatientsServed: 0,
    totalDispenses: 0,
    totalUnitsDispensed: 0,
  });
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedKey, setExpandedKey] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listDispensedPatients({
        search: search.trim() || undefined,
      });
      setPatients(res.data || []);
      if (res.summary) setSummary(res.summary);
    } catch (err) {
      setError(err.message || "Failed to load patient list");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    load();
  }, [load]);

  const metrics = [
    {
      key: "served",
      label: "Patients Served",
      value: summary.totalPatientsServed ?? 0,
      tone: "info",
    },
    {
      key: "dispenses",
      label: "Completed Dispenses",
      value: summary.totalDispenses ?? 0,
      tone: "success",
    },
    {
      key: "units",
      label: "Medicine Units Given",
      value: summary.totalUnitsDispensed ?? 0,
      tone: "neutral",
    },
    {
      key: "shown",
      label: "Matching Records",
      value: patients.length,
      tone: "neutral",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Patient List"
        subtitle="Patients who have received dispensed medicines from the pharmacy"
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        }
      />

      {error && <Alert variant="destructive" message={error} />}

      <MetricStrip items={metrics} loading={loading && patients.length === 0} />

      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Click any patient row to view dispensed prescriptions, medicines, and pharmacist Staff ID
            </p>
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="patient-list-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, ID, RX, or medicine"
                className="pl-9"
              />
            </div>
          </div>

          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : patients.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No dispensed patients found"
              description="Patients appear here automatically once at least one prescription is dispensed"
            />
          ) : (
            <div className="space-y-3">
              {patients.map((pt) => {
                const rowKey = pt.patientId !== "—" ? pt.patientId : pt.patientName;
                const expanded = expandedKey === rowKey;
                const medicineSummary = pt.dispenses
                  .flatMap((d) => d.medicines)
                  .slice(0, 4);

                return (
                  <div
                    key={rowKey}
                    className="rounded-xl border border-border bg-card overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedKey(expanded ? null : rowKey)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/35 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-medium text-sm text-foreground">
                            {pt.patientName}
                          </span>
                          <span className="font-mono text-xs text-primary">
                            {pt.patientId}
                          </span>
                          {pt.phone && (
                            <span className="font-mono text-xs text-muted-foreground">
                              {pt.phone}
                            </span>
                          )}
                          {pt.age != null && (
                            <span className="text-xs text-muted-foreground">
                              · {pt.age} yrs
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="font-mono tabular-nums text-foreground">
                            {pt.dispenseCount} dispense(s) · {pt.totalUnitsGiven} units
                          </span>
                          <span>· Last: {formatDateTime(pt.latestDispensedAt)}</span>
                          {medicineSummary.length > 0 && (
                            <span>
                              · Given:{" "}
                              {medicineSummary
                                .map((m) => `${m.medicineName} (${m.quantity})`)
                                .join(", ")}
                            </span>
                          )}
                        </div>
                      </div>
                      {expanded ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                    </button>

                    {expanded && (
                      <div className="border-t border-border bg-muted/20 p-4 space-y-3 text-xs">
                        {pt.dispenses.map((d) => (
                          <div
                            key={d.prescriptionId}
                            className="rounded-lg border border-border bg-card p-3 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-medium text-primary">
                                  {d.prescriptionId}
                                </span>
                                <StatusBadge status="dispensed" label={d.fulfilmentLabel} />
                                <span className="text-muted-foreground">
                                  {d.diagnosis ? `${d.diagnosis} · ` : ""}
                                  {d.doctorName}
                                </span>
                              </div>
                              <span className="font-mono text-muted-foreground">
                                {formatDateTime(d.dispensedAt)} · Staff{" "}
                                <span className="text-foreground">{d.dispensedBy}</span>
                              </span>
                            </div>

                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                              {d.medicines.map((m, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center justify-between rounded border border-border bg-muted/25 px-2.5 py-1.5"
                                >
                                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                                    <Pill className="h-3.5 w-3.5 text-muted-foreground" />
                                    {m.medicineName} {m.dosage}
                                    {m.dosageUnit}
                                  </span>
                                  <span className="font-mono text-muted-foreground tabular-nums">
                                    Qty {m.quantity}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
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
