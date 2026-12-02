import express from "express";
import {
  initDb,
  closeDb,
  getDbInfo,
  newId,
  Prescriptions,
  Records,
  Inventory,
  Alerts,
  Activities,
} from "./db.js";
import {
  norm,
  str,
  cleanPrescription,
  cleanInventory,
} from "./validators.js";
import { seedInventory } from "./seed.js";
import { seedDemo } from "./demo.js";

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || "127.0.0.1";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "200kb" }));

if (process.env.CORS_ORIGIN) {
  app.use((req, res, next) => {
    res.set("Access-Control-Allow-Origin", process.env.CORS_ORIGIN);
    res.set("Access-Control-Allow-Headers", "Content-Type");
    res.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    req.method === "OPTIONS" ? res.sendStatus(204) : next();
  });
}

const now = () => new Date().toISOString();
const fail = (res, status, message, errors) =>
  res
    .status(status)
    .json({ success: false, message, ...(errors && { errors }) });

function paginate(list, q, defLimit = 20) {
  const limit = Math.min(Math.max(parseInt(q.limit, 10) || defLimit, 1), 200);
  const page = Math.max(parseInt(q.page, 10) || 1, 1);
  const total = list.length;
  const pages = Math.ceil(total / limit);
  return {
    success: true,
    total,
    page,
    pages,
    pagination: { total, page, pages, limit },
    data: list.slice((page - 1) * limit, page * limit),
  };
}

async function logActivity({
  type = "system",
  title,
  details = "",
  status = "info",
  refId = null,
}) {
  const _id = newId();
  return Activities.save(_id, {
    _id,
    type,
    title: str(title, 200),
    details: str(details, 400),
    status,
    refId,
    createdAt: now(),
  });
}

// ---------- Inventory & Alert Sync ----------
const isLow = (item) => item.stockQuantity <= (item.reorderThreshold ?? 10);

const invView = (i) => ({
  ...i,
  reorderThreshold: i.reorderThreshold ?? 10,
  medicineName: i.name,
  quantityInStock: i.stockQuantity,
  reorderLevel: i.reorderThreshold ?? 10,
  form: i.dosageForm,
  dosage: i.strength,
});

const stockAlert = (i) => ({
  medicineName: i.name,
  genericName: i.genericName,
  dosage: i.strength,
  currentStock: i.stockQuantity,
  reorderLevel: i.reorderThreshold ?? 10,
  severity: i.stockQuantity === 0 ? "critical" : "warning",
  alertType: i.stockQuantity === 0 ? "out_of_stock" : "low_stock",
  message:
    i.stockQuantity === 0
      ? `${i.name} is out of stock.`
      : `${i.name} is low: ${i.stockQuantity} left (reorder level ${i.reorderThreshold ?? 10}).`,
});

const DEFAULT_CHANNELS = ["sms", "email", "slack"];

async function syncStockAlert(item) {
  const allAlerts = await Alerts.all();
  const open = allAlerts.find(
    (a) => !a.resolved && a.inventoryId === item._id,
  );

  if (isLow(item)) {
    const ts = now();
    const alert = {
      ...(open || {
        _id: newId(),
        createdAt: ts,
        resolved: false,
        notifications: DEFAULT_CHANNELS.map((channel) => ({
          channel,
          status: "pending",
          error: null,
          updatedAt: ts,
        })),
      }),
      ...stockAlert(item),
      inventoryId: item._id,
      updatedAt: ts,
    };
    return Alerts.save(alert._id, alert);
  }

  if (open) {
    const resolvedAlert = {
      ...open,
      ...stockAlert(item),
      resolved: true,
      autoResolved: true,
      resolvedAt: now(),
      updatedAt: now(),
    };
    await Alerts.save(resolvedAlert._id, resolvedAlert);
  }
  return null;
}

