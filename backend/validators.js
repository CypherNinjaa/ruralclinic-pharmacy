export const norm = (s) =>
  String(s ?? "")
    .trim()
    .toLowerCase();

export const str = (v, max = 500) =>
  v == null ? "" : String(v).trim().slice(0, max);

export const VALID_RX_STATUSES = [
  "pending",
  "matched",
  "dispensed",
  "cancelled",
];

export function cleanPrescriptionItems(rawItems, errors, startIndex = 0) {
  const items = Array.isArray(rawItems) ? rawItems.slice(0, 50) : [];
  if (!items.length) {
    errors.push({ field: "items", message: "Add at least one medicine." });
    return [];
  }

  return items.map((it = {}, idx) => {
    const i = startIndex + idx;
    const item = {
      medicineName: str(it.medicineName, 200),
      genericName: str(it.genericName, 200),
      dosage: Number(it.dosage),
      dosageUnit: str(it.dosageUnit, 20) || "mg",
      quantity: Number(it.quantity),
      frequency: str(it.frequency, 100),
      duration: str(it.duration, 100),
      instructions: str(it.instructions, 500),
    };
    if (!item.medicineName) {
      errors.push({
        field: `items[${i}].medicineName`,
        message: "Medicine name is required.",
      });
    }
    if (!(item.dosage > 0)) {
      errors.push({
        field: `items[${i}].dosage`,
        message: "Dosage must be a positive number.",
      });
    }
    if (!(Number.isInteger(item.quantity) && item.quantity > 0)) {
      errors.push({
        field: `items[${i}].quantity`,
        message: "Quantity must be a positive whole number.",
      });
    }
    return item;
  });
}

export function cleanPrescription(body = {}) {
  const errors = [];
  const add = (field, message) =>
    errors.push({ field, message, value: body[field] ?? "" });
  const requestedStatus = str(body.status, 30) || "pending";

  const p = {
    prescriptionId: str(body.prescriptionId, 50),
    patientName: str(body.patientName, 100),
    patientAge:
      body.patientAge === "" || body.patientAge == null
        ? null
        : Number(body.patientAge),
    patientId: str(body.patientId, 50),
    doctorName: str(body.doctorName, 100),
    clinicName: str(body.clinicName, 150),
    prescribedAt: str(body.prescribedAt, 30),
    diagnosis: str(body.diagnosis, 500),
    status: VALID_RX_STATUSES.includes(requestedStatus)
      ? requestedStatus
      : "pending",
    notes: str(body.notes, 1000),
  };

  if (!/^[A-Za-z0-9-_]{3,50}$/.test(p.prescriptionId)) {
    add(
      "prescriptionId",
      "Prescription ID must be 3–50 letters, numbers, dashes or underscores.",
    );
  }
  if (p.patientName.length < 2) {
    add("patientName", "Patient name must be 2–100 characters.");
  }
  if (p.doctorName.length < 2) {
    add("doctorName", "Doctor name must be 2–100 characters.");
  }
  if (
    p.patientAge !== null &&
    !(
      Number.isInteger(p.patientAge) &&
      p.patientAge >= 0 &&
      p.patientAge <= 150
    )
  ) {
    add("patientAge", "Age must be a whole number between 0 and 150.");
  }
  if (p.prescribedAt && Number.isNaN(Date.parse(p.prescribedAt))) {
    add("prescribedAt", "Invalid date.");
  }

  p.items = cleanPrescriptionItems(body.items, errors, 0);

  return { p, errors };
}

export function cleanInventory(body = {}, existing = null) {
  const errors = [];
  const add = (field, message) =>
    errors.push({ field, message, value: body[field] ?? "" });

  const name = str(body.name ?? existing?.name, 150);
  const genericName = str(body.genericName ?? existing?.genericName, 150);
  const category = str(body.category ?? existing?.category, 80) || "General";
  const dosageForm =
    str(body.dosageForm ?? existing?.dosageForm, 50) || "tablet";
  const strength = str(body.strength ?? existing?.strength, 60);
  const unit =
    str(body.unit ?? existing?.unit, 30) ||
    (norm(dosageForm) === "syrup" ? "bottles" : "units");
  const shelfLocation = str(body.shelfLocation ?? existing?.shelfLocation, 60);
  const batchNumber = str(body.batchNumber ?? existing?.batchNumber, 60);
  const expiryDate = str(body.expiryDate ?? existing?.expiryDate, 30);

  const stockQuantity = Number(
    body.stockQuantity !== undefined
      ? body.stockQuantity
      : existing?.stockQuantity,
  );
  const reorderThreshold = Number(
    body.reorderThreshold !== undefined
      ? body.reorderThreshold
      : (existing?.reorderThreshold ?? 10),
  );

  if (name.length < 2) {
    add("name", "Medicine name must be 2–150 characters.");
  }
  if (
    !Number.isInteger(stockQuantity) ||
    stockQuantity < 0 ||
    stockQuantity > 1000000
  ) {
    add("stockQuantity", "Stock quantity must be a whole number >= 0.");
  }
  if (
    !Number.isInteger(reorderThreshold) ||
    reorderThreshold < 0 ||
    reorderThreshold > 100000
  ) {
    add("reorderThreshold", "Reorder threshold must be a whole number >= 0.");
  }
  if (expiryDate && Number.isNaN(Date.parse(expiryDate))) {
    add("expiryDate", "Expiry date is invalid.");
  }

  return {
    errors,
    data: {
      name,
      genericName,
      category,
      dosageForm,
      strength,
      stockQuantity,
      reorderThreshold,
      unit,
      shelfLocation: shelfLocation || "Shelf A-1",
      batchNumber: batchNumber || "BATCH-NEW",
      expiryDate: expiryDate || "2027-12-31",
    },
  };
}
