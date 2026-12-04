import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { appendPrescriptionItems, listInventory } from "../../lib/api.js";
import { validateItems } from "../../lib/validation.js";
import { Alert } from "../ui/alert.jsx";
import { Button } from "../ui/button.jsx";
import { Dialog } from "../ui/dialog.jsx";
import { Label } from "../ui/label.jsx";
import { Textarea } from "../ui/textarea.jsx";
import { PrescriptionItemCard } from "./PrescriptionItemCard.jsx";

const blankItem = () => ({
  medicineName: "",
  genericName: "",
  dosage: "",
  dosageUnit: "mg",
  quantity: "1",
  frequency: "",
  duration: "",
  instructions: "",
});

export function AppendPrescriptionDialog({ prescription, onClose, onSuccess }) {
  const [items, setItems] = useState(() => [blankItem()]);
  const [notes, setNotes] = useState("");
  const [catalog, setCatalog] = useState([]);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!prescription) return;
    setItems([blankItem()]);
    setNotes("");
    setErrors({});
    setServerError(null);
    listInventory({ limit: 150 })
      .then((res) => setCatalog(res.data || []))
      .catch(() => {});
  }, [prescription]);

  const handleFieldChange = (idx, field, value) => {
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!prescription) return;
    setServerError(null);

    const errs = validateItems(items);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setSaving(true);
    try {
      const res = await appendPrescriptionItems(prescription.prescriptionId, {
        items: items.map((it) => ({
          ...it,
          dosage: Number(it.dosage),
          quantity: Number(it.quantity),
        })),
        notes: notes.trim() || undefined,
      });
      onSuccess?.(res.data);
      onClose?.();
    } catch (err) {
      setServerError(err.message || "Failed to append medicines.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(prescription)}
      onOpenChange={(open) => !open && onClose?.()}
      className="max-w-2xl"
      title={`Append Medicines to ${prescription?.prescriptionId || ""}`}
      description={
        prescription
          ? `Patient: ${prescription.patientName} · Existing items: ${prescription.itemsCount ?? prescription.items?.length ?? 0}`
          : ""
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="append-rx-form" disabled={saving}>
            <Plus className="h-4 w-4" />
            {saving ? "Appending…" : "Append to Prescription"}
          </Button>
        </>
      }
    >
      <datalist id="append-medicine-catalog">
        {catalog.map((med) => (
          <option key={med._id} value={med.name} />
        ))}
      </datalist>

      <form id="append-rx-form" onSubmit={handleSubmit} className="space-y-4">
        {serverError && <Alert variant="destructive" message={serverError} />}

        <div className="space-y-3">
          {items.map((item, idx) => (
            <PrescriptionItemCard
              key={idx}
              index={idx}
              item={item}
              onChange={handleFieldChange}
              onRemove={
                items.length > 1
                  ? (i) =>
                      setItems((prev) => prev.filter((_, idx2) => idx2 !== i))
                  : null
              }
              errors={errors}
              datalistId="append-medicine-catalog"
              catalog={catalog}
            />
          ))}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setItems((prev) => [...prev, blankItem()])}
        >
          <Plus className="h-4 w-4" />
          Add Another Medicine
        </Button>

        <div className="space-y-1.5">
          <Label htmlFor="append-notes">Append Note (optional)</Label>
          <Textarea
            id="append-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Reason for adding medicines (e.g. follow-up symptom)…"
          />
        </div>
      </form>
    </Dialog>
  );
}