app.get("/api/inventory", async (req, res) => {
  const search = norm(req.query.search);
  const form = norm(req.query.form);
  let list = (await Inventory.all()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  if (search) {
    list = list.filter(
      (i) =>
        norm(i.name).includes(search) ||
        norm(i.genericName).includes(search) ||
        norm(i.category).includes(search) ||
        norm(i.batchNumber).includes(search),
    );
  }
  if (form) list = list.filter((i) => norm(i.dosageForm) === form);
  if (req.query.lowStock === "true") list = list.filter(isLow);
  if (req.query.outOfStock === "true") {
    list = list.filter((i) => i.stockQuantity === 0);
  }
  res.json(paginate(list.map(invView), req.query));
});

app.post("/api/inventory", async (req, res) => {
  const { errors, data } = cleanInventory(req.body);
  if (errors.length) {
    return fail(res, 422, "Validation failed.", errors);
  }
  const existing = (await Inventory.all()).find(
    (i) =>
      norm(i.name) === norm(data.name) &&
      norm(i.strength) === norm(data.strength),
  );
  if (existing) {
    return fail(
      res,
      409,
      `${data.name}${data.strength ? ` (${data.strength})` : ""} already exists in inventory.`,
    );
  }
  const _id = newId();
  const ts = now();
  const doc = await Inventory.save(_id, {
    _id,
    ...data,
    createdAt: ts,
    updatedAt: ts,
  });
  await syncStockAlert(doc);
  await logActivity({
    type: "inventory",
    title: `Added ${doc.name} (${doc.stockQuantity} ${doc.unit})`,
    details: `${doc.shelfLocation} · Batch ${doc.batchNumber}`,
    status: doc.stockQuantity === 0 ? "warning" : "success",
    refId: doc._id,
  });
  res.status(201).json({ success: true, data: invView(doc) });
});

app.put("/api/inventory/:id", async (req, res) => {
  const existing = await Inventory.get(req.params.id);
  if (!existing) return fail(res, 404, "Inventory item not found.");
  const { errors, data } = cleanInventory(req.body, existing);
  if (errors.length) return fail(res, 422, "Validation failed.", errors);

  const doc = await Inventory.save(existing._id, {
    ...existing,
    ...data,
    updatedAt: now(),
  });
  await syncStockAlert(doc);
  await logActivity({
    type: "inventory",
    title: `Updated ${doc.name}`,
    details: `Stock ${doc.stockQuantity} ${doc.unit} · Reorder level ${doc.reorderThreshold}`,
    status: "info",
    refId: doc._id,
  });
  res.json({ success: true, data: invView(doc) });
});

app.put("/api/inventory/:id/threshold", async (req, res) => {
  const item = await Inventory.get(req.params.id);
  if (!item) return fail(res, 404, "Inventory item not found.");
  const threshold = Number(req.body?.threshold);
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 100000) {
    return fail(res, 422, "Validation failed.", [
      { field: "threshold", message: "Threshold must be a whole number >= 0." },
    ]);
  }
  item.reorderThreshold = threshold;
  item.updatedAt = now();
  const saved = await Inventory.save(item._id, item);
  await syncStockAlert(saved);
  await logActivity({
    type: "inventory",
    title: `Updated reorder level for ${saved.name} to ${threshold}`,
    details: `Current stock: ${saved.stockQuantity} ${saved.unit}`,
    status: isLow(saved) ? "warning" : "info",
    refId: saved._id,
  });
  res.json({ success: true, data: invView(saved) });
});

app.put("/api/inventory/:id/restock", async (req, res) => {
  const item = await Inventory.get(req.params.id);
  if (!item) return fail(res, 404, "Inventory item not found.");
  const qty = Number(req.body?.quantity);
  if (!Number.isInteger(qty) || qty <= 0 || qty > 100000) {
    return fail(res, 422, "Validation failed.", [
      {
        field: "quantity",
        message: "Restock quantity must be a positive whole number.",
      },
    ]);
  }
  const batchNumber = str(req.body?.batchNumber, 60);
  const expiryDate = str(req.body?.expiryDate, 30);
  if (expiryDate && Number.isNaN(Date.parse(expiryDate))) {
    return fail(res, 422, "Validation failed.", [
      { field: "expiryDate", message: "Invalid expiry date." },
    ]);
  }

  item.stockQuantity += qty;
  if (batchNumber) item.batchNumber = batchNumber;
  if (expiryDate) item.expiryDate = expiryDate;
  item.updatedAt = now();

  const saved = await Inventory.save(item._id, item);
  await syncStockAlert(saved);
  await logActivity({
    type: "inventory",
    title: `Restocked ${saved.name} (+${qty} ${saved.unit})`,
    details: `New balance: ${saved.stockQuantity} ${saved.unit}`,
    status: "success",
    refId: saved._id,
  });
  res.json({ success: true, data: invView(saved) });
});

