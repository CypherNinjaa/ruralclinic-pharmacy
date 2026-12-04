import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SearchCheck,
} from "lucide-react";
import {
  getPrescription,
  listInventory,
  listPrescriptions,
  matchPrescription,
  reopenPrescriptionWindow,
  updatePrescription,
} from "../lib/api.js";
import { validateHeader, validateItems } from "../lib/validation.js";
import { AppendPrescriptionDialog } from "../components/shared/AppendPrescriptionDialog.jsx";
import { LoadingSkeleton } from "../components/shared/LoadingSkeleton.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { PrescriptionItemCard } from "../components/shared/PrescriptionItemCard.jsx";
import { PrescriptionQueueCard } from "../components/shared/PrescriptionQueueCard.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { ValidationSummary } from "../components/shared/ValidationSummary.jsx";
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
import { Input } from "../components/ui/input.jsx";
import { Label } from "../components/ui/label.jsx";
import { Select } from "../components/ui/select.jsx";
import { Textarea } from "../components/ui/textarea.jsx";

const clone = (v) => JSON.parse(JSON.stringify(v));

const blankItem = () => ({
  medicineName: "",
  genericName: "",
  dosage: "",
  dosageUnit: "mg",
  quantity: 1,
  frequency: "",
  duration: "",
  instructions: "",
});

