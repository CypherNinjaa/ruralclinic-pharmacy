export const rules = {
  required: (v, label) => (String(v ?? "").trim() ? null : `${label} is required.`),
  minLength: (v, label, min) =>
    String(v ?? "").trim().length < min
      ? `${label} must be at least ${min} characters.`
      : null,
  maxLength: (v, label, max) =>
    String(v ?? "").trim().length > max
      ? `${label} must not exceed ${max} characters.`
      : null,
  positiveNumber: (v, label) => {
    if (v === "" || v == null) return `${label} is required.`;
    const n = Number(v);
    return Number.isNaN(n) || n <= 0 ? `${label} must be a positive number.` : null;
  },
  nonNegativeInt: (v, label) => {
    if (v === "" || v == null) return null;
    const n = Number(v);
    return !Number.isInteger(n) || n < 0
      ? `${label} must be a whole number (0 or greater).`
      : null;
  },
  dateNotFuture: (v, label) => {
    if (!v) return null;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return `${label} is not a valid date.`;
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);
    return d > todayEnd ? `${label} cannot be in the future.` : null;
  },
  alphanumericId: (v, label) => {
    const val = String(v ?? "").trim();
    if (!val) return `${label} is required.`;
    return /^[a-zA-Z0-9_-]+$/.test(val)
      ? null
      : `${label} may only contain letters, numbers, hyphens, and underscores.`;
  },
};

const first = (...checks) => checks.find((c) => c !== null) ?? null;

export function validateHeader(header) {
  const errors = {};

  const rxErr = first(
    rules.alphanumericId(header.prescriptionId, "Prescription ID"),
    rules.minLength(header.prescriptionId, "Prescription ID", 3),
    rules.maxLength(header.prescriptionId, "Prescription ID", 50),
  );
  if (rxErr) errors.prescriptionId = rxErr;

  const patErr = first(
    rules.required(header.patientName, "Patient name"),
    rules.minLength(header.patientName, "Patient name", 2),
    rules.maxLength(header.patientName, "Patient name", 100),
  );
  if (patErr) errors.patientName = patErr;

  const ageErr = rules.nonNegativeInt(header.patientAge, "Age");
  if (ageErr) errors.patientAge = ageErr;
  else if (
    header.patientAge !== "" &&
    header.patientAge != null &&
    Number(header.patientAge) > 150
  ) {
    errors.patientAge = "Age must be 150 or less.";
  }

  const docErr = first(
    rules.required(header.doctorName, "Doctor name"),
    rules.minLength(header.doctorName, "Doctor name", 2),
    rules.maxLength(header.doctorName, "Doctor name", 100),
  );
  if (docErr) errors.doctorName = docErr;

  const dateErr = rules.dateNotFuture(header.prescribedAt, "Prescription date");
  if (dateErr) errors.prescribedAt = dateErr;

  return errors;
}

export function validateItems(items) {
  const errors = {};
  if (!items || items.length === 0) {
    errors.items = "At least one medicine is required.";
    return errors;
  }

  items.forEach((item, i) => {
    const nameErr = first(
      rules.required(item.medicineName, "Medicine name"),
      rules.maxLength(item.medicineName, "Medicine name", 200),
    );
    if (nameErr) errors[`items[${i}].medicineName`] = nameErr;

    const dosageErr = rules.positiveNumber(item.dosage, "Dosage");
    if (dosageErr) errors[`items[${i}].dosage`] = dosageErr;

    const qtyErr = rules.positiveNumber(item.quantity, "Quantity");
    if (qtyErr) errors[`items[${i}].quantity`] = qtyErr;
    else if (!Number.isInteger(Number(item.quantity))) {
      errors[`items[${i}].quantity`] = "Quantity must be a whole number.";
    }
  });

  return errors;
}

export function validateNewMedicine(form) {
  const errors = {};
  const nameErr = first(
    rules.required(form.name, "Medicine name"),
    rules.minLength(form.name, "Medicine name", 2),
    rules.maxLength(form.name, "Medicine name", 200),
  );
  if (nameErr) errors.name = nameErr;

  const stockErr = rules.nonNegativeInt(
    form.stockQuantity === "" ? "invalid" : form.stockQuantity,
    "Initial stock",
  );
  if (stockErr) errors.stockQuantity = stockErr;

  const threshErr = rules.nonNegativeInt(
    form.reorderThreshold === "" ? "invalid" : form.reorderThreshold,
    "Reorder threshold",
  );
  if (threshErr) errors.reorderThreshold = threshErr;

  return errors;
}