app.delete("/api/inventory/:id", async (req, res) => {
  const existing = await Inventory.get(req.params.id);
  if (!existing) return fail(res, 404, "Inventory item not found.");
  await Inventory.remove(existing._id);
  const openAlerts = (await Alerts.all()).filter(
    (a) => !a.resolved && a.inventoryId === existing._id,
  );
  await Promise.all(
    openAlerts.map((a) =>
      Alerts.save(a._id, {
        ...a,
        resolved: true,
        autoResolved: true,
        resolvedAt: now(),
      }),
    ),
  );
  await logActivity({
    type: "inventory",
    title: `Removed ${existing.name} from inventory`,
    status: "info",
    refId: existing._id,
  });
  res.json({ success: true, message: "Inventory item deleted." });
});

// ---------- Alerts ----------
app.get("/api/prescriptions/alerts/inventory", async (req, res) => {
  const data = (await Inventory.all())
    .filter(isLow)
    .map((i) => ({ _id: i._id, ...stockAlert(i) }))
    .sort((a, b) => a.currentStock - b.currentStock);
  res.json({ success: true, total: data.length, data });
});

app.get("/api/alerts/log", async (req, res) => {
  let list = (await Alerts.all()).sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt)),
  );
  if (req.query.resolved === "true" || req.query.resolved === "false") {
    list = list.filter((a) => a.resolved === (req.query.resolved === "true"));
  }
  if (req.query.severity) {
    list = list.filter((a) => a.severity === req.query.severity);
  }
  if (req.query.alertType) {
    list = list.filter((a) => a.alertType === req.query.alertType);
  }
  res.json(paginate(list, req.query, 50));
});

app.put("/api/alerts/log/:id/resolve", async (req, res) => {
  const alert = await Alerts.get(req.params.id);
  if (!alert) return fail(res, 404, "Alert not found.");
  Object.assign(alert, {
    resolved: true,
    resolvedAt: now(),
    updatedAt: now(),
  });
  const saved = await Alerts.save(alert._id, alert);
  await logActivity({
    type: "alert",
    title: `Resolved stock alert for ${alert.medicineName}`,
    details: alert.message,
    status: "success",
    refId: alert._id,
  });
  res.json({ success: true, data: saved });
});

const CHANNELS = ["slack", "email", "sms"];
const CHANNEL_STATUS = ["success", "failed", "pending"];
app.put("/api/alerts/log/:id/channel", async (req, res) => {
  const alert = await Alerts.get(req.params.id);
  if (!alert) return fail(res, 404, "Alert not found.");
  const { channel, status, error } = req.body || {};
  if (!CHANNELS.includes(channel) || !CHANNEL_STATUS.includes(status)) {
    return fail(res, 422, "Invalid channel or status.");
  }
  const entry = {
    channel,
    status,
    error: status === "failed" ? str(error, 300) || null : null,
    updatedAt: now(),
  };
  alert.notifications = [
    ...(alert.notifications || []).filter((n) => n.channel !== channel),
    entry,
  ];
  alert.updatedAt = now();
  res.json({ success: true, data: await Alerts.save(alert._id, alert) });
});

