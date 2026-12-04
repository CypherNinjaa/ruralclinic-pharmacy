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
  Users,
  PushSubscriptions,
  Settings,
  ResetRequests,
} from "./db.js";
import {
  norm,
  str,
  cleanPrescription,
  cleanPrescriptionItems,
  cleanInventory,
} from "./validators.js";
import {
  attachAuth,
  createSession,
  createUserByAdmin,
  deleteUserAccount,
  findUserByIdentifier,
  registerPatientAccount,
  requireAdmin,
  requireAuth,
  revokeSession,
  sanitizeUser,
  seedUsers,
  setUserBlocked,
  updateUserPassword,
  updateUserProfile,
  verifyPassword,
} from "./auth.js";
import {
  getVapidPublicKey,
  initPush,
  removeSubscription,
  saveSubscription,
  sendPushNotification,
} from "./push.js";
import { seedInventory } from "./seed.js";
import { seedDemo } from "./demo.js";

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || "127.0.0.1";
const WINDOW_DAYS = 3;
const WINDOW_MS = WINDOW_DAYS * 24 * 60 * 60 * 1000;

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "200kb" }));

if (process.env.CORS_ORIGIN) {
  app.use((req, res, next) => {
    res.set("Access-Control-Allow-Origin", process.env.CORS_ORIGIN);
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    req.method === "OPTIONS" ? res.sendStatus(204) : next();
  });
}

app.use(attachAuth);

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

// ---------- 3-Day Window Helper ----------
function decorateWindow(rx) {
  if (!rx) return rx;
  const openRaw =
    rx.windowOpenedAt ||
    rx.createdAt ||
    (rx.prescribedAt ? `${rx.prescribedAt}T00:00:00.000Z` : now());
  const openMs = Date.parse(openRaw);
  const safeOpenMs = Number.isNaN(openMs) ? Date.now() : openMs;
  const expiresMs = safeOpenMs + WINDOW_MS;
  const remainingMs = Math.max(0, expiresMs - Date.now());

  let windowStatus = "open";
  if (rx.status === "dispensed") {
    windowStatus = "dispensed";
  } else if (rx.status === "cancelled") {
    windowStatus = "cancelled";
  } else if (expiresMs <= Date.now()) {
    windowStatus = "expired";
  } else if (remainingMs <= 24 * 60 * 60 * 1000) {
    windowStatus = "expiring_soon";
  }

  return {
    ...rx,
    windowDays: WINDOW_DAYS,
    windowOpensAt: new Date(safeOpenMs).toISOString(),
    windowExpiresAt: new Date(expiresMs).toISOString(),
    windowRemainingMs: remainingMs,
    windowStatus,
  };
}

// ---------- Auth Routes ----------
app.post("/api/auth/login", async (req, res) => {
  const role = norm(req.body?.role);
  const identifier = str(req.body?.identifier || req.body?.username, 100);
  const password = String(req.body?.password ?? "");

  if (!["admin", "patient"].includes(role)) {
    return fail(res, 422, "Select a valid role (patient or admin).");
  }
  if (!identifier || !password) {
    return fail(res, 422, "ID / username and password are required.");
  }

  const user = await findUserByIdentifier(role, identifier);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return fail(res, 401, "Invalid credentials. Please check your ID and password.");
  }
  if (user.blocked) {
    return fail(
      res,
      403,
      "This account has been blocked by the Clinic Admin. Please contact the pharmacist.",
    );
  }

  const session = await createSession(user);
  res.json({
    success: true,
    data: {
      token: session.token,
      expiresAt: session.expiresAt,
      user: sanitizeUser(user),
    },
  });
});

app.post("/api/auth/register", async (req, res) => {
  const { errors, conflict, user } = await registerPatientAccount(req.body || {});
  if (conflict) {
    return fail(res, 409, conflict);
  }
  if (errors?.length) {
    return fail(res, 422, errors.map((e) => e.message).join(" "), errors);
  }

  const session = await createSession(user);
  await logActivity({
    type: "auth",
    title: `Registered patient portal account ${user.patientId}`,
    details: user.name,
    status: "info",
    refId: user.patientId,
  });

  res.status(201).json({
    success: true,
    data: {
      token: session.token,
      expiresAt: session.expiresAt,
      user,
    },
  });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ success: true, data: req.user });
});

app.put("/api/auth/profile", requireAuth, async (req, res) => {
  const result = await updateUserProfile(req.user._id, req.body || {});
  if (result.notFound) return fail(res, 404, "User account not found.");
  if (result.conflict) return fail(res, 409, result.conflict);
  if (result.errors?.length) {
    return fail(
      res,
      422,
      result.errors.map((e) => e.message).join(" "),
      result.errors,
    );
  }

  await logActivity({
    type: "auth",
    title: `Updated profile for ${result.user.name}`,
    details: result.user.patientId || result.user.username,
    status: "info",
    refId: result.user._id,
  });

  res.json({
    success: true,
    message: "Profile updated.",
    data: result.user,
  });
});