export function EditPrescriptionPage({
  initialPrescriptionId,
  onOpenDispense,
}) {
  const { t } = useTranslation();
  const [lookupId, setLookupId] = useState(initialPrescriptionId || "");
  const [editableList, setEditableList] = useState([]);
  const [catalog, setCatalog] = useState([]);

  const [original, setOriginal] = useState(null);
  const [header, setHeader] = useState(null);
  const [items, setItems] = useState([]);
  const [windowMeta, setWindowMeta] = useState(null);
  const [errors, setErrors] = useState({});

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [matching, setMatching] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [appendOpen, setAppendOpen] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [searchInfo, setSearchInfo] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(null);
  const [matchResult, setMatchResult] = useState(null);

  const loadEditableList = useCallback(async (searchQuery = "") => {
    try {
      const clean = String(searchQuery || "").trim();
      const res = await listPrescriptions({
        search: clean || undefined,
        limit: 50,
      });
      const allMatches = res.data || [];
      const editable = allMatches.filter((p) => p.status !== "dispensed");
      setEditableList(editable);
      if (clean && allMatches.length === 0 && res.meta?.hasNoPrescriptions) {
        setSearchInfo(res.meta.emptyMessage);
      } else if (clean && editable.length === 0 && allMatches.length > 0) {
        setSearchInfo(
          `${allMatches[0].patientName} (${allMatches[0].patientId}) only has dispensed read-only prescription(s).`,
        );
      } else {
        setSearchInfo(null);
      }
    } catch {
      // ignore list errors
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadEditableList(lookupId);
    }, 140);
    return () => clearTimeout(timer);
  }, [loadEditableList, lookupId]);

  useEffect(() => {
    listInventory({ limit: 150 })
      .then((res) => setCatalog(res.data || []))
      .catch(() => {});
  }, []);

  const loadPrescription = useCallback(async (id) => {
    const cleanId = String(id || "").trim();
    if (!cleanId) return;
    setLookupId(cleanId);
    setLoading(true);
    setLoadError(null);
    setSaveSuccess(null);
    setMatchResult(null);
    setErrors({});
    try {
      const res = await getPrescription(cleanId);
      const rx = res.data;
      const hdr = {
        prescriptionId: rx.prescriptionId || "",
        patientName: rx.patientName || "",
        patientAge: rx.patientAge == null ? "" : String(rx.patientAge),
        patientId: rx.patientId || "",
        doctorName: rx.doctorName || "",
        clinicName: rx.clinicName || "",
        prescribedAt: rx.prescribedAt
          ? new Date(rx.prescribedAt).toISOString().split("T")[0]
          : "",
        diagnosis: rx.diagnosis || "",
        status: rx.status || "pending",
        notes: rx.notes || "",
      };
      const itms = (rx.items || []).map((it) => ({
        medicineName: it.medicineName || "",
        genericName: it.genericName || "",
        dosage: it.dosage == null ? "" : String(it.dosage),
        dosageUnit: it.dosageUnit || "mg",
        quantity: it.quantity == null ? "" : String(it.quantity),
        frequency: it.frequency || "",
        duration: it.duration || "",
        instructions: it.instructions || "",
      }));
      setOriginal({ header: clone(hdr), items: clone(itms) });
      setHeader(hdr);
      setItems(itms);
      setWindowMeta({
        windowStatus: rx.windowStatus,
        windowRemainingMs: rx.windowRemainingMs,
        windowExpiresAt: rx.windowExpiresAt,
      });
    } catch (err) {
      setLoadError(err.message || `No prescription found for "${cleanId}".`);
      setOriginal(null);
      setHeader(null);
      setItems([]);
      setWindowMeta(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleLookupSubmit = async (e) => {
    e.preventDefault();
    const q = lookupId.trim();
    if (!q) return;
    setLoadError(null);
    setSearchInfo(null);
    setLoading(true);
    try {
      const res = await listPrescriptions({ search: q, limit: 50 });
      const matches = res.data || [];
      const exactRx = matches.find(
        (m) => m.prescriptionId?.toLowerCase() === q.toLowerCase(),
      );
      if (exactRx) {
        setLoading(false);
        await loadPrescription(exactRx.prescriptionId);
        return;
      }
      const editableMatches = matches.filter((m) => m.status !== "dispensed");
      setEditableList(editableMatches);
      if (editableMatches.length === 1) {
        setLoading(false);
        await loadPrescription(editableMatches[0].prescriptionId);
        return;
      }
      if (matches.length === 1) {
        setLoading(false);
        await loadPrescription(matches[0].prescriptionId);
        return;
      }
      if (matches.length === 0) {
        if (res.meta?.hasNoPrescriptions) {
          setSearchInfo(res.meta.emptyMessage);
        } else {
          setLoadError(
            `No patient or prescription found matching "${q}" by phone number, patient name, patient ID, or RX ID.`,
          );
        }
      }
    } catch (err) {
      setLoadError(err.message || "Search failed.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrescriptionId) {
      loadPrescription(initialPrescriptionId);
    }
  }, [initialPrescriptionId, loadPrescription]);

  const updateField = (name, value) => {
    setHeader((prev) => ({ ...prev, [name]: value }));
    setSaveSuccess(null);
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const updateItem = (idx, field, value) => {
    setItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
    setSaveSuccess(null);
    const key = `items[${idx}].${field}`;
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const resetAll = () => {
    if (!original) return;
    setHeader(clone(original.header));
    setItems(clone(original.items));
    setErrors({});
    setLoadError(null);
    setSaveSuccess(null);
  };

  const changedCount = (() => {
    if (!original || !header) return 0;
    let count = 0;
    Object.keys(header).forEach((k) => {
      if (String(header[k] ?? "") !== String(original.header[k] ?? "")) {
        count += 1;
      }
    });
    const maxLen = Math.max(items.length, original.items.length);
    for (let i = 0; i < maxLen; i += 1) {
      const cur = items[i];
      const orig = original.items[i];
      if (!cur || !orig) {
        count += 1;
      } else {
        Object.keys(cur).forEach((k) => {
          if (String(cur[k] ?? "") !== String(orig[k] ?? "")) count += 1;
        });
      }
    }
    return count;
  })();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!header) return;
    setLoadError(null);
    setSaveSuccess(null);

    const validationErrors = {
      ...validateHeader(header),
      ...validateItems(items),
    };
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setTimeout(() => {
        document
          .querySelector('[role="alert"]')
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 0);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...header,
        patientAge:
          header.patientAge === "" ? undefined : Number(header.patientAge),
        items: items.map((it) => ({
          ...it,
          dosage: Number(it.dosage),
          quantity: Number(it.quantity),
        })),
      };
      const res = await updatePrescription(header.prescriptionId, payload);
      const updated = res.data;
      const nextHeader = { ...header, status: updated.status || header.status };
      setHeader(nextHeader);
      setOriginal({ header: clone(nextHeader), items: clone(items) });
      setSaveSuccess(t("prescription.form.success_title"));
      loadEditableList();
    } catch (err) {
      if (err.errors?.length) {
        const mapped = {};
        err.errors.forEach(({ field, message }) => {
          mapped[field] = message;
        });
        setErrors(mapped);
      } else {
        setLoadError(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleMatch = async () => {
    if (!header?.prescriptionId) return;
    setMatching(true);
    setMatchResult(null);
    try {
      const res = await matchPrescription(header.prescriptionId);
      setMatchResult(res.data);
    } catch (err) {
      setMatchResult({ error: err.message });
    } finally {
      setMatching(false);
    }
  };

  const handleReopenWindow = async () => {
    if (!header?.prescriptionId) return;
    setReopening(true);
    setLoadError(null);
    setSaveSuccess(null);
    try {
      await reopenPrescriptionWindow(header.prescriptionId);
      await loadPrescription(header.prescriptionId);
      await loadEditableList();
      setSaveSuccess(
        `3-day dispensing window reopened for ${header.prescriptionId}.`,
      );
    } catch (err) {
      setLoadError(err.message || "Failed to reopen 3-day window.");
    } finally {
      setReopening(false);
    }
  };

  const isDispensed = header?.status === "dispensed";

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("prescription.form.prefilled_title")}
        subtitle="Type a phone number, patient name, patient ID, or prescription ID — results update automatically"
      />

      <datalist id="edit-medicine-catalog">
        {catalog.map((med) => (
          <option key={med._id} value={med.name} />
        ))}
      </datalist>

      <Card>
        <CardContent className="pt-5 space-y-4">
          <form
            onSubmit={handleLookupSubmit}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="lookup-prescription-id"
                value={lookupId}
                onChange={(e) => {
                  setLookupId(e.target.value);
                  setLoadError(null);
                }}
                placeholder="Type phone (9800001004), name, PT-1004, or RX ID — searches automatically"
                className="pl-9 font-mono"
              />
            </div>
            <Button type="submit" variant="outline" disabled={loading || !lookupId.trim()}>
              {loading ? t("common.loading") : "Open Exact Match"}
            </Button>
          </form>

          {editableList.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                {lookupId.trim()
                  ? `Matching editable prescriptions (${editableList.length})`
                  : `Editable prescriptions (${editableList.length})`}
              </p>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {(lookupId.trim() ? editableList : editableList.slice(0, 6)).map(
                  (rx) => (
                    <PrescriptionQueueCard
                      key={rx.prescriptionId}
                      prescription={rx}
                      actionLabel={t("overview.actions.edit_rx")}
                      onAction={loadPrescription}
                    />
                  ),
                )}
              </div>
            </div>
          ) : searchInfo ? (
            <Alert
              variant="info"
              title="No editable prescriptions for this patient"
              message={searchInfo}
            />
          ) : (
            lookupId.trim() && (
              <p className="text-xs text-muted-foreground">
                No patient or prescription matched &ldquo;{lookupId.trim()}&rdquo;
              </p>
            )
          )}
        </CardContent>
      </Card>

      {loading && <LoadingSkeleton rows={4} />}
      {loadError && (
        <Alert
          variant="destructive"
          title={t("common.error")}
          message={loadError}
        />
      )}
      {saveSuccess && (
        <Alert variant="success" title={t("common.success")} message={saveSuccess} />
      )}

      {header && !loading && (
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <ValidationSummary errors={errors} />

          {isDispensed && (
            <Alert
              variant="warning"
              title="Read-only record"
              message="This prescription has already been dispensed and can no longer be modified."
            />
          )}

          {!isDispensed && windowMeta?.windowStatus === "expired" && (
            <Alert
              variant="warning"
              title="3-day open window expired"
              message="This prescription is older than 72 hours. Reopen the 3-day window below before matching or dispensing."
            />
          )}

          {changedCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-950">
              <span>
                {t("prescription.form.changed_fields", { count: changedCount })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetAll}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t("prescription.form.reset_changes")}
              </Button>
            </div>
          )}

          <Card>
            <CardHeader className="border-b border-border flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>{t("prescription.form.patient_details")}</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                {windowMeta && (
                  <WindowStatusBadge
                    windowStatus={windowMeta.windowStatus}
                    windowRemainingMs={windowMeta.windowRemainingMs}
                    windowExpiresAt={windowMeta.windowExpiresAt}
                  />
                )}
                <StatusBadge status={header.status} />
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 pt-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prescriptionId">
                  {t("prescription.form.id")}
                </Label>
                <Input
                  id="prescriptionId"
                  value={header.prescriptionId}
                  disabled
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="patientName" required>
                    {t("prescription.form.patient_name")}
                  </Label>
                  {header.patientName !== original.header.patientName && (
                    <Badge variant="warning">
                      {t("prescription.form.modified_badge")}
                    </Badge>
                  )}
                </div>
                <Input
                  id="patientName"
                  value={header.patientName}
                  onChange={(e) => updateField("patientName", e.target.value)}
                  error={Boolean(errors.patientName)}
                  disabled={isDispensed}
                />
                {errors.patientName && (
                  <p className="text-xs text-destructive">{errors.patientName}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="patientAge">
                  {t("prescription.form.patient_age")}
                </Label>
                <Input
                  id="patientAge"
                  type="number"
                  min="0"
                  max="150"
                  value={header.patientAge}
                  onChange={(e) => updateField("patientAge", e.target.value)}
                  error={Boolean(errors.patientAge)}
                  disabled={isDispensed}
                />
                {errors.patientAge && (
                  <p className="text-xs text-destructive">{errors.patientAge}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="patientId">
                  {t("prescription.form.patient_id")}
                </Label>
                <Input
                  id="patientId"
                  value={header.patientId}
                  onChange={(e) => updateField("patientId", e.target.value)}
                  disabled={isDispensed}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prescribedAt">
                  {t("prescription.form.prescribed_at")}
                </Label>
                <Input
                  id="prescribedAt"
                  type="date"
                  value={header.prescribedAt}
                  onChange={(e) => updateField("prescribedAt", e.target.value)}
                  error={Boolean(errors.prescribedAt)}
                  disabled={isDispensed}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-status">Status</Label>
                <Select
                  id="edit-status"
                  value={header.status}
                  onChange={(e) => updateField("status", e.target.value)}
                  disabled={isDispensed}
                >
                  <option value="pending">Pending</option>
                  <option value="matched">Matched</option>
                  <option value="cancelled">Cancelled</option>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle>{t("prescription.form.doctor_details")}</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 pt-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="doctorName" required>
                  {t("prescription.form.doctor_name")}
                </Label>
                <Input
                  id="doctorName"
                  value={header.doctorName}
                  onChange={(e) => updateField("doctorName", e.target.value)}
                  error={Boolean(errors.doctorName)}
                  disabled={isDispensed}
                />
                {errors.doctorName && (
                  <p className="text-xs text-destructive">{errors.doctorName}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="clinicName">
                  {t("prescription.form.clinic_name")}
                </Label>
                <Input
                  id="clinicName"
                  value={header.clinicName}
                  onChange={(e) => updateField("clinicName", e.target.value)}
                  disabled={isDispensed}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="diagnosis">
                  {t("prescription.form.diagnosis")}
                </Label>
                <Input
                  id="diagnosis"
                  value={header.diagnosis}
                  onChange={(e) => updateField("diagnosis", e.target.value)}
                  disabled={isDispensed}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="notes">{t("prescription.form.rx_notes")}</Label>
                <Textarea
                  id="notes"
                  value={header.notes}
                  onChange={(e) => updateField("notes", e.target.value)}
                  disabled={isDispensed}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border">
              <CardTitle>
                {t("prescription.form.medicines_title")} ({items.length})
              </CardTitle>
              {!isDispensed && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setItems((prev) => [...prev, blankItem()])}
                >
                  <Plus className="h-4 w-4" />
                  {t("prescription.form.add_medicine")}
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              {items.map((item, idx) => (
                <PrescriptionItemCard
                  key={idx}
                  index={idx}
                  item={item}
                  original={original.items[idx] || null}
                  showDiff
                  onChange={updateItem}
                  onRemove={
                    !isDispensed && items.length > 1
                      ? (i) =>
                          setItems((prev) => prev.filter((_, idx2) => idx2 !== i))
                      : null
                  }
                  errors={errors}
                  datalistId="edit-medicine-catalog"
                  catalog={catalog}
                />
              ))}
            </CardContent>
          </Card>

          {matchResult && !matchResult.error && (
            <Alert
              variant={
                matchResult.overallStatus === "fully_matched"
                  ? "success"
                  : "warning"
              }
              title={`Match status: ${matchResult.fulfilment?.label} (${matchResult.fulfilment?.averageConfidence}% avg confidence)`}
              message={`Exact: ${matchResult.summary?.counts?.exact} · Generic: ${matchResult.summary?.counts?.generic} · Alt: ${matchResult.summary?.counts?.alternative} · Unmatched: ${matchResult.summary?.counts?.unmatched}`}
            />
          )}
          {matchResult?.error && (
            <Alert variant="destructive" message={matchResult.error} />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleMatch}
                disabled={matching || saving || isDispensed}
              >
                <SearchCheck className="h-4 w-4" />
                {matching
                  ? t("dispense.step1.matching_banner")
                  : t("prescription.form.auto_match_btn")}
              </Button>
              {!isDispensed && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAppendOpen(true)}
                  disabled={saving}
                >
                  <Plus className="h-4 w-4" />
                  Append Medicines
                </Button>
              )}
              {!isDispensed && windowMeta?.windowStatus === "expired" && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleReopenWindow}
                  disabled={reopening || saving}
                >
                  <RefreshCw className="h-4 w-4" />
                  {reopening ? "Reopening..." : "Reopen 3-Day Window"}
                </Button>
              )}
              {onOpenDispense && !isDispensed && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => onOpenDispense(header.prescriptionId)}
                >
                  {t("overview.actions.dispense_now")}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {changedCount > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetAll}
                  disabled={saving}
                >
                  {t("common.undo")}
                </Button>
              )}
              <Button
                type="submit"
                disabled={saving || changedCount === 0 || isDispensed}
              >
                <Save className="h-4 w-4" />
                {saving
                  ? t("common.loading")
                  : t("prescription.form.save_changes")}
              </Button>
            </div>
          </div>
        </form>
      )}

      <AppendPrescriptionDialog
        prescription={
          appendOpen && header
            ? {
                prescriptionId: header.prescriptionId,
                patientName: header.patientName,
                itemsCount: items.length,
              }
            : null
        }
        onClose={() => setAppendOpen(false)}
        onSuccess={async () => {
          if (header?.prescriptionId) {
            await loadPrescription(header.prescriptionId);
            await loadEditableList();
            setSaveSuccess(
              `Appended additional medicine(s) to ${header.prescriptionId}.`,
            );
          }
        }}
      />
    </div>
  );
}