// ---------- Prescriptions ----------
app.get("/api/prescriptions", async (req, res) => {
  let list = await Prescriptions.all();
  const status = norm(req.query.status);
  const search = norm(req.query.search);
  if (status && status !== "all") {
    list = list.filter((p) => norm(p.status) === status);
  }
  if (search) {
    list = list.filter(
      (p) =>
        norm(p.prescriptionId).includes(search) ||
        norm(p.patientName).includes(search) ||
        norm(p.doctorName).includes(search) ||
        norm(p.diagnosis).includes(search),
    );
  }
  list.sort((a, b) =>
    String(b.updatedAt || b.createdAt || "").localeCompare(
      String(a.updatedAt || a.createdAt || ""),
    ),
  );
  res.json(paginate(list, req.query));
});

app.post("/api/prescriptions", async (req, res) => {
  const { p, errors } = cleanPrescription(req.body);
  if (errors.length) {
    return fail(
      res,
      422,
      "Validation failed. Please fix the errors below.",
      errors,
    );
  }
  if (await Prescriptions.get(p.prescriptionId)) {
    return fail(res, 409, `Prescription ${p.prescriptionId} already exists.`, [
      {
        field: "prescriptionId",
        message: "This prescription ID is already used.",
      },
    ]);
  }
  const doc = { ...p, createdAt: now(), updatedAt: now() };
  const saved = await Prescriptions.save(doc.prescriptionId, doc);
  await logActivity({
    type: "prescription",
    title: `Created prescription ${doc.prescriptionId}`,
    details: `${doc.patientName} · ${doc.items.length} medicine(s)`,
    status: "info",
    refId: doc.prescriptionId,
  });
  res.status(201).json({
    success: true,
    message: "Prescription saved.",
    data: saved,
  });
});

app.get("/api/prescriptions/:id", async (req, res) => {
  const p = await Prescriptions.get(req.params.id);
  if (!p) return fail(res, 404, `Prescription ${req.params.id} not found.`);
  res.json({ success: true, data: p });
});

app.put("/api/prescriptions/:id", async (req, res) => {
  const existing = await Prescriptions.get(req.params.id);
  if (!existing) {
    return fail(res, 404, `Prescription ${req.params.id} not found.`);
  }
  if ((await Records.get(existing.prescriptionId))?.dispensedAt) {
    return fail(
      res,
      409,
      "This prescription has already been dispensed and can no longer be edited.",
    );
  }
  const { p, errors } = cleanPrescription({
    ...req.body,
    prescriptionId: existing.prescriptionId,
  });
  if (errors.length) {
    return fail(
      res,
      422,
      "Validation failed. Please fix the errors below.",
      errors,
    );
  }
  const doc = { ...existing, ...p, updatedAt: now() };
  await Records.remove(existing.prescriptionId);
  const saved = await Prescriptions.save(doc.prescriptionId, doc);
  await logActivity({
    type: "prescription",
    title: `Updated prescription ${doc.prescriptionId}`,
    details: `${doc.patientName} · ${doc.items.length} medicine(s)`,
    status: "info",
    refId: doc.prescriptionId,
  });
  res.json({
    success: true,
    message: "Prescription updated.",
    data: saved,
  });
});

app.delete("/api/prescriptions/:id", async (req, res) => {
  const existing = await Prescriptions.get(req.params.id);
  if (!existing) {
    return fail(res, 404, `Prescription ${req.params.id} not found.`);
  }
  if ((await Records.get(existing.prescriptionId))?.dispensedAt) {
    return fail(
      res,
      409,
      "Dispensed prescriptions cannot be deleted from audit records.",
    );
  }
  await Records.remove(existing.prescriptionId);
  await Prescriptions.remove(existing.prescriptionId);
  await logActivity({
    type: "prescription",
    title: `Removed prescription ${existing.prescriptionId}`,
    status: "info",
    refId: existing.prescriptionId,
  });
  res.json({ success: true, message: "Prescription deleted." });
});

// ---------- Matching ----------
const CONFIDENCE = { exact: 100, generic: 85, alternative: 60, unmatched: 0 };
const STATUS = {
  fully_matched: { value: "fully_matched", icon: "✓", label: "Fully Matched" },
  partially_matched: {
    value: "partially_matched",
    icon: "!",
    label: "Partially Matched",
  },
  unmatched: { value: "unmatched", icon: "✕", label: "Unmatched" },
};