app.put("/api/auth/password", requireAuth, async (req, res) => {
  const currentPassword = String(req.body?.currentPassword ?? "");
  const newPassword = String(req.body?.newPassword ?? "");
  if (!currentPassword) {
    return fail(res, 422, "Current password / PIN is required.");
  }
  const userDoc = await Users.get(req.user._id);
  if (!userDoc || !verifyPassword(currentPassword, userDoc.passwordHash)) {
    return fail(res, 401, "Current password / PIN is incorrect.");
  }

  const result = await updateUserPassword(
    req.user._id,
    newPassword,
    req.authToken,
  );
  if (result.errors?.length) {
    return fail(
      res,
      422,
      result.errors.map((e) => e.message).join(" "),
      result.errors,
    );
  }

  await logActivity({
    type: "auth",
    title: `${result.user.name} changed account password`,
    details: result.user.patientId || result.user.username,
    status: "info",
    refId: result.user._id,
  });

  res.json({
    success: true,
    message: "Password updated.",
    data: result.user,
  });
});

app.post("/api/auth/logout", requireAuth, async (req, res) => {
  await revokeSession(req.authToken);
  res.json({ success: true, message: "Logged out." });
});

app.post("/api/auth/forgot-password", async (req, res) => {
  const role = norm(req.body?.role);
  const identifier = str(req.body?.identifier || req.body?.username, 100);
  const note = str(req.body?.note, 300);

  if (!identifier) {
    return fail(res, 422, "Patient ID, username, or phone number is required.");
  }

  const matchedUser =
    (role && ["admin", "patient"].includes(role)
      ? await findUserByIdentifier(role, identifier)
      : null) || (await findUserByIdentifier(null, identifier));

  if (!matchedUser) {
    return fail(
      res,
      404,
      "No matching account was found. Please check your ID/username or ask the Clinic Admin to create/reset your account.",
    );
  }

  const ts = now();
  const id = newId();
  const existingOpen = (await ResetRequests.all()).find(
    (r) => r.userId === matchedUser._id && r.status === "pending",
  );
  const reqDoc = existingOpen
    ? await ResetRequests.save(existingOpen._id, {
        ...existingOpen,
        note: note || existingOpen.note,
        updatedAt: ts,
      })
    : await ResetRequests.save(id, {
        _id: id,
        userId: matchedUser._id,
        userRole: matchedUser.role,
        userName: matchedUser.name,
        identifier: matchedUser.patientId || matchedUser.username,
        phone: matchedUser.phone || "",
        note,
        status: "pending",
        createdAt: ts,
        updatedAt: ts,
      });

  await logActivity({
    type: "auth",
    title: `Password reset requested for ${matchedUser.name}`,
    details: `${matchedUser.patientId || matchedUser.username}${note ? ` · ${note}` : ""}`,
    status: "warning",
    refId: matchedUser._id,
  });

  await sendPushNotification({
    targetRole: "admin",
    title: `Password Reset Request: ${matchedUser.name}`,
    body: `${matchedUser.patientId || matchedUser.username} requested an admin password reset.`,
    tag: `pw-reset-${matchedUser._id}`,
    url: "/",
  }).catch(() => {});

  res.status(201).json({
    success: true,
    message:
      "Password reset request submitted to the Clinic Admin. Contact your on-duty pharmacist/admin to receive your new password.",
    data: {
      requestId: reqDoc._id,
      userName: matchedUser.name,
      identifier: matchedUser.patientId || matchedUser.username,
      status: reqDoc.status,
    },
  });
});

