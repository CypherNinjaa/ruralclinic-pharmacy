import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  Save,
  SearchCheck,
} from "lucide-react";
import {
  createPrescription,
  listInventory,
  matchPrescription,
} from "../lib/api.js";
import { validateHeader, validateItems } from "../lib/validation.js";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { PrescriptionItemCard } from "../components/shared/PrescriptionItemCard.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { StepProgress } from "../components/shared/StepProgress.jsx";
import { ValidationSummary } from "../components/shared/ValidationSummary.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Button } from "../components/ui/button.jsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card.jsx";
import { Input } from "../components/ui/input.jsx";
import { Label } from "../components/ui/label.jsx";
import { Textarea } from "../components/ui/textarea.jsx";

const generateRxId = () =>
  `RX-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;

const emptyMedicine = () => ({
  medicineName: "",
  genericName: "",
  dosage: "",
  dosageUnit: "mg",
  quantity: "",
  frequency: "",
  duration: "",
  instructions: "",
});

const emptyHeader = () => ({
  prescriptionId: generateRxId(),
  patientName: "",
  patientAge: "",
  patientId: "",
  doctorName: "",
  clinicName: "",
  prescribedAt: new Date().toISOString().split("T")[0],
  diagnosis: "",
  status: "pending",
  notes: "",
});

export function NewPrescriptionPage({ onOpenDispense }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(1);
  const [header, setHeader] = useState(emptyHeader);
  const [items, setItems] = useState(() => [emptyMedicine()]);
  const [errors, setErrors] = useState({});
  const [bannerError, setBannerError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState(null);
  const [matching, setMatching] = useState(false);
  const [matchResult, setMatchResult] = useState(null);
  const [catalog, setCatalog] = useState([]);

  useEffect(() => {
    listInventory({ limit: 150 })
      .then((res) => setCatalog(res.data || []))
      .catch(() => {});
  }, []);

  const updateHeaderField = (e) => {
    const { name, value } = e.target;
    setHeader((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const updateItemField = (idx, field, value) => {
    setItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
    const key = `items[${idx}].${field}`;
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const goStep2 = (e) => {
    e.preventDefault();
    const errs = validateHeader(header);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    setBannerError(null);
    setStep(2);
  };

  const goStep3 = () => {
    const errs = validateItems(items);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    setBannerError(null);
    setStep(3);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const allErrors = { ...validateHeader(header), ...validateItems(items) };
    if (Object.keys(allErrors).length > 0) {
      setErrors(allErrors);
      const hasHeaderErr = Object.keys(allErrors).some(
        (k) => !k.startsWith("items"),
      );
      setStep(hasHeaderErr ? 1 : 2);
      return;
    }

    setSaving(true);
    setBannerError(null);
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
      const res = await createPrescription(payload);
      setSavedId(res.data?.prescriptionId || header.prescriptionId);
      setStep(4);
    } catch (err) {
      if (err.errors?.length) {
        const mapped = {};
        err.errors.forEach(({ field, message }) => {
          mapped[field] = message;
        });
        setErrors(mapped);
        const hasItemErr = err.errors.some((x) => x.field.startsWith("items"));
        const hasHdrErr = err.errors.some((x) => !x.field.startsWith("items"));
        if (hasHdrErr) setStep(1);
        else if (hasItemErr) setStep(2);
      } else {
        setBannerError(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAutoMatch = async () => {
    if (!savedId) return;
    setMatching(true);
    try {
      const res = await matchPrescription(savedId);
      setMatchResult(res.data);
    } catch (err) {
      setMatchResult({ error: err.message });
    } finally {
      setMatching(false);
    }
  };

  const resetForm = () => {
    setHeader(emptyHeader());
    setItems([emptyMedicine()]);
    setErrors({});
    setBannerError(null);
    setSavedId(null);
    setMatchResult(null);
    setStep(1);
  };

  const stepLabels = [
    t("prescription.form.steps.patient_doctor"),
    t("prescription.form.steps.medicines"),
    t("prescription.form.steps.review"),
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t("app.tabs.new")} subtitle={t("app.subtitle")} />

      <datalist id="inventory-medicine-catalog">
        {catalog.map((med) => (
          <option
            key={med._id}
            value={med.name}
          >{`${med.name}${med.strength ? ` (${med.strength})` : ""} — ${med.stockQuantity} in stock`}</option>
        ))}
      </datalist>

      {step < 4 && <StepProgress steps={stepLabels} currentStep={step} />}

      <ValidationSummary errors={errors} />
      {bannerError && (
        <Alert
          variant="destructive"
          title={t("prescription.form.validation_error_title")}
          message={bannerError}
        />
      )}

      {step === 1 && (
        <form onSubmit={goStep2} className="space-y-6" noValidate>
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle>{t("prescription.form.patient_details")}</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 pt-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prescriptionId" required>
                  {t("prescription.form.id")}
                </Label>
                <Input
                  id="prescriptionId"
                  name="prescriptionId"
                  value={header.prescriptionId}
                  onChange={updateHeaderField}
                  error={Boolean(errors.prescriptionId)}
                  className="font-mono"
                />
                {errors.prescriptionId && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.prescriptionId}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="patientName" required>
                  {t("prescription.form.patient_name")}
                </Label>
                <Input
                  id="patientName"
                  name="patientName"
                  value={header.patientName}
                  onChange={updateHeaderField}
                  placeholder="Full name"
                  error={Boolean(errors.patientName)}
                />
                {errors.patientName && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.patientName}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="patientAge">
                  {t("prescription.form.patient_age")}
                </Label>
                <Input
                  id="patientAge"
                  name="patientAge"
                  type="number"
                  min="0"
                  max="150"
                  value={header.patientAge}
                  onChange={updateHeaderField}
                  placeholder="e.g. 35"
                  error={Boolean(errors.patientAge)}
                />
                {errors.patientAge && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.patientAge}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="patientId">
                  {t("prescription.form.patient_id")}
                </Label>
                <Input
                  id="patientId"
                  name="patientId"
                  value={header.patientId}
                  onChange={updateHeaderField}
                  placeholder="e.g. PT-1006"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prescribedAt">
                  {t("prescription.form.prescribed_at")}
                </Label>
                <Input
                  id="prescribedAt"
                  name="prescribedAt"
                  type="date"
                  value={header.prescribedAt}
                  onChange={updateHeaderField}
                  error={Boolean(errors.prescribedAt)}
                />
                {errors.prescribedAt && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.prescribedAt}
                  </p>
                )}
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
                  name="doctorName"
                  value={header.doctorName}
                  onChange={updateHeaderField}
                  placeholder="Dr. Full Name"
                  error={Boolean(errors.doctorName)}
                />
                {errors.doctorName && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.doctorName}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="clinicName">
                  {t("prescription.form.clinic_name")}
                </Label>
                <Input
                  id="clinicName"
                  name="clinicName"
                  value={header.clinicName}
                  onChange={updateHeaderField}
                  placeholder="e.g. Rural PHC"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="diagnosis">
                  {t("prescription.form.diagnosis")}
                </Label>
                <Input
                  id="diagnosis"
                  name="diagnosis"
                  value={header.diagnosis}
                  onChange={updateHeaderField}
                  placeholder="e.g. Acute respiratory infection"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="notes">{t("prescription.form.rx_notes")}</Label>
                <Textarea
                  id="notes"
                  name="notes"
                  value={header.notes}
                  onChange={updateHeaderField}
                  placeholder="Clinical observations or dispensing remarks…"
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit">
              {t("common.next")}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
      )}

      {step === 2 && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border">
              <CardTitle>{t("prescription.form.medicines_title")}</CardTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setItems((prev) => [...prev, emptyMedicine()])}
              >
                <Plus className="h-4 w-4" />
                {t("prescription.form.add_medicine")}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              {items.map((item, idx) => (
                <PrescriptionItemCard
                  key={idx}
                  index={idx}
                  item={item}
                  onChange={updateItemField}
                  onRemove={
                    items.length > 1
                      ? (i) =>
                          setItems((prev) => prev.filter((_, idx2) => idx2 !== i))
                      : null
                  }
                  errors={errors}
                  datalistId="inventory-medicine-catalog"
                  catalog={catalog}
                />
              ))}
            </CardContent>
          </Card>

          <div className="flex items-center justify-between gap-3">
            <Button variant="outline" onClick={() => setStep(1)}>
              <ArrowLeft className="h-4 w-4" />
              {t("common.back")}
            </Button>
            <Button onClick={goStep3}>
              {t("common.next")}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <form onSubmit={handleSave} className="space-y-6">
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle>{t("prescription.form.review_submit")}</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 pt-5 sm:grid-cols-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">
                  {t("prescription.form.id")}
                </p>
                <p className="font-mono font-semibold text-primary">
                  {header.prescriptionId}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {t("prescription.form.patient_name")}
                </p>
                <p className="font-medium">
                  {header.patientName}
                  {header.patientAge ? ` (${header.patientAge}y)` : ""}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {t("prescription.form.doctor_name")}
                </p>
                <p className="font-medium">{header.doctorName}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {t("prescription.form.clinic_name")}
                </p>
                <p>{header.clinicName || "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {t("prescription.form.prescribed_at")}
                </p>
                <p className="font-mono">{header.prescribedAt}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {t("prescription.form.diagnosis")}
                </p>
                <p>{header.diagnosis || "—"}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle>
                {t("prescription.form.medicines_title")} ({items.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border pt-2">
              {items.map((it, i) => (
                <div key={i} className="py-3 text-sm">
                  <p className="font-semibold text-foreground">
                    {i + 1}. {it.medicineName}
                    {it.genericName ? (
                      <span className="ml-2 font-normal text-muted-foreground">
                        ({it.genericName})
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {it.dosage} {it.dosageUnit} · {t("common.qty_label")}:{" "}
                    {it.quantity}
                    {it.frequency ? ` · ${it.frequency}` : ""}
                    {it.duration ? ` · ${it.duration}` : ""}
                  </p>
                  {it.instructions && (
                    <p className="mt-0.5 text-xs italic text-muted-foreground">
                      {it.instructions}
                    </p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(2)}
              disabled={saving}
            >
              <ArrowLeft className="h-4 w-4" />
              {t("common.back")}
            </Button>
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? t("common.loading") : t("prescription.form.submit_btn")}
            </Button>
          </div>
        </form>
      )}

      {step === 4 && (
        <Card>
          <CardContent className="flex flex-col items-center py-10 text-center space-y-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-xl font-medium text-foreground">
                {t("prescription.form.success_title")}
              </h3>
              <p className="font-mono text-sm text-primary">
                {t("prescription.form.success_desc", { rxId: savedId })}
              </p>
            </div>

            {matchResult && !matchResult.error && (
              <div className="w-full max-w-lg rounded-xl border border-border bg-muted/35 p-4 text-left text-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Inventory Match</span>
                  <StatusBadge
                    status={
                      matchResult.overallStatus === "fully_matched"
                        ? "completed"
                        : matchResult.overallStatus === "unmatched"
                          ? "unmatched"
                          : "warning"
                    }
                    label={matchResult.fulfilment?.label}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Exact: {matchResult.matchSummary?.exactMatches} · Generic:{" "}
                  {matchResult.matchSummary?.genericMatches} · Alternative:{" "}
                  {matchResult.matchSummary?.alternativeMatches} · Unmatched:{" "}
                  {matchResult.matchSummary?.unmatchedItems}
                </p>
              </div>
            )}

            {matchResult?.error && (
              <Alert
                variant="destructive"
                message={matchResult.error}
                className="w-full max-w-lg text-left"
              />
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              {!matchResult && (
                <Button
                  variant="outline"
                  onClick={handleAutoMatch}
                  disabled={matching}
                >
                  <SearchCheck className="h-4 w-4" />
                  {matching
                    ? t("dispense.step1.matching_banner")
                    : t("prescription.form.auto_match_btn")}
                </Button>
              )}
              {onOpenDispense && (
                <Button onClick={() => onOpenDispense(savedId)}>
                  {t("overview.actions.dispense_now")}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
              <Button variant="secondary" onClick={resetForm}>
                <Plus className="h-4 w-4" />
                {t("app.tabs.new")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