function matchItem(item, inventory) {
  const name = norm(item.medicineName);
  const generic = norm(item.genericName);
  const pick = (fn) => {
    const hits = inventory.filter(fn);
    return (
      hits.find((i) => i.stockQuantity >= item.quantity) ||
      hits.find((i) => i.stockQuantity > 0) ||
      hits[0]
    );
  };
  let matchType = "exact";
  let inv = pick((i) => norm(i.name) === name);
  if (!inv) {
    matchType = "generic";
    inv = pick(
      (i) => i.genericName && [name, generic].includes(norm(i.genericName)),
    );
  }
  if (!inv) {
    matchType = "alternative";
    inv = pick(
      (i) => name.includes(norm(i.name)) || norm(i.name).includes(name),
    );
  }
  if (!inv) matchType = "unmatched";

  const available = inv?.stockQuantity ?? 0;
  const reasons = [];
  if (matchType === "unmatched") {
    reasons.push("No matching medicine in inventory.");
  } else {
    if (matchType !== "exact") {
      reasons.push(`${matchType} match – confirm substitution.`);
    }
    if (available < item.quantity) {
      reasons.push(`Only ${available} in stock, ${item.quantity} prescribed.`);
    }
  }
  return {
    prescriptionItem: item,
    matchType,
    confidence: CONFIDENCE[matchType],
    matchedMedicineName: inv?.name ?? null,
    matchedInventory: inv
      ? {
          _id: inv._id,
          batchNumber: inv.batchNumber,
          location: inv.shelfLocation,
        }
      : null,
    availableQuantity: available,
    sufficientStock: Boolean(inv) && available >= item.quantity,
    requiresStaffReview: reasons.length > 0,
    reviewReason: reasons.join(" ") || null,
  };
}

app.post("/api/prescriptions/:id/match", async (req, res) => {
  const p = await Prescriptions.get(req.params.id);
  if (!p) return fail(res, 404, `Prescription ${req.params.id} not found.`);
  if ((await Records.get(p.prescriptionId))?.dispensedAt) {
    return fail(res, 409, "This prescription has already been dispensed.");
  }

  const inventory = await Inventory.all();
  const matchedItems = p.items.map((it) => matchItem(it, inventory));
  const count = (t) => matchedItems.filter((m) => m.matchType === t).length;
  const counts = {
    exact: count("exact"),
    generic: count("generic"),
    alternative: count("alternative"),
    unmatched: count("unmatched"),
  };
  const fullyMatched = matchedItems.filter(
    (m) => ["exact", "generic"].includes(m.matchType) && m.sufficientStock,
  ).length;
  const total = matchedItems.length;
  const status =
    fullyMatched === total
      ? STATUS.fully_matched
      : counts.unmatched === total
        ? STATUS.unmatched
        : STATUS.partially_matched;
  const averageConfidence = total
    ? Math.round(matchedItems.reduce((s, m) => s + m.confidence, 0) / total)
    : 0;
  const fulfilment = { label: status.label, averageConfidence };
  const actionHints = matchedItems
    .filter((m) => m.requiresStaffReview)
    .map((m) => ({
      type: m.matchType === "unmatched" ? "error" : "warning",
      message: `${m.prescriptionItem.medicineName}: ${m.reviewReason}`,
    }));

  const record = {
    prescriptionId: p.prescriptionId,
    matchedItems,
    fulfilment,
    overallStatus: status.value,
    matchedAt: now(),
    dispensedAt: null,
  };
  await Records.save(p.prescriptionId, record);
  await Prescriptions.save(p.prescriptionId, {
    ...p,
    status: "matched",
    updatedAt: now(),
  });

  res.json({
    success: true,
    data: {
      prescriptionId: p.prescriptionId,
      overallStatus: status.value,
      requiresStaffReview: matchedItems.some((m) => m.requiresStaffReview),
      matchSummary: {
        exactMatches: counts.exact,
        genericMatches: counts.generic,
        alternativeMatches: counts.alternative,
        unmatchedItems: counts.unmatched,
      },
      summary: {
        overallStatus: status,
        fulfilment,
        counts,
        totalItems: total,
        fullyMatched,
        partiallyMatched: total - fullyMatched - counts.unmatched,
        unmatched: counts.unmatched,
      },
      fulfilment,
      actionHints,
      matchedItems,
    },
  });
});