// ---------- Admin User Management & Password Reset ----------
app.get("/api/admin/users", requireAdmin, async (req, res) => {
  const roleFilter = norm(req.query.role);
  const search = norm(req.query.search);

  let [users, prescriptions] = await Promise.all([
    Users.all(),
    Prescriptions.all(),
  ]);
  users = users.map((raw) => {
    const u = sanitizeUser(raw);
    if (u.patientId) {
      const rxList = prescriptions
        .filter((p) => norm(p.patientId) === norm(u.patientId))
        .map(decorateWindow);
      u.prescriptionCount = rxList.length;
      u.openWindowCount = rxList.filter(
        (p) => p.windowStatus === "open" || p.windowStatus === "expiring_soon",
      ).length;
    } else {
      u.prescriptionCount = 0;
      u.openWindowCount = 0;
    }
    return u;
  });

  if (roleFilter && roleFilter !== "all") {
    users = users.filter((u) => norm(u.role) === roleFilter);
  }
  if (search) {
    users = users.filter(
      (u) =>
        norm(u.name).includes(search) ||
        norm(u.patientId).includes(search) ||
        norm(u.username).includes(search) ||
        norm(u.staffId).includes(search) ||
        norm(u.phone).includes(search),
    );
  }
  users.sort((a, b) => {
    if (a.role !== b.role) return a.role === "admin" ? -1 : 1;
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
  res.json({ success: true, total: users.length, data: users });
});

app.get("/api/admin/users/:id/details", requireAdmin, async (req, res) => {
  const userDoc = await Users.get(req.params.id);
  if (!userDoc) return fail(res, 404, "User account not found.");

  const safeUser = sanitizeUser(userDoc);
  const [allRx, inventory, records, activities] = await Promise.all([
    Prescriptions.all(),
    Inventory.all(),
    Records.all(),
    Activities.all(),
  ]);
  const recMap = new Map(records.map((r) => [r.prescriptionId, r]));

  const patientPrescriptions = safeUser.patientId
    ? allRx
        .filter((p) => norm(p.patientId) === norm(safeUser.patientId))
        .sort((a, b) =>
          String(b.prescribedAt || b.createdAt || "").localeCompare(
            String(a.prescribedAt || a.createdAt || ""),
          ),
        )
        .map((rx) =>
          enrichPatientPrescription(rx, inventory, recMap.get(rx.prescriptionId)),
        )
    : [];

  const stats = {
    totalPrescriptions: patientPrescriptions.length,
    openWindowCount: patientPrescriptions.filter(
      (p) => p.windowStatus === "open" || p.windowStatus === "expiring_soon",
    ).length,
    dispensedCount: patientPrescriptions.filter((p) => p.status === "dispensed")
      .length,
    expiredCount: patientPrescriptions.filter(
      (p) => p.windowStatus === "expired",
    ).length,
  };

  const recentActivities = activities
    .filter(
      (a) =>
        a.refId === safeUser._id ||
        (safeUser.patientId && norm(a.refId) === norm(safeUser.patientId)),
    )
    .slice(0, 10);

  res.json({
    success: true,
    data: {
      user: safeUser,
      stats,
      prescriptions: patientPrescriptions,
      recentActivities,
    },
  });
});

app.put("/api/admin/users/:id/profile", requireAdmin, async (req, res) => {
  const result = await updateUserProfile(req.params.id, req.body || {});
  if (result.notFound) return fail(res, 404, "User account not found.");
  if (result.conflict) return fail(res, 409, result.conflict);
  if (result.errors?.length) {
    return fail(
      res,
      422,
      result.errors.map((e) => e.message).join(" "),
      result.errors,
    );
  }

  await logActivity({
    type: "auth",
    title: `Admin updated profile for ${result.user.name}`,
    details: `${result.user.patientId || result.user.username} · updated by ${req.user.name}`,
    status: "info",
    refId: result.user._id,
  });

  res.json({
    success: true,
    message: `Profile updated for ${result.user.name}.`,
    data: result.user,
  });
});

app.post("/api/admin/users", requireAdmin, async (req, res) => {
  const { errors, conflict, user } = await createUserByAdmin(req.body || {});
  if (conflict) return fail(res, 409, conflict);
  if (errors?.length) return fail(res, 422, "Validation failed.", errors);

  await logActivity({
    type: "auth",
    title: `Admin created ${user.role} account (${user.patientId || user.username})`,
    details: `${user.name} · created by ${req.user.name}`,
    status: "info",
    refId: user._id,
  });

  res.status(201).json({
    success: true,
    message: `${user.role === "admin" ? "Admin" : "Patient"} account created.`,
    data: user,
  });
});

app.put("/api/admin/users/:id/password", requireAdmin, async (req, res) => {
  const result = await updateUserPassword(
    req.params.id,
    req.body?.newPassword,
    req.authToken,
  );
  if (result.notFound) return fail(res, 404, "User account not found.");
  if (result.errors?.length) {
    return fail(
      res,
      422,
      result.errors.map((e) => e.message).join(" "),
      result.errors,
    );
  }

  const ts = now();
  const pendingReqs = (await ResetRequests.all()).filter(
    (r) => r.userId === result.user._id && r.status === "pending",
  );
  await Promise.all(
    pendingReqs.map((r) =>
      ResetRequests.save(r._id, {
        ...r,
        status: "resolved",
        resolvedBy: req.user.name,
        resolvedAt: ts,
        updatedAt: ts,
      }),
    ),
  );

  await logActivity({
    type: "auth",
    title: `Admin reset password for ${result.user.name}`,
    details: `${result.user.patientId || result.user.username} · updated by ${req.user.name}`,
    status: "success",
    refId: result.user._id,
  });

  res.json({
    success: true,
    message: `Password updated for ${result.user.name}.`,
    data: result.user,
  });
});

app.put("/api/admin/users/:id/block", requireAdmin, async (req, res) => {
  if (req.params.id === req.user._id) {
    return fail(res, 422, "You cannot block your own active admin account.");
  }
  const blocked = Boolean(req.body?.blocked);
  const result = await setUserBlocked(req.params.id, blocked);
  if (result.notFound) return fail(res, 404, "User account not found.");

  await logActivity({
    type: "auth",
    title: `${blocked ? "Blocked" : "Unblocked"} user ${result.user.name}`,
    details: `${result.user.patientId || result.user.username} · by ${req.user.name}`,
    status: blocked ? "warning" : "success",
    refId: result.user._id,
  });

  res.json({
    success: true,
    message: `${result.user.name} has been ${blocked ? "blocked" : "unblocked"}.`,
    data: result.user,
  });
});

app.delete("/api/admin/users/:id", requireAdmin, async (req, res) => {
  if (req.params.id === req.user._id) {
    return fail(res, 422, "You cannot delete your own active admin account.");
  }
  const result = await deleteUserAccount(req.params.id);
  if (result.notFound) return fail(res, 404, "User account not found.");

  const [subs, reqs] = await Promise.all([
    PushSubscriptions.all(),
    ResetRequests.all(),
  ]);
  await Promise.all([
    ...subs
      .filter((s) => s.userId === result.deletedUser._id)
      .map((s) => PushSubscriptions.remove(s._id)),
    ...reqs
      .filter((r) => r.userId === result.deletedUser._id)
      .map((r) => ResetRequests.remove(r._id)),
  ]);

  await logActivity({
    type: "auth",
    title: `Admin deleted user ${result.deletedUser.name}`,
    details: `${result.deletedUser.patientId || result.deletedUser.username} · deleted by ${req.user.name}`,
    status: "warning",
    refId: result.deletedUser._id,
  });

  res.json({
    success: true,
    message: `User ${result.deletedUser.name} deleted.`,
    data: result.deletedUser,
  });
});

app.get("/api/admin/reset-requests", requireAdmin, async (req, res) => {
  const list = (await ResetRequests.all()).sort((a, b) => {
    if (a.status !== b.status) return a.status === "pending" ? -1 : 1;
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
  res.json({ success: true, total: list.length, data: list });
});

app.put("/api/admin/reset-requests/:id/dismiss", requireAdmin, async (req, res) => {
  const existing = await ResetRequests.get(req.params.id);
  if (!existing) return fail(res, 404, "Reset request not found.");
  const ts = now();
  const saved = await ResetRequests.save(existing._id, {
    ...existing,
    status: "dismissed",
    resolvedBy: req.user.name,
    resolvedAt: ts,
    updatedAt: ts,
  });
  res.json({ success: true, data: saved });
});

// ---------- Web Push Notification Routes ----------
app.get("/api/push/vapid-public-key", async (req, res) => {
  const publicKey = await getVapidPublicKey();
  res.json({ success: true, data: { publicKey } });
});

app.post("/api/push/subscribe", requireAuth, async (req, res) => {
  try {
    const saved = await saveSubscription({
      subscription: req.body?.subscription,
      user: req.user,
      deviceLabel: req.body?.deviceLabel || req.get("user-agent") || "",
    });
    res.status(201).json({
      success: true,
      message: "Push notifications enabled for this device.",
      data: { id: saved._id, role: saved.role },
    });
  } catch (err) {
    fail(res, 422, err.message);
  }
});

app.post("/api/push/unsubscribe", requireAuth, async (req, res) => {
  const endpoint = req.body?.endpoint;
  if (!endpoint) return fail(res, 422, "Subscription endpoint is required.");
  await removeSubscription(endpoint);
  res.json({ success: true, message: "Push notifications disabled for this device." });
});

app.post("/api/push/test", requireAuth, async (req, res) => {
  const isAdmin = req.user.role === "admin";
  const result = await sendPushNotification({
    userId: req.user._id,
    title: isAdmin
      ? "RuralClinic Pharmacy — Staff Alert Test"
      : "RuralClinic Pharmacy — Patient Reminder Test",
    body: isAdmin
      ? "Mobile push notifications are active for low stock and out-of-stock alerts."
      : "Mobile push notifications are active for your 3-day prescription window and refills.",
    tag: "ruralclinic-test",
    url: "/",
  });
  res.json({ success: true, data: result });
});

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

async function syncStockAlert(item, { notifyPush = true } = {}) {
  const allAlerts = await Alerts.all();
  const open = allAlerts.find(
    (a) => !a.resolved && a.inventoryId === item._id,
  );

  if (isLow(item)) {
    const ts = now();
    const nextAlert = stockAlert(item);
    const shouldPush =
      notifyPush &&
      (!open || (open.severity !== "critical" && nextAlert.severity === "critical"));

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
      ...nextAlert,
      inventoryId: item._id,
      updatedAt: ts,
    };
    const saved = await Alerts.save(alert._id, alert);

    if (shouldPush) {
      await sendPushNotification({
        targetRole: "admin",
        title:
          nextAlert.severity === "critical"
            ? `OUT OF STOCK: ${item.name}`
            : `Low Stock Alert: ${item.name}`,
        body: nextAlert.message,
        tag: `stock-${item._id}`,
        url: "/",
      }).catch(() => {});
    }

    return saved;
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

app.get("/api/inventory", requireAuth, async (req, res) => {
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

app.post("/api/inventory", requireAdmin, async (req, res) => {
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

app.put("/api/inventory/:id", requireAdmin, async (req, res) => {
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

app.put("/api/inventory/:id/threshold", requireAdmin, async (req, res) => {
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

app.put("/api/inventory/:id/restock", requireAdmin, async (req, res) => {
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

app.delete("/api/inventory/:id", requireAdmin, async (req, res) => {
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
app.get("/api/prescriptions/alerts/inventory", requireAdmin, async (req, res) => {
  const data = (await Inventory.all())
    .filter(isLow)
    .map((i) => ({ _id: i._id, ...stockAlert(i) }))
    .sort((a, b) => a.currentStock - b.currentStock);
  res.json({ success: true, total: data.length, data });
});

app.get("/api/alerts/log", requireAdmin, async (req, res) => {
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

app.put("/api/alerts/log/:id/resolve", requireAdmin, async (req, res) => {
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
app.put("/api/alerts/log/:id/channel", requireAdmin, async (req, res) => {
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

app.post("/api/alerts/push-summary", requireAdmin, async (req, res) => {
  const lowItems = (await Inventory.all()).filter(isLow);
  const outCount = lowItems.filter((i) => i.stockQuantity === 0).length;
  const lowCount = lowItems.length - outCount;

  const result = await sendPushNotification({
    targetRole: "admin",
    title: `Stock Alert Summary: ${outCount} Out of Stock, ${lowCount} Low`,
    body:
      lowItems.length === 0
        ? "All clinic medicines are currently above reorder levels."
        : `Priority items: ${lowItems
            .slice(0, 4)
            .map((i) => `${i.name} (${i.stockQuantity})`)
            .join(", ")}`,
    tag: "stock-summary",
    url: "/",
  });
  res.json({ success: true, data: { ...result, outCount, lowCount } });
});

// ---------- Prescriptions & Append & 3-Day Window ----------
app.get("/api/prescriptions", requireAuth, async (req, res) => {
  const [allRx, allUsers] = await Promise.all([
    Prescriptions.all(),
    Users.all(),
  ]);
  const phoneByPatientId = new Map();
  allUsers.forEach((u) => {
    if (u.patientId && u.phone) {
      phoneByPatientId.set(norm(u.patientId), u.phone);
    }
  });

  let list = allRx.map((p) => ({
    ...p,
    patientPhone: phoneByPatientId.get(norm(p.patientId)) || "",
  }));

  if (req.user.role === "patient") {
    list = list.filter((p) => norm(p.patientId) === norm(req.user.patientId));
  }
  const status = norm(req.query.status);
  const search = norm(req.query.search);
  const searchDigits = search.replace(/\D/g, "");
  if (status && status !== "all") {
    list = list.filter((p) => norm(p.status) === status);
  }
  if (search) {
    list = list.filter((p) => {
      const phone = norm(p.patientPhone);
      const phoneDigits = phone.replace(/\D/g, "");
      return (
        norm(p.prescriptionId).includes(search) ||
        norm(p.patientId).includes(search) ||
        norm(p.patientName).includes(search) ||
        phone.includes(search) ||
        (searchDigits.length >= 3 && phoneDigits.includes(searchDigits)) ||
        norm(p.doctorName).includes(search) ||
        norm(p.diagnosis).includes(search)
      );
    });
  }
  list.sort((a, b) =>
    String(b.updatedAt || b.createdAt || "").localeCompare(
      String(a.updatedAt || a.createdAt || ""),
    ),
  );

  let meta = null;
  if (req.user.role === "admin" && search && list.length === 0) {
    const matchedPatient = allUsers.find((u) => {
      if (u.role !== "patient") return false;
      const uPhone = norm(u.phone);
      const uPhoneDigits = uPhone.replace(/\D/g, "");
      return (
        norm(u.patientId).includes(search) ||
        norm(u.name).includes(search) ||
        uPhone.includes(search) ||
        (searchDigits.length >= 3 && uPhoneDigits.includes(searchDigits))
      );
    });
    if (matchedPatient) {
      meta = {
        matchedPatient: sanitizeUser(matchedPatient),
        hasNoPrescriptions: true,
        emptyMessage: `No prescriptions have been issued to ${matchedPatient.name} (${matchedPatient.patientId}${matchedPatient.phone ? ` · ${matchedPatient.phone}` : ""}) yet.`,
      };
    }
  }

  res.json({
    ...paginate(list.map(decorateWindow), req.query),
    ...(meta ? { meta } : {}),
  });
});

app.post("/api/prescriptions", requireAdmin, async (req, res) => {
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
  const ts = now();
  const windowOpenedAt =
    str(req.body?.windowOpenedAt, 40) &&
    !Number.isNaN(Date.parse(req.body.windowOpenedAt))
      ? new Date(req.body.windowOpenedAt).toISOString()
      : ts;
  const doc = { ...p, windowOpenedAt, createdAt: ts, updatedAt: ts };
  const saved = await Prescriptions.save(doc.prescriptionId, doc);
  await logActivity({
    type: "prescription",
    title: `Created prescription ${doc.prescriptionId}`,
    details: `${doc.patientName} · ${doc.items.length} medicine(s)`,
    status: "info",
    refId: doc.prescriptionId,
  });

  if (doc.patientId) {
    await sendPushNotification({
      targetRole: "patient",
      patientId: doc.patientId,
      title: `New Prescription ${doc.prescriptionId}`,
      body: `${doc.items.length} medicine(s) prescribed by ${doc.doctorName}. 3-day dispensing window is open.`,
      tag: `rx-${doc.prescriptionId}`,
      url: "/",
    }).catch(() => {});
  }

  res.status(201).json({
    success: true,
    message: "Prescription saved.",
    data: decorateWindow(saved),
  });
});

app.get("/api/prescriptions/:id", requireAuth, async (req, res) => {
  const p = await Prescriptions.get(req.params.id);
  if (!p) return fail(res, 404, `Prescription ${req.params.id} not found.`);
  if (
    req.user.role === "patient" &&
    norm(p.patientId) !== norm(req.user.patientId)
  ) {
    return fail(res, 403, "Access denied for this prescription.");
  }
  res.json({ success: true, data: decorateWindow(p) });
});

app.put("/api/prescriptions/:id", requireAdmin, async (req, res) => {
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
    data: decorateWindow(saved),
  });
});

app.post("/api/prescriptions/:id/append", requireAdmin, async (req, res) => {
  const existing = await Prescriptions.get(req.params.id);
  if (!existing) {
    return fail(res, 404, `Prescription ${req.params.id} not found.`);
  }
  if ((await Records.get(existing.prescriptionId))?.dispensedAt) {
    return fail(
      res,
      409,
      "This prescription has already been dispensed and cannot be appended.",
    );
  }

  const errors = [];
  const startIdx = existing.items?.length || 0;
  const appendedItems = cleanPrescriptionItems(
    req.body?.items,
    errors,
    startIdx,
  );
  if (errors.length) {
    return fail(
      res,
      422,
      "Validation failed. Please fix the medicine details.",
      errors,
    );
  }

  const appendNote = str(req.body?.notes, 500);
  const mergedNotes = appendNote
    ? [existing.notes, `[Appended ${now().slice(0, 10)}] ${appendNote}`]
        .filter(Boolean)
        .join("\n")
    : existing.notes;

  const ts = now();
  const updated = {
    ...existing,
    items: [...(existing.items || []), ...appendedItems],
    notes: mergedNotes,
    status: existing.status === "cancelled" ? "cancelled" : "pending",
    updatedAt: ts,
    lastAppendedAt: ts,
  };

  await Records.remove(existing.prescriptionId);
  const saved = await Prescriptions.save(existing.prescriptionId, updated);

  await logActivity({
    type: "prescription",
    title: `Appended ${appendedItems.length} medicine(s) to ${saved.prescriptionId}`,
    details: appendedItems.map((m) => m.medicineName).join(", "),
    status: "info",
    refId: saved.prescriptionId,
  });

  if (saved.patientId) {
    await sendPushNotification({
      targetRole: "patient",
      patientId: saved.patientId,
      title: `Prescription ${saved.prescriptionId} Updated`,
      body: `Added ${appendedItems.length} medicine(s): ${appendedItems.map((m) => m.medicineName).join(", ")}.`,
      tag: `rx-append-${saved.prescriptionId}`,
      url: "/",
    }).catch(() => {});
  }

  res.json({
    success: true,
    message: `Appended ${appendedItems.length} medicine(s) to ${saved.prescriptionId}.`,
    data: decorateWindow(saved),
  });
});

app.post(
  "/api/prescriptions/:id/reopen-window",
  requireAdmin,
  async (req, res) => {
    const existing = await Prescriptions.get(req.params.id);
    if (!existing) {
      return fail(res, 404, `Prescription ${req.params.id} not found.`);
    }
    if ((await Records.get(existing.prescriptionId))?.dispensedAt) {
      return fail(
        res,
        409,
        "Already-dispensed prescriptions cannot reopen a window.",
      );
    }

    const ts = now();
    const updated = {
      ...existing,
      windowOpenedAt: ts,
      updatedAt: ts,
    };
    const saved = await Prescriptions.save(existing.prescriptionId, updated);
    await logActivity({
      type: "prescription",
      title: `Reopened 3-day window for ${saved.prescriptionId}`,
      details: `${saved.patientName} · Valid for 72h`,
      status: "info",
      refId: saved.prescriptionId,
    });

    if (saved.patientId) {
      await sendPushNotification({
        targetRole: "patient",
        patientId: saved.patientId,
        title: `3-Day Window Reopened (${saved.prescriptionId})`,
        body: "Your prescription dispensing window is now open for 3 days.",
        tag: `rx-window-${saved.prescriptionId}`,
        url: "/",
      }).catch(() => {});
    }

    res.json({
      success: true,
      message: "3-day dispensing window reopened.",
      data: decorateWindow(saved),
    });
  },
);

app.delete("/api/prescriptions/:id", requireAdmin, async (req, res) => {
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

app.post("/api/prescriptions/:id/match", requireAdmin, async (req, res) => {
  const p = await Prescriptions.get(req.params.id);
  if (!p) return fail(res, 404, `Prescription ${req.params.id} not found.`);
  if ((await Records.get(p.prescriptionId))?.dispensedAt) {
    return fail(res, 409, "This prescription has already been dispensed.");
  }

  const decorated = decorateWindow(p);
  if (
    decorated.windowStatus === "expired" &&
    req.body?.overrideWindow !== true
  ) {
    return fail(
      res,
      422,
      "The 3-day dispensing window for this prescription has expired. Reopen the 3-day window first.",
    );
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

app.get("/api/prescriptions/:id/record", requireAuth, async (req, res) => {
  const p = await Prescriptions.get(req.params.id);
  if (
    p &&
    req.user.role === "patient" &&
    norm(p.patientId) !== norm(req.user.patientId)
  ) {
    return fail(res, 403, "Access denied for this dispensing record.");
  }
  const record = await Records.get(req.params.id);
  if (!record) {
    return fail(res, 404, "No dispensing record yet. Run matching first.");
  }
  res.json({ success: true, data: record });
});

// ---------- Dispensing & Audit Logs ----------
const DECISIONS = ["confirmed", "flagged", "skipped"];

app.post("/api/prescriptions/:id/dispense", requireAdmin, async (req, res) => {
  const p = await Prescriptions.get(req.params.id);
  const record = await Records.get(req.params.id);
  if (!p || !record) {
    return fail(res, 404, "No dispensing record found. Run matching first.");
  }
  if (record.dispensedAt) {
    return fail(res, 409, "This prescription has already been dispensed.");
  }

  const decorated = decorateWindow(p);
  if (
    decorated.windowStatus === "expired" &&
    req.body?.overrideWindow !== true
  ) {
    return fail(
      res,
      422,
      "The 3-day dispensing window for this prescription has expired. Reopen the window before dispensing.",
    );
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

  if (p.patientId) {
    await sendPushNotification({
      targetRole: "patient",
      patientId: p.patientId,
      title: `Prescription ${p.prescriptionId} ${fulfilment.label}`,
      body: `Processed by ${staffId}. Check your patient history for medicine details.`,
      tag: `dispensed-${p.prescriptionId}`,
      url: "/",
    }).catch(() => {});
  }

  res.json({ success: true, message: "Dispensing recorded.", data: record });
});

app.get("/api/dispensing/logs", requireAdmin, async (req, res) => {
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

app.get("/api/admin/dispensed-patients", requireAdmin, async (req, res) => {
  const [records, prescriptions, users] = await Promise.all([
    Records.all(),
    Prescriptions.all(),
    Users.all(),
  ]);
  const rxMap = new Map(prescriptions.map((p) => [p.prescriptionId, p]));
  const userByPatientId = new Map();
  users.forEach((u) => {
    if (u.patientId) userByPatientId.set(norm(u.patientId), sanitizeUser(u));
  });

  const dispensedRecords = records
    .filter((r) => Boolean(r.dispensedAt))
    .sort((a, b) =>
      String(b.dispensedAt).localeCompare(String(a.dispensedAt)),
    );

  const grouped = new Map();
  let totalDispenses = 0;
  let totalUnitsDispensed = 0;

  for (const r of dispensedRecords) {
    const rx = rxMap.get(r.prescriptionId) || {};
    const decisions = r.itemDecisions || [];
    const confirmedItems = (r.matchedItems || [])
      .map((m, idx) => {
        const dec = decisions[idx];
        const decision = dec?.decision || "skipped";
        return {
          medicineName: m.prescriptionItem?.medicineName || "",
          matchedMedicineName: m.matchedMedicineName || null,
          dosage: m.prescriptionItem?.dosage ?? "",
          dosageUnit: m.prescriptionItem?.dosageUnit || "",
          quantity: m.prescriptionItem?.quantity ?? 0,
          decision,
        };
      })
      .filter((it) => it.decision === "confirmed");

    const unitsInVisit = confirmedItems.reduce(
      (acc, it) => acc + (Number(it.quantity) || 0),
      0,
    );
    totalDispenses += 1;
    totalUnitsDispensed += unitsInVisit;

    const ptId = rx.patientId || "";
    const ptName = rx.patientName || "Unknown Patient";
    const linkedUser = ptId ? userByPatientId.get(norm(ptId)) : null;
    const key = ptId ? norm(ptId) : `name:${norm(ptName)}`;

    if (!grouped.has(key)) {
      grouped.set(key, {
        patientId: ptId || "—",
        patientName: linkedUser?.name || ptName,
        phone: linkedUser?.phone || "",
        age: linkedUser?.age ?? rx.patientAge ?? null,
        gender: linkedUser?.gender || "",
        address: linkedUser?.address || "",
        userId: linkedUser?._id || null,
        dispenseCount: 0,
        totalMedicinesGiven: 0,
        totalUnitsGiven: 0,
        latestDispensedAt: r.dispensedAt,
        latestPrescriptionId: r.prescriptionId,
        dispenses: [],
      });
    }

    const bucket = grouped.get(key);
    bucket.dispenseCount += 1;
    bucket.totalMedicinesGiven += confirmedItems.length;
    bucket.totalUnitsGiven += unitsInVisit;
    if (String(r.dispensedAt) > String(bucket.latestDispensedAt)) {
      bucket.latestDispensedAt = r.dispensedAt;
      bucket.latestPrescriptionId = r.prescriptionId;
    }

    bucket.dispenses.push({
      prescriptionId: r.prescriptionId,
      dispensedAt: r.dispensedAt,
      dispensedBy: r.dispensedBy || "—",
      doctorName: rx.doctorName || "—",
      diagnosis: rx.diagnosis || "",
      fulfilmentLabel: r.fulfilment?.label || "Dispensed",
      medicines: confirmedItems,
      allDecisions: decisions,
    });
  }

  let list = Array.from(grouped.values()).sort((a, b) =>
    String(b.latestDispensedAt).localeCompare(String(a.latestDispensedAt)),
  );

  const search = norm(req.query.search);
  const searchDigits = search.replace(/\D/g, "");
  if (search) {
    list = list.filter((pt) => {
      const phoneDigits = norm(pt.phone).replace(/\D/g, "");
      const rxMatch = pt.dispenses.some(
        (d) =>
          norm(d.prescriptionId).includes(search) ||
          norm(d.doctorName).includes(search) ||
          norm(d.diagnosis).includes(search) ||
          d.medicines.some(
            (m) =>
              norm(m.medicineName).includes(search) ||
              norm(m.matchedMedicineName).includes(search),
          ),
      );
      return (
        norm(pt.patientName).includes(search) ||
        norm(pt.patientId).includes(search) ||
        norm(pt.phone).includes(search) ||
        (searchDigits.length >= 3 && phoneDigits.includes(searchDigits)) ||
        norm(pt.address).includes(search) ||
        rxMatch
      );
    });
  }

  res.json({
    success: true,
    total: list.length,
    summary: {
      totalPatientsServed: grouped.size,
      totalDispenses,
      totalUnitsDispensed,
    },
    data: list,
  });
});

// ---------- Patient Portal (Dashboard & History) ----------
function enrichPatientPrescription(rx, inventory, record) {
  const decorated = decorateWindow(rx);
  const invById = new Map(inventory.map((i) => [i._id, i]));

  const itemsWithStock = (rx.items || []).map((item) => {
    const matched = matchItem(item, inventory);
    const inv = matched.matchedInventory?._id
      ? invById.get(matched.matchedInventory._id)
      : null;
    const stockQty = inv ? inv.stockQuantity : 0;
    const stockState = !inv
      ? "unmatched"
      : stockQty === 0
        ? "out_of_stock"
        : isLow(inv)
          ? "low_stock"
          : "in_stock";

    return {
      ...item,
      matchType: matched.matchType,
      matchedMedicineName: matched.matchedMedicineName,
      availableQuantity: stockQty,
      shelfLocation: inv?.shelfLocation || null,
      stockState,
    };
  });

  return {
    ...decorated,
    items: itemsWithStock,
    dispensingRecord: record
      ? {
          dispensedAt: record.dispensedAt,
          dispensedBy: record.dispensedBy,
          fulfilmentLabel: record.fulfilment?.label || null,
          itemDecisions: record.itemDecisions || [],
          deductions: record.deductions || [],
        }
      : null,
  };
}

app.get("/api/patient/dashboard", requireAuth, async (req, res) => {
  const targetPatientId =
    req.user.role === "admin" && req.query.patientId
      ? str(req.query.patientId, 50)
      : req.user.patientId;

  if (!targetPatientId) {
    return fail(res, 422, "Patient ID is required.");
  }

  const [allRx, inventory, records] = await Promise.all([
    Prescriptions.all(),
    Inventory.all(),
    Records.all(),
  ]);
  const recMap = new Map(records.map((r) => [r.prescriptionId, r]));

  const patientRx = allRx
    .filter((p) => norm(p.patientId) === norm(targetPatientId))
    .sort((a, b) =>
      String(b.updatedAt || b.createdAt || "").localeCompare(
        String(a.updatedAt || a.createdAt || ""),
      ),
    )
    .map((rx) =>
      enrichPatientPrescription(rx, inventory, recMap.get(rx.prescriptionId)),
    );

  const openWindowCount = patientRx.filter(
    (p) => p.windowStatus === "open" || p.windowStatus === "expiring_soon",
  ).length;
  const expiringSoonCount = patientRx.filter(
    (p) => p.windowStatus === "expiring_soon",
  ).length;
  const dispensedCount = patientRx.filter(
    (p) => p.status === "dispensed",
  ).length;
  const expiredCount = patientRx.filter(
    (p) => p.windowStatus === "expired",
  ).length;

  const activePrescriptions = patientRx.filter(
    (p) => p.status !== "dispensed" && p.status !== "cancelled",
  );

  res.json({
    success: true,
    data: {
      patient: {
        patientId: targetPatientId,
        name: req.user.name,
        phone: req.user.phone || "",
        age: req.user.age ?? null,
        gender: req.user.gender || "",
        address: req.user.address || "",
      },
      stats: {
        totalPrescriptions: patientRx.length,
        openWindowCount,
        expiringSoonCount,
        dispensedCount,
        expiredCount,
      },
      activePrescriptions,
      recentHistory: patientRx,
    },
  });
});

app.get("/api/patient/history", requireAuth, async (req, res) => {
  const targetPatientId =
    req.user.role === "admin" && req.query.patientId
      ? str(req.query.patientId, 50)
      : req.user.patientId;

  if (!targetPatientId) {
    return fail(res, 422, "Patient ID is required.");
  }

  const [allRx, inventory, records] = await Promise.all([
    Prescriptions.all(),
    Inventory.all(),
    Records.all(),
  ]);
  const recMap = new Map(records.map((r) => [r.prescriptionId, r]));

  let list = allRx
    .filter((p) => norm(p.patientId) === norm(targetPatientId))
    .sort((a, b) =>
      String(b.prescribedAt || b.createdAt || "").localeCompare(
        String(a.prescribedAt || a.createdAt || ""),
      ),
    )
    .map((rx) =>
      enrichPatientPrescription(rx, inventory, recMap.get(rx.prescriptionId)),
    );

  const filter = norm(req.query.status);
  const search = norm(req.query.search);

  if (filter === "open") {
    list = list.filter(
      (p) => p.windowStatus === "open" || p.windowStatus === "expiring_soon",
    );
  } else if (filter === "dispensed") {
    list = list.filter((p) => p.status === "dispensed");
  } else if (filter === "expired") {
    list = list.filter((p) => p.windowStatus === "expired");
  }

  if (search) {
    list = list.filter(
      (p) =>
        norm(p.prescriptionId).includes(search) ||
        norm(p.doctorName).includes(search) ||
        norm(p.diagnosis).includes(search) ||
        (p.items || []).some((it) => norm(it.medicineName).includes(search)),
    );
  }

  res.json(paginate(list, req.query, 50));
});

// ---------- Dashboard Summary ----------
app.get("/api/dashboard/summary", requireAdmin, async (req, res) => {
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
    .map((p) => {
      const dec = decorateWindow(p);
      return {
        prescriptionId: p.prescriptionId,
        patientName: p.patientName,
        patientId: p.patientId,
        doctorName: p.doctorName,
        diagnosis: p.diagnosis,
        status: p.status,
        itemsCount: p.items?.length || 0,
        prescribedAt: p.prescribedAt,
        windowStatus: dec.windowStatus,
        windowExpiresAt: dec.windowExpiresAt,
        windowRemainingMs: dec.windowRemainingMs,
      };
    });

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
await seedUsers();
await initPush();

const server = app.listen(PORT, HOST, async () => {
  console.log(
    `API on http://${HOST}:${PORT}/api  (driver: ${dbInfo.db}, target: ${dbInfo.target})`,
  );
  if ((await Alerts.count()) === 0) {
    const lowItems = (await Inventory.all()).filter(isLow);
    for (const item of lowItems) {
      await syncStockAlert(item, { notifyPush: false });
    }
  }
  if ((await Prescriptions.count()) === 0) {
    const admin = await Users.get("admin-1");
    let seedToken = null;
    if (admin) {
      const sess = await createSession(admin);
      seedToken = sess.token;
    }
    await seedDemo(`http://${HOST}:${PORT}/api`, seedToken).catch((e) =>
      console.error("Demo seed failed:", e.message),
    );
    if (seedToken) await revokeSession(seedToken);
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
