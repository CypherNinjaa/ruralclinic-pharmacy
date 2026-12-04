import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Flag,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  SearchCheck,
  ShieldCheck,
} from "lucide-react";
import {
  dispensePrescription,
  getDispensingRecord,
  getPrescription,
  listPrescriptions,
  matchPrescription,
  reopenPrescriptionWindow,
} from "../lib/api.js";
import { AppendPrescriptionDialog } from "../components/shared/AppendPrescriptionDialog.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { PrescriptionQueueCard } from "../components/shared/PrescriptionQueueCard.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { StepProgress } from "../components/shared/StepProgress.jsx";
import { WindowStatusBadge } from "../components/shared/WindowStatusBadge.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card.jsx";
import { Dialog } from "../components/ui/dialog.jsx";
import { Input } from "../components/ui/input.jsx";
import { Label } from "../components/ui/label.jsx";
import { Textarea } from "../components/ui/textarea.jsx";

export function DispensePage({ initialPrescriptionId }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(1);
  const [rxId, setRxId] = useState(initialPrescriptionId || "");
  const [queue, setQueue] = useState([]);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState("idle");
  const [error, setError] = useState(null);

  const [record, setRecord] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [decisions, setDecisions] = useState({});
  const [flagReasons, setFlagReasons] = useState({});
  const [flaggingOpen, setFlaggingOpen] = useState({});
  const [staffId, setStaffId] = useState("");
  const [resultRecord, setResultRecord] = useState(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [loadedRx, setLoadedRx] = useState(null);
  const [expiredErrorId, setExpiredErrorId] = useState(null);
  const [reopening, setReopening] = useState(false);
  const [appendTarget, setAppendTarget] = useState(null);

  const fetchQueue = useCallback(async () => {
    try {
      const res = await listPrescriptions({ limit: 30 });
      setQueue(
        (res.data || []).filter(
          (p) => p.status === "pending" || p.status === "matched",
        ),
      );
    } catch {
      // ignore queue errors
    }
  }, []);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const loadAndMatch = useCallback(async (targetId) => {
    const cleanId = String(targetId || "").trim();
    if (!cleanId) return;
    setRxId(cleanId);
    setBusy(true);
    setError(null);
    setExpiredErrorId(null);
    setPhase("idle");

    try {
      const rx = (await getPrescription(cleanId)).data;
      setLoadedRx(rx);
      let rec = null;

      if (rx?.status === "pending") {
        setPhase("matching");
        await matchPrescription(cleanId);
        setPhase("matched");
        rec = (await getDispensingRecord(cleanId)).data || null;
      } else {
        try {
          rec = (await getDispensingRecord(cleanId)).data || null;
        } catch (err) {
          if (err.status !== 404) throw err;
        }
        if (!rec) {
          setPhase("matching");
          await matchPrescription(cleanId);
          setPhase("matched");
          rec = (await getDispensingRecord(cleanId)).data || null;
        }
      }

      if (!rec) {
        throw new Error("Matching succeeded, but no dispensing record was found.");
      }
      if (rec.dispensedAt) {
        throw new Error(
          `This prescription was already dispensed on ${new Date(rec.dispensedAt).toLocaleString()}.`,
        );
      }

      setRecord(rec);
      setDecisions({});
      setFlagReasons({});
      setFlaggingOpen({});
      setCurrentIdx(0);
      setStep(2);
    } catch (err) {
      setError(err.message || "Failed to load dispensing record.");
      if (err?.status === 422 || /3-day window|expired/i.test(err?.message || "")) {
        setExpiredErrorId(cleanId);
      }
      setPhase("idle");
    } finally {
      setBusy(false);
    }
  }, []);

  const handleReopenAndRetry = async () => {
    if (!expiredErrorId) return;
    setReopening(true);
    setError(null);
    try {
      await reopenPrescriptionWindow(expiredErrorId);
      await fetchQueue();
      await loadAndMatch(expiredErrorId);
    } catch (err) {
      setError(err.message || "Failed to reopen 3-day window.");
    } finally {
      setReopening(false);
    }
  };

  useEffect(() => {
    if (initialPrescriptionId) {
      loadAndMatch(initialPrescriptionId);
    }
  }, [initialPrescriptionId, loadAndMatch]);

  const matchedItems = record?.matchedItems || [];
  const activeItem = matchedItems[currentIdx] || null;
  const activeOutOfStock =
    activeItem &&
    (activeItem.matchType === "unmatched" || activeItem.availableQuantity <= 0);

  const canAdvanceCurrent = activeItem
    ? activeItem.matchType === "unmatched" || Boolean(decisions[currentIdx])
    : false;

  const finalizeDispense = async () => {
    if (!staffId.trim()) {
      setError("Staff ID is required to finalize dispensing.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload = {
        staffId: staffId.trim(),
        itemDecisions: matchedItems.map((m, idx) => ({
          index: idx,
          prescriptionItemName: m.prescriptionItem?.medicineName,
          matchedMedicineName: m.matchedMedicineName || null,
          matchType: m.matchType,
          decision: decisions[idx] || "skipped",
          flagReason: flagReasons[idx] || null,
        })),
      };
      const res = await dispensePrescription(record.prescriptionId, payload);
      setResultRecord(res.data);
      setStep(4);
      setReceiptOpen(true);
      fetchQueue();
    } catch (err) {
      setError(err.message || "Failed to complete dispensing.");
    } finally {
      setBusy(false);
    }
  };

  const resetWorkflow = () => {
    setRxId("");
    setRecord(null);
    setDecisions({});
    setFlagReasons({});
    setFlaggingOpen({});
    setCurrentIdx(0);
    setStaffId("");
    setResultRecord(null);
    setError(null);
    setPhase("idle");
    setStep(1);
    fetchQueue();
  };

  const stepperLabels = [
    t("dispense.stepper.search"),
    t("dispense.stepper.verification"),
    t("dispense.stepper.summary"),
    t("dispense.stepper.done"),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("app.tabs.dispense")}
        subtitle={t("dispense.step1.desc")}
      />

      <StepProgress steps={stepperLabels} currentStep={step} />

      {error && (
        <Alert variant="destructive" title={t("common.error")} message={error} />
      )}

      {expiredErrorId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span>
            The 3-day dispensing window for{" "}
            <strong className="font-mono">{expiredErrorId}</strong> has expired.
            Admin can reopen it for another 72 hours.
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={handleReopenAndRetry}
            disabled={reopening}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {reopening ? "Reopening..." : "Reopen 3-Day Window & Retry"}
          </Button>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle>{t("dispense.step1.title")}</CardTitle>
            </CardHeader>
            <CardContent className="pt-5 space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadAndMatch(rxId);
                }}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <Input
                  id="dispense-rx-search-input"
                  value={rxId}
                  onChange={(e) => setRxId(e.target.value)}
                  placeholder={t("dispense.step1.placeholder")}
                  className="flex-1 font-mono"
                  disabled={busy}
                />
                <Button
                  type="submit"
                  id="dispense-rx-search-btn"
                  disabled={busy || !rxId.trim()}
                >
                  <Search className="h-4 w-4" />
                  {busy
                    ? t(
                        phase === "matching"
                          ? "dispense.step1.matching_banner"
                          : "common.loading",
                      )
                    : t("dispense.step1.btn_load")}
                </Button>
              </form>

              {busy && phase === "matching" && (
                <Alert
                  variant="info"
                  title={t("dispense.step1.matching_banner")}
                  message={t("dispense.step1.matching_desc")}
                />
              )}
            </CardContent>
          </Card>

          {queue.length > 0 && (
            <Card>
              <CardHeader className="border-b border-border">
                <CardTitle>{t("overview.queue_title")}</CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-2.5">
                {queue.map((rx) => (
                  <PrescriptionQueueCard
                    key={rx.prescriptionId}
                    prescription={rx}
                    actionLabel={t("dispense.step1.btn_load")}
                    onAction={loadAndMatch}
                    secondaryAction={
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setAppendTarget(rx)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Append
                      </Button>
                    }
                  />
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {step === 2 && activeItem && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-primary">
                {record.prescriptionId}
              </span>
              {loadedRx?.windowStatus && (
                <WindowStatusBadge
                  windowStatus={loadedRx.windowStatus}
                  windowRemainingMs={loadedRx.windowRemainingMs}
                  windowExpiresAt={loadedRx.windowExpiresAt}
                />
              )}
              <span className="text-sm font-medium text-foreground">
                {t("dispense.step2.medicine_progress", {
                  current: currentIdx + 1,
                  total: matchedItems.length,
                })}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setAppendTarget(
                    loadedRx || {
                      prescriptionId: record.prescriptionId,
                      patientName: record.patientName || "",
                      itemsCount: matchedItems.length,
                    },
                  )
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Append Medicine
              </Button>
            </div>
            <div className="h-1.5 w-48 overflow-hidden rounded bg-muted">
              <div
                className="h-full rounded bg-primary transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  width: `${((currentIdx + 1) / matchedItems.length) * 100}%`,
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Prescribed card */}
            <Card>
              <CardHeader className="border-b border-border">
                <CardTitle>{t("dispense.step2.prescribed_card")}</CardTitle>
              </CardHeader>
              <CardContent className="pt-5 space-y-3">
                <h3 className="text-xl font-medium text-foreground">
                  {activeItem.prescriptionItem?.medicineName}
                </h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  {activeItem.prescriptionItem?.genericName && (
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {t("dispense.step2.generic_label")}
                      </p>
                      <p className="font-medium">
                        {activeItem.prescriptionItem.genericName}
                      </p>
                    </div>
                  )}
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {t("dispense.step2.dosage_label")}
                    </p>
                    <p className="font-mono font-medium">
                      {activeItem.prescriptionItem?.dosage}{" "}
                      {activeItem.prescriptionItem?.dosageUnit || ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {t("dispense.step2.qty_label")}
                    </p>
                    <p className="font-mono font-semibold tabular-nums">
                      {activeItem.prescriptionItem?.quantity}
                    </p>
                  </div>
                  {activeItem.prescriptionItem?.frequency && (
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {t("prescription.items.frequency")}
                      </p>
                      <p>{activeItem.prescriptionItem.frequency}</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Matched stock card */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between border-b border-border">
                <CardTitle>{t("dispense.step2.matched_card")}</CardTitle>
                <StatusBadge status={activeItem.matchType} />
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                {activeItem.matchType === "unmatched" ? (
                  <Alert
                    variant="destructive"
                    title={t("dispense.step2.no_match_title")}
                    message={activeItem.reviewReason}
                  />
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-medium text-primary">
                        {activeItem.matchedMedicineName}
                      </h3>
                      <Badge variant="outline" className="font-mono">
                        {activeItem.confidence}% match
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/35 p-3 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t("dispense.step2.shelf_location")}
                        </p>
                        <p className="font-mono font-semibold text-foreground">
                          {activeItem.matchedInventory?.location || "General"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t("dispense.step2.batch_number")}
                        </p>
                        <p className="font-mono font-medium">
                          {activeItem.matchedInventory?.batchNumber || "N/A"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t("dispense.step2.available_stock")}
                        </p>
                        <p
                          className={`font-mono font-medium tabular-nums ${
                            activeItem.availableQuantity <= 0
                              ? "text-destructive"
                              : activeItem.sufficientStock
                                ? "text-emerald-700"
                                : "text-amber-700"
                          }`}
                        >
                          {activeItem.availableQuantity}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t("dispense.step2.match_type")}
                        </p>
                        <p className="capitalize font-medium">
                          {activeItem.matchType}
                        </p>
                      </div>
                    </div>

                    {activeItem.requiresStaffReview && (
                      <Alert
                        variant={activeOutOfStock ? "destructive" : "warning"}
                        message={activeItem.reviewReason}
                      />
                    )}

                    {/* Action buttons */}
                    {!decisions[currentIdx] && !flaggingOpen[currentIdx] && (
                      <div className="space-y-2 pt-1">
                        <p className="text-xs font-medium text-muted-foreground">
                          {t("dispense.step2.verify_prompt")}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            id={`confirm-item-btn-${currentIdx}`}
                            disabled={activeOutOfStock}
                            onClick={() =>
                              setDecisions((prev) => ({
                                ...prev,
                                [currentIdx]: "confirmed",
                              }))
                            }
                          >
                            <Check className="h-4 w-4" />
                            {t("dispense.step2.btn_confirm")}
                          </Button>
                          <Button
                            id={`flag-item-btn-${currentIdx}`}
                            variant="outline"
                            onClick={() =>
                              setFlaggingOpen((prev) => ({
                                ...prev,
                                [currentIdx]: true,
                              }))
                            }
                          >
                            <Flag className="h-4 w-4" />
                            {t("dispense.step2.btn_flag")}
                          </Button>
                        </div>
                      </div>
                    )}

                    {flaggingOpen[currentIdx] && (
                      <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50/40 p-3">
                        <Label htmlFor={`flag-reason-${currentIdx}`}>
                          {t("dispense.step2.flag_reason_prompt")}
                        </Label>
                        <Textarea
                          id={`flag-reason-${currentIdx}`}
                          rows={2}
                          value={flagReasons[currentIdx] || ""}
                          onChange={(e) =>
                            setFlagReasons((prev) => ({
                              ...prev,
                              [currentIdx]: e.target.value,
                            }))
                          }
                          placeholder={t("dispense.step2.flag_reason_placeholder")}
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setFlaggingOpen((prev) => ({
                                ...prev,
                                [currentIdx]: false,
                              }))
                            }
                          >
                            {t("dispense.step2.btn_cancel_flag")}
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                              setDecisions((prev) => ({
                                ...prev,
                                [currentIdx]: "flagged",
                              }));
                              setFlaggingOpen((prev) => ({
                                ...prev,
                                [currentIdx]: false,
                              }));
                            }}
                          >
                            {t("dispense.step2.btn_confirm_flag")}
                          </Button>
                        </div>
                      </div>
                    )}

                    {decisions[currentIdx] && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <StatusBadge status={decisions[currentIdx]} />
                          {decisions[currentIdx] === "flagged" &&
                            flagReasons[currentIdx] && (
                              <span className="text-xs text-muted-foreground">
                                {t("dispense.step2.reason_display", {
                                  reason: flagReasons[currentIdx],
                                })}
                              </span>
                            )}
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setDecisions((prev) => {
                              const next = { ...prev };
                              delete next[currentIdx];
                              return next;
                            })
                          }
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {t("common.undo")}
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="flex items-center justify-between gap-3">
            <Button
              variant="outline"
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              disabled={currentIdx === 0}
            >
              <ArrowLeft className="h-4 w-4" />
              {t("dispense.step2.prev_btn")}
            </Button>

            <Button
              onClick={() =>
                currentIdx < matchedItems.length - 1
                  ? setCurrentIdx((i) => i + 1)
                  : setStep(3)
              }
              disabled={!canAdvanceCurrent}
            >
              {currentIdx === matchedItems.length - 1
                ? t("dispense.step2.go_summary_btn")
                : t("dispense.step2.next_btn")}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle>{t("dispense.step3.title")}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border pt-2">
              {matchedItems.map((m, i) => {
                const dec =
                  m.matchType === "unmatched"
                    ? "skipped"
                    : decisions[i] || "pending";
                return (
                  <div
                    key={i}
                    className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {i + 1}. {m.prescriptionItem?.medicineName}
                        <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">
                          ({m.prescriptionItem?.dosage}{" "}
                          {m.prescriptionItem?.dosageUnit || ""} ·{" "}
                          {t("common.qty_label")}: {m.prescriptionItem?.quantity})
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {m.matchType === "unmatched"
                          ? t("dispense.step3.unmatched_badge")
                          : `${m.matchedMedicineName} (${m.matchType})`}
                      </p>
                    </div>
                    <StatusBadge
                      status={dec}
                      label={
                        dec === "skipped"
                          ? t("dispense.step3.skipped")
                          : dec === "confirmed"
                            ? t("dispense.step2.badge_confirmed")
                            : dec === "flagged"
                              ? t("dispense.step2.badge_flagged")
                              : t("dispense.step3.pending")
                      }
                    />
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                {t("dispense.step3.auth_title")}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <div className="max-w-sm space-y-1.5">
                <Label htmlFor="dispensing-staff-id" required>
                  {t("common.staffId")}
                </Label>
                <Input
                  id="dispensing-staff-id"
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  placeholder={t("dispense.step3.auth_placeholder")}
                  className="font-mono"
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center justify-between gap-3">
            <Button
              variant="outline"
              onClick={() => setStep(2)}
              disabled={busy}
            >
              <ArrowLeft className="h-4 w-4" />
              {t("dispense.step3.back_verification")}
            </Button>
            <Button
              id="confirm-dispense-submit-btn"
              onClick={finalizeDispense}
              disabled={busy || !staffId.trim()}
            >
              <SearchCheck className="h-4 w-4" />
              {busy ? t("common.loading") : t("dispense.step3.btn_dispense")}
            </Button>
          </div>
        </div>
      )}

      {step === 4 && resultRecord && (
        <Card>
          <CardContent className="py-8 space-y-6">
            <div className="flex flex-col items-center text-center space-y-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-medium text-foreground">
                {t("dispense.step4.completed_title")}
              </h3>
              <p className="text-sm text-muted-foreground">
                {t("dispense.step4.completed_desc")}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Badge variant="success">
                  {resultRecord.fulfilment?.label}
                </Badge>
                <Badge variant="outline" className="font-mono">
                  {t("common.staffId")}: {resultRecord.dispensedBy}
                </Badge>
              </div>
            </div>

            {resultRecord.deductions?.length > 0 && (
              <div className="rounded-xl border border-border bg-muted/35 p-4 space-y-2">
                <h4 className="text-sm font-semibold text-foreground">
                  {t("dispense.step4.deductions_title")}
                </h4>
                <ul className="space-y-1.5 text-sm">
                  {resultRecord.deductions.map((d, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-2">
                      <span>
                        {t("dispense.step4.deduction_item", {
                          name: d.medicineName,
                          deducted: d.quantityDispensed,
                          remaining: d.remainingStock,
                        })}
                      </span>
                      {d.stockWarning && (
                        <Badge variant="warning">{d.stockWarning}</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {resultRecord.alerts?.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-foreground">
                  {t("dispense.step4.triggered_alerts")}
                </h4>
                {resultRecord.alerts.map((a, i) => (
                  <Alert
                    key={i}
                    variant={a.severity === "critical" ? "destructive" : "warning"}
                    title={a.medicine}
                    message={a.message}
                  />
                ))}
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="outline" onClick={() => setReceiptOpen(true)}>
                <Printer className="h-4 w-4" />
                View Receipt
              </Button>
              <Button onClick={resetWorkflow}>
                {t("dispense.step4.new_dispense_btn")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog
        open={receiptOpen && Boolean(resultRecord)}
        onOpenChange={setReceiptOpen}
        title={t("dispense.step4.completed_title")}
        description={
          resultRecord
            ? `Prescription ${resultRecord.prescriptionId} · Staff ${resultRecord.dispensedBy}`
            : ""
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setReceiptOpen(false)}>
              {t("common.close")}
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print Receipt
            </Button>
          </>
        }
      >
        {resultRecord && (
          <div className="space-y-2.5">
            {(resultRecord.matchedItems || []).map((m, idx) => {
              const dec = resultRecord.itemDecisions?.[idx];
              return (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">
                      {m.prescriptionItem?.medicineName}
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {m.prescriptionItem?.dosage}{" "}
                      {m.prescriptionItem?.dosageUnit || ""} · Qty:{" "}
                      {m.prescriptionItem?.quantity}
                      {m.matchedInventory?.batchNumber
                        ? ` · Batch ${m.matchedInventory.batchNumber}`
                        : ""}
                    </p>
                  </div>
                  <StatusBadge status={dec?.decision || "skipped"} />
                </div>
              );
            })}
          </div>
        )}
      </Dialog>

      <AppendPrescriptionDialog
        prescription={appendTarget}
        onClose={() => setAppendTarget(null)}
        onSuccess={async (updated) => {
          await fetchQueue();
          if (step >= 2 && updated?.prescriptionId) {
            await loadAndMatch(updated.prescriptionId);
          }
        }}
      />
    </div>
  );
}