app.get("/api/prescriptions/:id/record", async (req, res) => {
  const record = await Records.get(req.params.id);
  if (!record) {
    return fail(res, 404, "No dispensing record yet. Run matching first.");
  }
  res.json({ success: true, data: record });
});

// ---------- Dispensing ----------
const DECISIONS = ["confirmed", "flagged", "skipped"];

app.post("/api/prescriptions/:id/dispense", async (req, res) => {
  const p = await Prescriptions.get(req.params.id);
  const record = await Records.get(req.params.id);
  if (!p || !record) {
    return fail(res, 404, "No dispensing record found. Run matching first.");
  }
  if (record.dispensedAt) {
    return fail(res, 409, "This prescription has already been dispensed.");
  }
  const staffId = str(req.body?.staffId, 50);
  if (!staffId) {
    return fail(res, 422, "Staff ID is required.", [
      { field: "staffId", message: "Staff ID is required." },
    ]);
  }
  const decisions = Array.isArray(req.body?.itemDecisions)
    ? req.body.itemDecisions
    : [];

  const decisionFor = (m, idx) =>
    decisions.find((d) => d?.index === idx) ||
    decisions.find(
      (d) =>
        norm(d?.prescriptionItemName) === norm(m.prescriptionItem.medicineName),
    );

  // Pre-validate confirmed items before mutating stock so failures stay atomic.
  const resolvedItems = [];
  for (let idx = 0; idx < record.matchedItems.length; idx++) {
    const m = record.matchedItems[idx];
    const d = decisionFor(m, idx);
    const decision = DECISIONS.includes(d?.decision) ? d.decision : "skipped";
    const entry = {
      index: idx,
      prescriptionItemName: m.prescriptionItem.medicineName,
      matchedMedicineName: m.matchedMedicineName,
      matchType: m.matchType,
      decision,
      flagReason: str(d?.flagReason, 300) || null,
    };

    let inv = null;
    if (decision === "confirmed") {
      if (!m.matchedInventory?._id) {
        return fail(
          res,
          422,
          `"${m.prescriptionItem.medicineName}" has no matched stock and cannot be confirmed.`,
        );
      }
      inv = await Inventory.get(m.matchedInventory._id);
      if (!inv || inv.stockQuantity <= 0) {
        return fail(
          res,
          422,
          `"${m.prescriptionItem.medicineName}" is out of stock and cannot be confirmed for dispensing.`,
        );
      }
    }
    resolvedItems.push({ m, entry, inv });
  }

  const deductions = [];
  const alerts = [];
  const itemDecisions = [];

  for (const { m, entry, inv } of resolvedItems) {
    itemDecisions.push(entry);
    if (entry.decision !== "confirmed" || !inv) continue;

    const latestInv = await Inventory.get(inv._id);
    if (!latestInv || latestInv.stockQuantity <= 0) continue;

    const qty = Math.min(m.prescriptionItem.quantity, latestInv.stockQuantity);
    latestInv.stockQuantity -= qty;
    latestInv.updatedAt = now();
    await Inventory.save(latestInv._id, latestInv);

    const low = isLow(latestInv);
    deductions.push({
      medicineName: latestInv.name,
      quantityDispensed: qty,
      remainingStock: latestInv.stockQuantity,
      stockWarning: low ? stockAlert(latestInv).message : null,
    });
    if (low) {
      const a = await syncStockAlert(latestInv);
      if (a) {
        alerts.push({
          medicine: latestInv.name,
          message: a.message,
          severity: a.severity,
        });
      }
    }
  }

  const confirmed = itemDecisions.filter(
    (d) => d.decision === "confirmed",
  ).length;
  const fulfilment = {
    ...record.fulfilment,
    label:
      confirmed === 0
        ? "Not Dispensed"
        : confirmed === itemDecisions.length
          ? "Fully Dispensed"
          : "Partially Dispensed",
  };
  Object.assign(record, {
    dispensedAt: now(),
    dispensedBy: staffId,
    itemDecisions,
    deductions,
    alerts,
    fulfilment,
  });
  await Records.save(p.prescriptionId, record);
  await Prescriptions.save(p.prescriptionId, {
    ...p,
    status: confirmed ? "dispensed" : "pending",
    updatedAt: now(),
  });

  const hasFlagged = itemDecisions.some((d) => d.decision === "flagged");
  await logActivity({
    type: "dispense",
    title: `Dispensed ${p.prescriptionId} (${fulfilment.label})`,
    details: `${p.patientName} · Staff ${staffId}`,
    status: hasFlagged ? "warning" : "success",
    refId: p.prescriptionId,
  });

  res.json({ success: true, message: "Dispensing recorded.", data: record });
});

