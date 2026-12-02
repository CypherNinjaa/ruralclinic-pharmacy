import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";

const HEADER_FIELD_IDS = new Set([
  "prescriptionId",
  "patientName",
  "patientAge",
  "patientId",
  "doctorName",
  "clinicName",
  "prescribedAt",
  "diagnosis",
  "notes",
]);

function resolveTargetId(field) {
  if (HEADER_FIELD_IDS.has(field)) return field;
  const match = field.match(/^items\[(\d+)\]\.(.+)$/);
  if (!match) return null;
  const [, idx, sub] = match;
  const map = {
    medicineName: `med-name-${idx}`,
    genericName: `med-generic-${idx}`,
    dosage: `med-dosage-${idx}`,
    quantity: `med-qty-${idx}`,
    frequency: `med-freq-${idx}`,
    duration: `med-dur-${idx}`,
    instructions: `med-instr-${idx}`,
  };
  return map[sub] || null;
}

export function ValidationSummary({ errors = {}, title }) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const entries = Object.entries(errors);
  if (entries.length === 0) return null;

  const formatField = (field) => {
    const direct = t(`validation.fields.${field}`);
    if (direct !== `validation.fields.${field}`) return direct;
    const match = field.match(/^items\[(\d+)\]\.(.+)$/);
    if (match) {
      const num = Number(match[1]) + 1;
      const sub = match[2];
      const subLabel = t(`validation.fields.${sub}`);
      return t("validation.medicine_item", {
        num,
        field: subLabel === `validation.fields.${sub}` ? sub : subLabel,
      });
    }
    return field;
  };

  const jumpTo = (field) => {
    const id = resolveTargetId(field);
    if (!id) return;
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus({ preventScroll: true });
    }
  };

  return (
    <div
      role="alert"
      aria-live="polite"
      className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-950"
    >
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left font-semibold cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-red-700" aria-hidden="true" />
          <span>
            {title || t("validation.error_summary_title")}{" "}
            <span className="font-normal">
              {t("validation.errors_count", { count: entries.length })}
            </span>
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-800">
          {t(collapsed ? "validation.show" : "validation.hide")}
          {collapsed ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      {!collapsed && (
        <ul className="mt-2.5 space-y-1 pl-6">
          {entries.map(([field, msg]) => (
            <li key={field} className="list-disc text-xs">
              <button
                type="button"
                onClick={() => jumpTo(field)}
                className="text-left underline decoration-red-400 underline-offset-2 hover:text-red-800 cursor-pointer"
              >
                <strong>{formatField(field)}:</strong> {msg}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
