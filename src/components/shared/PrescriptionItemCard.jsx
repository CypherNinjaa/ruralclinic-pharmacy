import { useTranslation } from "react-i18next";
import { Pill, Trash2 } from "lucide-react";
import { cn } from "../../lib/utils.js";
import { Badge } from "../ui/badge.jsx";
import { Button } from "../ui/button.jsx";
import { Input } from "../ui/input.jsx";
import { Label } from "../ui/label.jsx";
import { Select } from "../ui/select.jsx";

const DOSAGE_UNITS = ["mg", "mcg", "g", "ml", "IU", "tablet", "%", "other"];
const FREQUENCIES = [
  "Once daily",
  "Twice daily",
  "Three times daily",
  "Four times daily",
  "Once at night",
  "As needed",
];

export function PrescriptionItemCard({
  index,
  item,
  original = null,
  showDiff = false,
  onChange,
  onRemove,
  errors = {},
  datalistId,
  catalog = [],
}) {
  const { t } = useTranslation();
  const err = (field) => errors[`items[${index}].${field}`] || null;
  const isNew = showDiff && !original;
  const isEdited =
    showDiff &&
    Boolean(original) &&
    Object.keys(item).some(
      (k) => String(item[k] ?? "") !== String(original[k] ?? ""),
    );

  const handleField = (field, value) => {
    onChange(index, field, value);
    if (field === "medicineName" && !item.genericName && catalog.length > 0) {
      const hit = catalog.find(
        (c) => c.name?.toLowerCase() === String(value).trim().toLowerCase(),
      );
      if (hit?.genericName) {
        onChange(index, "genericName", hit.genericName);
      }
    }
  };

  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-muted/25 p-4 transition-colors",
        (isNew || isEdited) && "border-amber-300 bg-amber-50/30",
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Pill className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="text-sm font-semibold text-foreground">
            {t("prescription.form.medicines_title")} #{index + 1}
          </span>
          {isNew && <Badge variant="info">+ new</Badge>}
          {isEdited && (
            <Badge variant="warning">
              {t("prescription.form.modified_badge")}
            </Badge>
          )}
        </div>
        {onRemove && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onRemove(index)}
            className="text-destructive hover:bg-red-50 hover:text-destructive"
            aria-label={`${t("prescription.form.remove_medicine")} ${index + 1}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t("prescription.form.remove_medicine")}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`med-name-${index}`} required>
            {t("prescription.items.name")}
          </Label>
          <Input
            id={`med-name-${index}`}
            list={datalistId}
            value={item.medicineName ?? ""}
            onChange={(e) => handleField("medicineName", e.target.value)}
            placeholder="e.g. Paracetamol"
            error={Boolean(err("medicineName"))}
          />
          {err("medicineName") && (
            <p className="text-xs text-destructive" role="alert">
              {err("medicineName")}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`med-generic-${index}`}>
            {t("prescription.items.generic")}
          </Label>
          <Input
            id={`med-generic-${index}`}
            value={item.genericName ?? ""}
            onChange={(e) => handleField("genericName", e.target.value)}
            placeholder="e.g. Acetaminophen"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`med-dosage-${index}`} required>
            {t("prescription.items.dosage")}
          </Label>
          <div className="flex gap-2">
            <Input
              id={`med-dosage-${index}`}
              type="number"
              min="0"
              step="any"
              value={item.dosage ?? ""}
              onChange={(e) => handleField("dosage", e.target.value)}
              placeholder="500"
              error={Boolean(err("dosage"))}
              className="flex-1"
            />
            <Select
              aria-label={t("prescription.items.unit")}
              value={item.dosageUnit ?? "mg"}
              onChange={(e) => handleField("dosageUnit", e.target.value)}
              className="w-28"
            >
              {DOSAGE_UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </Select>
          </div>
          {err("dosage") && (
            <p className="text-xs text-destructive" role="alert">
              {err("dosage")}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`med-qty-${index}`} required>
            {t("prescription.items.qty")}
          </Label>
          <Input
            id={`med-qty-${index}`}
            type="number"
            min="1"
            step="1"
            value={item.quantity ?? ""}
            onChange={(e) => handleField("quantity", e.target.value)}
            placeholder="e.g. 10"
            error={Boolean(err("quantity"))}
          />
          {err("quantity") && (
            <p className="text-xs text-destructive" role="alert">
              {err("quantity")}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`med-freq-${index}`}>
            {t("prescription.items.frequency")}
          </Label>
          <Input
            id={`med-freq-${index}`}
            list={`freq-options-${index}`}
            value={item.frequency ?? ""}
            onChange={(e) => handleField("frequency", e.target.value)}
            placeholder={t("prescription.items.frequency_placeholder")}
          />
          <datalist id={`freq-options-${index}`}>
            {FREQUENCIES.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`med-dur-${index}`}>
            {t("prescription.items.duration")}
          </Label>
          <Input
            id={`med-dur-${index}`}
            value={item.duration ?? ""}
            onChange={(e) => handleField("duration", e.target.value)}
            placeholder={t("prescription.items.duration_placeholder")}
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={`med-instr-${index}`}>
            {t("prescription.items.instructions")}
          </Label>
          <Input
            id={`med-instr-${index}`}
            value={item.instructions ?? ""}
            onChange={(e) => handleField("instructions", e.target.value)}
            placeholder={t("prescription.items.instructions_placeholder")}
          />
        </div>
      </div>
    </div>
  );
}