app.get("/api/dispensing/logs", async (req, res) => {
  const [records, prescriptions] = await Promise.all([
    Records.all(),
    Prescriptions.all(),
  ]);
  const rxMap = new Map(prescriptions.map((p) => [p.prescriptionId, p]));

  let logs = records
    .filter((r) => Boolean(r.dispensedAt))
    .map((r) => {
      const p = rxMap.get(r.prescriptionId);
      const decisions = r.itemDecisions || [];
      const confirmedCount = decisions.filter(
        (d) => d.decision === "confirmed",
      ).length;
      const flaggedCount = decisions.filter(
        (d) => d.decision === "flagged",
      ).length;
      const skippedCount = decisions.filter(
        (d) => d.decision === "skipped",
      ).length;
      return {
        _id: r.prescriptionId,
        logId: `LOG-${r.prescriptionId}`,
        prescriptionId: r.prescriptionId,
        patientName: p?.patientName || "Unknown Patient",
        patientId: p?.patientId || "",
        doctorName: p?.doctorName || "Unknown Doctor",
        clinicName: p?.clinicName || "",
        diagnosis: p?.diagnosis || "",
        dispensedBy: r.dispensedBy || "STAFF",
        dispensedAt: r.dispensedAt,
        fulfilmentLabel: r.fulfilment?.label || "Completed",
        status: flaggedCount > 0 ? "flagged" : "completed",
        itemsCount: r.matchedItems?.length || decisions.length,
        confirmedCount,
        flaggedCount,
        skippedCount,
        itemDecisions: decisions,
        deductions: r.deductions || [],
        alerts: r.alerts || [],
      };
    })
    .sort((a, b) =>
      String(b.dispensedAt).localeCompare(String(a.dispensedAt)),
    );

  const statusFilter = norm(req.query.status);
  const search = norm(req.query.search);
  const dateFilter = str(req.query.date, 20);

  if (statusFilter && statusFilter !== "all") {
    logs = logs.filter((l) => l.status === statusFilter);
  }
  if (search) {
    logs = logs.filter(
      (l) =>
        norm(l.logId).includes(search) ||
        norm(l.prescriptionId).includes(search) ||
        norm(l.patientName).includes(search) ||
        norm(l.doctorName).includes(search) ||
        norm(l.dispensedBy).includes(search),
    );
  }
  if (dateFilter) {
    logs = logs.filter((l) => String(l.dispensedAt).startsWith(dateFilter));
  }

  res.json(paginate(logs, req.query, 50));
});

// ---------- Dashboard Summary ----------
app.get("/api/dashboard/summary", async (req, res) => {
  const [inventory, prescriptions, alerts, activities] = await Promise.all([
    Inventory.all(),
    Prescriptions.all(),
    Alerts.all(),
    Activities.all(),
  ]);

  const outOfStockList = inventory.filter((i) => i.stockQuantity === 0);
  const lowStockList = inventory.filter(
    (i) => i.stockQuantity > 0 && isLow(i),
  );
  const openAlerts = alerts.filter((a) => !a.resolved);

  const rxSorted = [...prescriptions].sort((a, b) =>
    String(b.updatedAt || b.createdAt || "").localeCompare(
      String(a.updatedAt || a.createdAt || ""),
    ),
  );
  const queue = rxSorted
    .filter((p) => p.status === "pending" || p.status === "matched")
    .slice(0, 8)
    .map((p) => ({
      prescriptionId: p.prescriptionId,
      patientName: p.patientName,
      doctorName: p.doctorName,
      diagnosis: p.diagnosis,
      status: p.status,
      itemsCount: p.items?.length || 0,
      prescribedAt: p.prescribedAt,
    }));

  const watchlist = [...outOfStockList, ...lowStockList]
    .sort((a, b) => a.stockQuantity - b.stockQuantity)
    .slice(0, 6)
    .map(invView);

  let recentActivities = [...activities]
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 12);

  if (recentActivities.length === 0) {
    const derived = [
      ...rxSorted.slice(0, 4).map((p) => ({
        _id: `rx-${p.prescriptionId}`,
        type: p.status === "dispensed" ? "dispense" : "prescription",
        title:
          p.status === "dispensed"
            ? `Dispensed ${p.prescriptionId}`
            : `Prescription ${p.prescriptionId} (${p.status})`,
        details: `${p.patientName} · ${p.doctorName}`,
        status: p.status === "dispensed" ? "success" : "info",
        createdAt: p.updatedAt || p.createdAt || now(),
      })),
      ...openAlerts.slice(0, 3).map((a) => ({
        _id: `al-${a._id}`,
        type: "alert",
        title: a.message,
        details: `Reorder level: ${a.reorderLevel}`,
        status: a.severity === "critical" ? "danger" : "warning",
        createdAt: a.updatedAt || a.createdAt || now(),
      })),
    ];
    recentActivities = derived
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 8);
  }

  res.json({
    success: true,
    data: {
      inventory: {
        totalItems: inventory.length,
        lowStock: lowStockList.length,
        outOfStock: outOfStockList.length,
        healthy:
          inventory.length - lowStockList.length - outOfStockList.length,
      },
      prescriptions: {
        total: prescriptions.length,
        pending: prescriptions.filter((p) => p.status === "pending").length,
        matched: prescriptions.filter((p) => p.status === "matched").length,
        dispensed: prescriptions.filter((p) => p.status === "dispensed").length,
      },
      alerts: {
        total: openAlerts.length,
        critical: openAlerts.filter((a) => a.severity === "critical").length,
        warning: openAlerts.filter((a) => a.severity === "warning").length,
        info: openAlerts.filter((a) => a.severity === "info").length,
      },
      queue,
      watchlist,
      activities: recentActivities,
    },
  });
});

// ---------- Misc ----------
app.get("/api/health", (req, res) => {
  const info = getDbInfo();
  res.json({
    status: "ok",
    message: "RuralClinic Pharmacy backend is running",
    dbState: info.connected ? "connected" : "disconnected",
    db: info.db,
    target: info.target,
    timestamp: now(),
  });
});

app.use((req, res) => fail(res, 404, `Route ${req.originalUrl} not found`));
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return fail(res, 400, "Invalid JSON body.");
  }
  console.error(err);
  fail(res, 500, "An unexpected error occurred. Please try again.");
});

// ---------- Bootstrap ----------
const dbInfo = await initDb();
await seedInventory();

const server = app.listen(PORT, HOST, async () => {
  console.log(
    `API on http://${HOST}:${PORT}/api  (driver: ${dbInfo.db}, target: ${dbInfo.target})`,
  );
  if ((await Alerts.count()) === 0) {
    const lowItems = (await Inventory.all()).filter(isLow);
    for (const item of lowItems) {
      await syncStockAlert(item);
    }
  }
  if ((await Prescriptions.count()) === 0) {
    await seedDemo(`http://${HOST}:${PORT}/api`).catch((e) =>
      console.error("Demo seed failed:", e.message),
    );
  }
});

const shutdown = async () => {
  server.close(async () => {
    await closeDb();
    process.exit(0);
  });
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
